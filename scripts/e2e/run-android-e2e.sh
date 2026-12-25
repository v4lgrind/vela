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
#   !server-down      serveur injoignable, réseau de l'appareil actif
#   !server-up        accès au serveur rétabli
#   !artwork-stall    le serveur ne répond plus aux requêtes d'images
#                     (connexion morte), le reste passe (stall-proxy.py)
#   !artwork-ok       fin de « !artwork-stall »
#   !locale <tag>     change la langue de l'appareil (ex. fr-FR) et arrête l'app
#   !app-locale <tag> langue de l'app seule (Android 13+, Réglages > Applis >
#                     Vela > Langue) ; « none » revient à celle de l'appareil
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

STALL_PORT=$((JF_PORT + 1))
STALL_PID=

# L'app garde la même adresse : seul le port de l'hôte derrière change.
artwork_stall() {
  python3 -I scripts/e2e/stall-proxy.py "$STALL_PORT" "$JF_PORT" > "$OUT/stall-proxy.log" 2>&1 &
  STALL_PID=$!
  wait_for 10 curl -sf "http://localhost:$STALL_PORT/System/Info/Public" || return 1
  adb reverse "tcp:$JF_PORT" "tcp:$STALL_PORT" >/dev/null
}

artwork_ok() {
  reverse_on
  if [ -n "$STALL_PID" ]; then kill "$STALL_PID" 2>/dev/null; wait "$STALL_PID" 2>/dev/null; fi
  STALL_PID=
}

set_offline() {
  adb shell cmd connectivity airplane-mode enable
  adb reverse --remove "tcp:$JF_PORT"
}

set_online() {
  adb shell cmd connectivity airplane-mode disable
  reverse_on
}

# Langue de l'appareil, à chaud : via le récepteur de l'app pilote de Maestro
# (fournie dans son jar, version épinglée), comme `maestro start-device
# --device-locale`. Sans root ni redémarrage d'Android (un redémarrage de
# zygote a déjà fait planter l'émulateur).
set_locale() { # <tag> ex. fr-FR
  local tag=$1 lang=${1%-*} country=${1#*-}
  local jar apk="$E2E_DIR/maestro-app.apk"
  jar="$(dirname "$(dirname "$(readlink -f "$MAESTRO")")")/lib/maestro-client.jar"
  [ -f "$apk" ] || python3 -I -c 'import sys, zipfile; open(sys.argv[2], "wb").write(zipfile.ZipFile(sys.argv[1]).read("maestro-app.apk"))' "$jar" "$apk" || return 1
  adb install -r -g "$apk" </dev/null >/dev/null || return 1
  adb shell pm grant dev.mobile.maestro android.permission.CHANGE_CONFIGURATION </dev/null || return 1
  adb shell am broadcast -a dev.mobile.maestro.locale -n dev.mobile.maestro/.receivers.LocaleSettingReceiver \
    --es lang "$lang" --es country "$country" </dev/null | grep -q "data=\"${lang}_${country}\"" || return 1
  wait_for 30 sh -c "[ \"\$(adb shell getprop persist.sys.locale </dev/null | tr -d '\\r')\" = $tag ]" || return 1
  # Maestro installe sa propre copie du pilote au lancement suivant.
  adb uninstall dev.mobile.maestro </dev/null >/dev/null 2>&1
  adb shell am force-stop "$APP_ID" </dev/null
}

set_app_locale() { # <tag> ou none
  local tag=$1
  [ "$tag" = none ] && tag=""
  adb shell cmd locale set-app-locales "$APP_ID" --locales "$tag" </dev/null
  adb shell am force-stop "$APP_ID" </dev/null
}

# État de départ d'une tentative : réseau et accès au serveur rétablis, langue
# en-US. Une tentative qui échoue entre « !offline » et « !online », ou après
# « !locale », ne doit pas fausser la suivante.
reset_device_state() {
  if [ "$(adb shell getprop persist.sys.locale </dev/null | tr -d '\r')" != en-US ]; then
    echo "== reset locale en-US"
    set_locale en-US
  fi
  adb shell cmd locale set-app-locales "$APP_ID" </dev/null >/dev/null 2>&1
  artwork_ok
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
  # Bulle système « Viewing full screen » au 1er plein écran d'un appareil neuf
  # (CI) : elle capte le « back » qui doit quitter le lecteur.
  adb shell settings put secure immersive_mode_confirmations confirmed
  # Réglage d'accessibilité « Délai pour réagir » : les contrôles du lecteur
  # natif restent affichés 2 min au lieu de 3 s (Maestro lit l'écran en > 3 s).
  adb shell settings put secure accessibility_interactive_ui_timeout_ms 120000
  # Barre d'état sans icônes réseau / horloge / batterie : le signal mobile
  # simulé change sans arrêt, l'écran n'est alors jamais « stable » et Maestro
  # attend ~11 s après chaque tap. Ne touche pas à la connectivité.
  adb shell settings put secure icon_blacklist mobile,clock,wifi,battery,location,alarm_clock,volume,zen,bluetooth,cast,hotspot
  reverse_on
}

# run_shard <attempt> : 0 si tous les flows passent.
run_shard() {
  local attempt=$1 n=0 line
  local dir="$OUT/shard-$SHARD-try-$attempt"
  rm -rf "$dir" && mkdir -p "$dir"
  reset_device_state
  # Fichier lu sur le descripteur 3 : adb shell lit l'entrée standard et
  # avalerait sinon la suite du shard.
  while IFS= read -r line <&3 || [ -n "$line" ]; do
    line=${line%%#*}
    line=$(echo "$line" | xargs)
    [ -z "$line" ] && continue
    case $line in
      '!offline') echo "== device offline (airplane mode, server cut)"; set_offline ;;
      '!online') echo "== device online"; set_online ;;
      '!server-down') echo "== server unreachable (network up)"; adb reverse --remove "tcp:$JF_PORT" ;;
      '!server-up') echo "== server reachable"; reverse_on ;;
      '!artwork-stall') echo "== server stops answering image requests"; artwork_stall || { echo "== stall proxy did not start"; return 1; } ;;
      '!artwork-ok') echo "== server answers image requests again"; artwork_ok ;;
      '!app-locale '*) echo "== app locale ${line#!app-locale }"; set_app_locale "${line#!app-locale }" ;;
      '!locale '*) echo "== locale ${line#!locale }"; set_locale "${line#!locale }" || { echo "== locale change failed"; return 1; } ;;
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
trap 'kill $LOGCAT_PID 2>/dev/null; reset_device_state >/dev/null 2>&1' EXIT

started=$SECONDS
if run_shard 1; then status=0; else
  echo "== retrying shard $SHARD"
  if run_shard 2; then status=0; else status=1; fi
fi
# Lecture directe ou conversion : dépend des décodeurs de l'image de l'émulateur.
echo "== video play methods: $(grep -oE 'buildPlayer: .*playMethod=[A-Za-z]+' "$OUT/logcat-$SHARD.txt" | grep -oE '[A-Za-z]+$' | sort | uniq -c | xargs)"
echo "== shard $SHARD: $([ $status = 0 ] && echo passed || echo FAILED) in $((SECONDS - started))s"
exit $status
