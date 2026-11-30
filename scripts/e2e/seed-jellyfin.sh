#!/usr/bin/env bash
# Lance un Jellyfin de test vierge, termine l'assistant, crée les bibliothèques
# et attend l'indexation complète. Écrit $E2E_DIR/env (JF_URL, JF_TOKEN, JF_USER_ID).
#
# Env : E2E_DIR (.e2e), JF_CONTAINER (vela-e2e-jf), JF_PORT (8096),
#       JF_IMAGE (jellyfin/jellyfin:12).
set -euo pipefail
cd "$(dirname "$0")/../.."
. scripts/e2e/lib.sh
unset JF_TOKEN

JF_IMAGE=${JF_IMAGE:-jellyfin/jellyfin:12}
EXPECTED_ITEMS=36 # 3 films + 28 films de remplissage + 2 épisodes + 3 pistes
# Titres attendus une fois les NFO / tags lus (le scan nomme d'abord d'après les fichiers).
EXPECTED_NAMES="Alpha Test|E2E Movie|E2E Pilot|E2E Second Episode|$(seq -f 'Filler %02g' -s '|' 1 28)|First Track|Second Track|Third Track|Zulu Test"

mkdir -p "$E2E_DIR"
E2E_ABS=$(cd "$E2E_DIR" && pwd)
[ -d "$E2E_ABS/media/movies" ] || scripts/e2e/make-media.sh "$E2E_ABS/media"

docker rm -f "$JF_CONTAINER" >/dev/null 2>&1 || true
rm -rf "$E2E_ABS/jf"
mkdir -p "$E2E_ABS/jf/config" "$E2E_ABS/jf/cache"
docker run -d --name "$JF_CONTAINER" --user "$(id -u):$(id -g)" \
  -p "$JF_PORT:8096" \
  -v "$E2E_ABS/jf/config:/config" -v "$E2E_ABS/jf/cache:/cache" \
  -v "$E2E_ABS/media:/media:ro" \
  "$JF_IMAGE" >/dev/null

# /System/Info/Public répond 200 très tôt puis 503 pendant les tâches de
# démarrage : on attend que l'assistant lui-même réponde.
jf_ready() {
  [ "$(curl -s "$JF_URL/health")" = Healthy ] && jf_api GET /Startup/Configuration
}
echo "Jellyfin: waiting for $JF_URL"
wait_for 180 jf_ready

# Assistant de premier lancement.
jf_api POST /Startup/Configuration \
  '{"UICulture":"en-US","MetadataCountryCode":"US","PreferredMetadataLanguage":"en"}' >/dev/null
jf_api GET /Startup/User >/dev/null
jf_api POST /Startup/User '{"Name":"vela","Password":"vela"}' >/dev/null
jf_api POST /Startup/RemoteAccess '{"EnableRemoteAccess":true}' >/dev/null
jf_api POST /Startup/Complete >/dev/null

auth=$(jf_api POST /Users/AuthenticateByName '{"Username":"vela","Pw":"vela"}')
JF_TOKEN=$(json_get 'd["AccessToken"]' <<<"$auth")
JF_USER_ID=$(json_get 'd["User"]["Id"]' <<<"$auth")
export JF_TOKEN

# Quick Connect disponible, et reprise possible sur des médias de quelques
# secondes (par défaut Jellyfin ne propose la reprise qu'au-delà de 5 min).
conf=$(jf_api GET /System/Configuration |
  json_get 'json.dumps({**d, "QuickConnectAvailable": True, "MinResumeDurationSeconds": 0, "MinResumePct": 1})')
jf_api POST /System/Configuration "$conf" >/dev/null

# Aucune source internet : les titres viennent des NFO / tags locaux, sinon
# Jellyfin renomme les médias de test d'après de vrais films ou séries.
LIBRARY_OPTIONS=$(python3 -I -c '
import json
types = ["Movie", "Series", "Season", "Episode", "MusicAlbum", "MusicArtist", "Audio", "Person", "BoxSet"]
print(json.dumps({"LibraryOptions": {
    "EnableInternetProviders": False,
    "MetadataCountryCode": "US",
    "PreferredMetadataLanguage": "en",
    "TypeOptions": [{"Type": t, "MetadataFetchers": [], "ImageFetchers": []} for t in types],
}}))')
add_library() { # <nom> <type> <dossier>
  jf_api POST "/Library/VirtualFolders?name=$1&collectionType=$2&paths=$3&refreshLibrary=false" \
    "$LIBRARY_OPTIONS" >/dev/null
}
add_library Movies movies /media/movies
add_library Shows tvshows /media/shows
add_library Music music /media/music
jf_api POST /Library/Refresh >/dev/null

item_count() {
  jf_api GET "/Items?Recursive=true&IncludeItemTypes=Movie,Episode,Audio&userId=$JF_USER_ID" |
    json_get 'd["TotalRecordCount"]'
}
item_names() {
  jf_api GET "/Items?Recursive=true&IncludeItemTypes=Movie,Episode,Audio&userId=$JF_USER_ID" |
    json_get '"|".join(sorted(i["Name"] for i in d["Items"]))'
}
indexed() { [ "$(item_count)" -ge "$EXPECTED_ITEMS" ] && [ "$(item_names)" = "$EXPECTED_NAMES" ]; }
echo "Jellyfin: waiting for $EXPECTED_ITEMS items to be indexed"
if ! wait_for 120 indexed; then
  echo "Jellyfin: indexed $(item_count)/$EXPECTED_ITEMS items: $(item_names)" >&2
  echo "          expected: $EXPECTED_NAMES" >&2
  exit 1
fi

cat > "$E2E_DIR/env" <<EOF
JF_URL=$JF_URL
JF_TOKEN=$JF_TOKEN
JF_USER_ID=$JF_USER_ID
EOF
echo "Jellyfin ready: $JF_URL ($(item_count) items), env written to $E2E_DIR/env"
