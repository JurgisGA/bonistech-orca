#!/bin/bash
set -euo pipefail
umask 077
export HOME=/data/home
if [[ $EUID == 0 ]]; then
  [[ ! -L "$HOME" ]] || exit 1
  install -d -m 700 -o node -g node "$HOME"
  exec gosu node "$0" "$@"
fi
cd "$HOME"
case "${1:-serve}" in
  shell) exec /bin/bash --noprofile --norc -i ;;
  check)
    claude --version
    codex --version
    orca-ide status --json
    orca-ide orchestration task-list --json
    exit 0 ;;
  serve) ;;
  *) echo 'Usage: pilot serve|shell|check' >&2; exit 2 ;;
esac
if [[ -n ${RAILWAY_PROJECT_ID:-} && ${RAILWAY_VOLUME_MOUNT_PATH:-} != /data ]]; then
  echo 'Pilot stopped. Attach a Railway volume at /data before signing in.' >&2
  exit 1
fi
# Pairing URLs are credentials. Keep all runtime output off Railway logs.
log=$(mktemp /tmp/orca-private.XXXXXXXX)
ln -sfn "$log" "$HOME/last-server-log"
echo 'Starting private Orca on loopback. Run pilot check via Railway SSH.'
(
  for attempt in {1..60}; do
    if timeout 10 orca-ide status --json >/dev/null 2>&1; then
      echo 'Orca status OK'
      if timeout 10 orca-ide orchestration task-list --json >/dev/null 2>&1; then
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
exec orca-ide serve --supervise --bind 127.0.0.1 --port 6768 --pairing-address 127.0.0.1 --refuse-public >"$log" 2>&1
