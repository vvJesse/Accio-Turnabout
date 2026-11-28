#!/bin/zsh
set -euo pipefail
task_dir="$(cd -- "$(dirname -- "$0")" && pwd)"
task_python="$HOME/.cache/codex-runtimes/codex-primary-runtime/dependencies/python/bin/python3"
if [[ ! -x "$task_python" ]]; then task_python=python3; fi
"$task_python" "$task_dir/工具/生成Word.py" --replace "$@"
printf '\n按回车关闭。\n'
read -r task_answer
