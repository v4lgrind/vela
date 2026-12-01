# Fonctions partagées des scripts E2E Android. À sourcer, pas à exécuter.

E2E_DIR=${E2E_DIR:-.e2e}
JF_CONTAINER=${JF_CONTAINER:-vela-e2e-jf}
JF_PORT=${JF_PORT:-8096}
JF_URL=${JF_URL:-http://localhost:$JF_PORT}

jf_auth_header() {
  local h='MediaBrowser Client="vela-e2e", Device="ci", DeviceId="vela-e2e-seed", Version="1"'
  if [ -n "${JF_TOKEN:-}" ]; then h="$h, Token=\"$JF_TOKEN\""; fi
  printf '%s' "$h"
}

# jf_api <METHOD> <path> [json_body] → corps de la réponse ; échoue si HTTP >= 400.
jf_api() {
  local method=$1 path=$2 body=${3:-}
  local args=(-sS --fail-with-body -X "$method" -H "Authorization: $(jf_auth_header)")
  if [ -n "$body" ]; then args+=(-H 'Content-Type: application/json' --data "$body"); fi
  curl "${args[@]}" "$JF_URL$path"
}

# wait_for <timeout_s> <cmd…> : relance la commande chaque seconde jusqu'au succès.
wait_for() {
  local timeout=$1; shift
  local deadline=$((SECONDS + timeout))
  until "$@" >/dev/null 2>&1; do
    if [ "$SECONDS" -ge "$deadline" ]; then
      echo "timeout (${timeout}s): $*" >&2
      return 1
    fi
    sleep 1
  done
}

# json_get <python expression on d> : lit du JSON sur stdin.
json_get() {
  python3 -I -c "import sys, json; d = json.load(sys.stdin); print($1)"
}
