#!/bin/bash
# Double-click me (macOS): installs Ninja YT's helper and links it to Chrome.
# If macOS says it cannot be opened: right-click this file -> Open -> Open.
cd "$(dirname "$0")" || exit 1
bash ./install.sh
echo
read -n 1 -s -r -p "Press any key to close this window…"
