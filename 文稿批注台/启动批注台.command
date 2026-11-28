#!/bin/bash
BASE="$(cd -- "$(dirname -- "$0")" && pwd)"
/usr/bin/nohup /bin/bash "$BASE/launch.sh" >/dev/null 2>&1 </dev/null &
exit 0
