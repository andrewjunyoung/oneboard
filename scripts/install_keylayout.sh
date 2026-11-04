#!/bin/bash
# Installs the Oneboard keyboard layout for every user on this Mac. Log out and back in,
# then add it under System Settings > Keyboard > Input Sources.
set -euo pipefail
cd "$(dirname "$0")/.."
sudo cp src/cjk/iso_odvorak.keylayout "/Library/Keyboard Layouts/iso_odvorak.keylayout"
