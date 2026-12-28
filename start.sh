#!/bin/bash
set -euo pipefail
umask 077
export HOME=/data/home
if [[ $EUID == 0 ]]; then
  [[ ! -L "$HOME" ]] || exit 1
  install -d -m 700 -o node -g node "$HOME"
  exec gosu node "$0" "$@"
fi
export PATH="/opt/orca-server/bin:/usr/local/bin:/usr/bin:/bin:$HOME/.local/bin"
readonly ORCA=/opt/orca-server/bin/orca-ide
if [[ ! -x "$ORCA" ]]; then
  echo "Missing or non-executable Orca CLI: $ORCA" >&2
  exit 1
fi
cd "$HOME"
case "${1:-serve}" in
  pair) exec "$ORCA" pair --address wss://factory.bonistech.com ;;
  shell) exec /bin/bash --noprofile --norc -i ;;
  check)
    claude --version
    codex --version
    "$ORCA" status --json
    "$ORCA" orchestration task-list --json
    exit 0 ;;
  serve) ;;
  *) echo 'Usage: pilot serve|shell|check|pair' >&2; exit 2 ;;
esac
if [[ -n ${RAILWAY_PROJECT_ID:-} && ${RAILWAY_VOLUME_MOUNT_PATH:-} != /data ]]; then
  echo 'Pilot stopped. Attach a Railway volume at /data before signing in.' >&2
  exit 1
fi
node /opt/gateway.cjs &
gateway=$!
unset ORCA_WEB_PASSWORD
# Pairing URLs are credentials. Keep all runtime output off Railway logs.
log=$(mktemp /tmp/orca-private.XXXXXXXX)
ln -sfn "$log" "$HOME/last-server-log"
echo 'Starting private Orca on loopback. Run pilot check via Railway SSH.'
(
  for attempt in {1..60}; do
    if timeout 10 "$ORCA" status --json >/dev/null 2>&1; then
      echo 'Orca status OK'
      if timeout 10 "$ORCA" orchestration task-list --json >/dev/null 2>&1; then
        echo 'Orchestration task-list OK'
      else
        echo 'Orchestration unconfirmed. Run pilot check privately.'
      fi
      exit 0
    fi
    sleep 2
  done
  echo 'Startup unconfirmed. Inspect the private log via pilot shell.' >&2
) &
"$ORCA" serve --supervise --bind 127.0.0.1 --port 6769 --pairing-address wss://factory.bonistech.com --refuse-public --no-pairing >"$log" 2>&1 &
runtime=$!
trap 'kill "$runtime" "$gateway" 2>/dev/null || true' EXIT
trap 'exit 0' TERM INT
wait -n "$gateway" "$runtime" || true
echo 'Orca or web gateway exited.' >&2
exit 1
