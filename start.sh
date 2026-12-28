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
export XDG_CONFIG_HOME="$HOME/.config"
export ORCA_USER_DATA_PATH="$XDG_CONFIG_HOME/orca"
ready() {
  timeout 12 "$ORCA" status --json | python3 -c '
import json, socket, sys
try:
    d = json.load(sys.stdin)
    rt = d["result"]["runtime"]
    if d.get("ok") is not True or rt.get("reachable") is not True:
        print("Orca unavailable:", rt.get("state","unknown"), file=sys.stderr)
        sys.exit(1)
    socket.create_connection(("127.0.0.1",6769),2).close()
except (ValueError, KeyError, TypeError, OSError, AttributeError):
    sys.exit("Orca status or local listener unavailable")
'
}
diagnose() {
  echo "Orca diagnostic (no raw logs)"
  ps -u "$EUID" -o pid,ppid,stat,comm || true
  if [[ -r "$HOME/last-server-log" ]]; then
    if grep -Eqi 'OrcadInstanceLockError|orcad_instance_lock|already owns the data root|profile lock' "$HOME/last-server-log"; then
      echo 'Orca diagnostic: profile lock detected (not removed)'
    fi
    grep -Eio 'EACCES|EPERM|EADDRINUSE|ENOENT|ENOSPC|GLIBC_[.0-9]+|lib[a-z0-9_.-]+[.]so[.0-9]*|SQLITE_[A-Z_]+|terminal daemon did not start|stale lock|gave up|unrecognized option|unknown flag|cannot find module|SIG[A-Z]{3,6}' "$HOME/last-server-log" | sort | uniq -c || true
  fi
}
case "${1:-serve}" in
  pair) ready || { diagnose; exit 1; }; exec "$ORCA" pair --address wss://factory.bonistech.com ;;
  shell) exec /bin/bash --noprofile --norc -i ;;
  check)
    claude --version
    codex --version
    ready || { diagnose; exit 1; }
    echo "Orca runtime reachable on port 6769"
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
log=$(mktemp "$HOME/orca-start.XXXXXXXX")
ln -sfn "$log" "$HOME/last-server-log"
find "$HOME" -maxdepth 1 -type f -name 'orca-start.????????' -mtime +2 -delete
echo 'Starting private Orca on loopback. Run pilot check via Railway SSH.'
(
  for attempt in {1..30}; do
    if ready >/dev/null 2>&1; then
      echo 'Orca runtime reachable on port 6769'
      exit 0
    fi
    sleep 2
  done
  diagnose
) &
"$ORCA" serve --bind 127.0.0.1 --port 6769 --pairing-address wss://factory.bonistech.com --refuse-public --no-pairing >"$log" 2>&1 &
runtime=$!
trap 'kill "$runtime" "$gateway" 2>/dev/null || true' EXIT
trap 'exit 0' TERM INT
status=0
wait -n -p stopped "$gateway" "$runtime" || status=$?
case "${stopped:-}" in
  "$gateway") component=gateway ;;
  "$runtime") component=runtime ;;
  *) component=unknown ;;
esac
echo "Orca process exited: component=$component status=$status" >&2
diagnose
exit 1
