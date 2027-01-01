#!/usr/bin/env bash
# branding/의 그림으로 앱 아이콘을 모두 다시 만든다. 실행: scripts/icons.sh
set -euo pipefail
cd "$(dirname "$0")/.."
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
pnpm tauri icon branding/icons.json > /dev/null
# 맥 아이콘만 둘레에 여백이 있는 그림으로 바꾼다.
pnpm tauri icon branding/icon-macos.svg -o "$work" > /dev/null
cp "$work/icon.icns" src-tauri/icons/icon.icns
# 안드로이드 7 이하가 쓰는 한 장짜리 아이콘은 위에서 가장자리가 잘려, 이것도 여백이 있는 그림으로 바꾼다.
for dir in "$work"/android/mipmap-*dpi; do
  cp "$dir/ic_launcher.png" "$dir/ic_launcher_round.png" "src-tauri/gen/android/app/src/main/res/$(basename "$dir")/"
done
rm -rf src-tauri/icons/ios src-tauri/icons/64x64.png # 쓰지 않는다
