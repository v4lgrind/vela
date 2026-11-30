#!/usr/bin/env bash
# Lance un shard de la suite E2E Maestro sur l'appareil adb connecté.
# Usage : scripts/e2e/run-android-e2e.sh <shard> [apk]
#
# Prérequis : un émulateur démarré (adb), Jellyfin seedé (scripts/e2e/seed-jellyfin.sh).
# Un shard (.maestro/shards/<n>.txt) liste les flows à lancer dans l'ordre, plus
# des directives :
#   !offline          appareil hors ligne : mode avion + accès au serveur coupé
#                     (l'app ne passe hors ligne que sans réseau, elle ne
#                     sonde pas le serveur)
#   !online           réseau et accès au serveur rétablis
#   !locale <tag>     change la langue de l'appareil (ex. fr-FR) et arrête l'app
# Un shard en échec est rejoué une fois depuis le début.
set -uo pipefail
cd "$(dirname "$0")/../.."
. scripts/e2e/lib.sh

SHARD=${1:?usage: run-android-e2e.sh <shard> [apk]}
APK=${2:-${APK:-android/app/build/outputs/apk/release/vela.apk}}
APP_ID=cloud.valgrind.vela
SHARD_FILE=.maestro/shards/$SHARD.txt
OUT=$E2E_DIR/out
MAESTRO=${MAESTRO:-$(command -v maestro || echo "$HOME/.maestro/bin/maestro")}
export MAESTRO_CLI_NO_ANALYTICS=1 MAESTRO_CLI_ANALYSIS_NOTIFICATION_DISABLED=true

[ -f "$SHARD_FILE" ] || { echo "no shard file: $SHARD_FILE" >&2; exit 2; }
[ -f "$APK" ] || { echo "no APK: $APK" >&2; exit 2; }
[ -f "$E2E_DIR/env" ] || { echo "no $E2E_DIR/env: run scripts/e2e/seed-jellyfin.sh first" >&2; exit 2; }
. "$E2E_DIR/env"
mkdir -p "$OUT"

reverse_on() { adb reverse "tcp:$JF_PORT" "tcp:$JF_PORT" >/dev/null; }

set_offline() {
  adb shell cmd connectivity airplane-mode enable
  adb reverse --remove "tcp:$JF_PORT"
}

set_online() {
  adb shell cmd connectivity airplane-mode disable
  reverse_on
}

set_locale() { # <tag> ex. fr-FR
  adb root >/dev/null && adb wait-for-device
  adb shell setprop persist.sys.locale "$1"
  adb shell setprop ctl.restart zygote # applique la langue à tout le système
  adb wait-for-device
  # sys.boot_completed reste à 1 après un redémarrage de zygote : on attend que
  # le gestionnaire de paquets et l'écran d'accueil répondent de nouveau.
  sleep 5
  until adb shell pm path android </dev/null 2>/dev/null | grep -q '^package:'; do sleep 2; done
  until adb shell dumpsys activity activities </dev/null 2>/dev/null | grep -q 'topResumedActivity'; do sleep 2; done
  sleep 5
  prepare_device
}

prepare_device() {
  adb wait-for-device
  adb shell cmd connectivity airplane-mode disable # au cas où un shard précédent l'aurait laissé
  for s in window_animation_scale transition_animation_scale animator_duration_scale; do
    adb shell settings put global "$s" 0
  done
  # Pas de dialogue « … ne répond pas » sur un émulateur lent : il masque l'app.
  adb shell settings put global hide_error_dialogs 1
  # Réglage d'accessibilité « Délai pour réagir » : les contrôles du lecteur
  # natif restent affichés 2 min au lieu de 3 s (Maestro lit l'écran en > 3 s).
  adb shell settings put secure accessibility_interactive_ui_timeout_ms 120000
  # Barre d'état sans icônes réseau / horloge / batterie : le signal mobile
  # simulé change sans arrêt, l'écran n'est alors jamais « stable » et Maestro
  # attend ~11 s après chaque tap. Ne touche pas à la connectivité.
  adb shell settings put secure icon_blacklist mobile,clock,wifi,battery
  reverse_on
}

# run_shard <attempt> : 0 si tous les flows passent.
run_shard() {
  local attempt=$1 n=0 line
  local dir="$OUT/shard-$SHARD-try-$attempt"
  rm -rf "$dir" && mkdir -p "$dir"
  reverse_on
  # Fichier lu sur le descripteur 3 : adb shell lit l'entrée standard et
  # avalerait sinon la suite du shard.
  while IFS= read -r line <&3 || [ -n "$line" ]; do
    line=${line%%#*}
    line=$(echo "$line" | xargs)
    [ -z "$line" ] && continue
    case $line in
      '!offline') echo "== device offline (airplane mode, server cut)"; set_offline ;;
      '!online') echo "== device online"; set_online ;;
      '!locale '*) echo "== locale ${line#!locale }"; set_locale "${line#!locale }" ;;
      '!'*) echo "unknown directive: $line" >&2; return 1 ;;
      *)
        n=$((n + 1))
        echo "== [$SHARD.$n] $line"
        local start=$SECONDS
        if ! "$MAESTRO" test ".maestro/$line" \
          -e "JF_URL=$JF_URL" -e "JF_TOKEN=$JF_TOKEN" -e "JF_USER_ID=$JF_USER_ID" \
          --format junit --output "$dir/junit-$n.xml" \
          --debug-output "$dir/debug-$n" </dev/null; then
          echo "== FAILED [$SHARD.$n] $line ($((SECONDS - start))s)"
          return 1
        fi
        echo "== passed [$SHARD.$n] $line ($((SECONDS - start))s)"
        ;;
    esac
  done 3< "$SHARD_FILE"
}

prepare_device
# Désinstaller d'abord : une release déjà installée a un versionCode plus haut.
adb uninstall "$APP_ID" >/dev/null 2>&1 || true
adb install "$APK" >/dev/null || { echo "adb install failed" >&2; exit 1; }
adb logcat -c
adb logcat -v time > "$OUT/logcat-$SHARD.txt" 2>&1 &
LOGCAT_PID=$!
trap 'kill $LOGCAT_PID 2>/dev/null; set_online 2>/dev/null' EXIT

started=$SECONDS
if run_shard 1; then status=0; else
  echo "== retrying shard $SHARD"
  if run_shard 2; then status=0; else status=1; fi
fi
echo "== shard $SHARD: $([ $status = 0 ] && echo passed || echo FAILED) in $((SECONDS - started))s"
exit $status
