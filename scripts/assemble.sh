#!/usr/bin/env bash
# 받아 둔 릴리스 파일에 서명을 붙이고 확인한 뒤 latest.json을 만든다. 공개하기 전에 키가 있는 곳(publish.sh)과 GitHub(publish.yml)에서 똑같이 돌린다.
# 실행: scripts/assemble.sh <릴리스 파일 폴더> <서명 JSON> <받을 주소의 앞부분>
set -euo pipefail
folder=$1 signatures=$2 base=$3
# 첫 APK(0.1.0)부터 쓴 인증서. 바뀌면 폰에서 앱을 지우고 다시 깔아야 해서 데이터가 사라진다.
certificate=abe38d9e17c3f6c6d92826d048854eeb64de3648c91a2169c1e676b6ddf2d803

unsigned=$(ls "$folder"/*-unsigned.apk)
apk=${unsigned%-unsigned.apk}.apk
node scripts/apk-signature.mjs apply "$unsigned" "$(jq -r .android <<< "$signatures")" "$apk"
apksigner=$(ls "$ANDROID_HOME"/build-tools/*/apksigner | sort -V | tail -1)
"$apksigner" verify --print-certs "$apk" | grep -q "certificate SHA-256 digest: $certificate" || { echo "APK의 인증서가 다르다" >&2; exit 1; }
node scripts/latest.mjs "$folder" "$signatures" "$base" > "$folder/latest.json"
