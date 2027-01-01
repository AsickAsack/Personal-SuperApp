#!/usr/bin/env bash
# 초안 릴리스의 윈도우, 맥, 안드로이드 파일에 서명하고 공개한다. build 워크플로의 시험을 통과한 뒤에 쓴다.
# 서명 키는 이 기계를 떠나지 않는다. 서명만 GitHub로 보낸다.
# 실행: ANDROID_HOME=<SDK 폴더> scripts/publish.sh <서명 키 폴더> <소유자/저장소>
#   서명 키 폴더: updater.key, updater.properties(password), superapp.jks, keystore.properties(password, keyAlias)
#   ANDROID_HOME에는 build-tools만 있으면 된다.
set -euo pipefail
keys=$1 repo=$2
version=$(jq -r .version src-tauri/tauri.conf.json)
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
property() { sed -n "s/^$2=//p" "$keys/$1"; }

gh api "repos/$repo/releases" --jq ".[] | select(.tag_name == \"v$version\" and .draft) | .assets[] | \"\(.id) \(.name)\"" > "$work/assets"
mkdir "$work/files"
while read -r id name; do
  case $name in *-setup.exe | *.app.tar.gz | *-unsigned.apk) gh api -H 'Accept: application/octet-stream' "repos/$repo/releases/assets/$id" > "$work/files/$name" ;; esac
done < "$work/assets"
[ "$(ls "$work/files" | wc -l)" = 3 ] || { echo "v$version 초안에 윈도우, 맥, 안드로이드 파일이 다 있지 않다: $(cut -d' ' -f2 "$work/assets" | xargs)" >&2; exit 1; }

update_signature() {
  TAURI_SIGNING_PRIVATE_KEY_PASSWORD=$(property updater.properties password) \
    node_modules/.bin/tauri signer sign -f "$keys/updater.key" --app-version "$version" "$1" > /dev/null
  cat "$1.sig"
  rm "$1.sig"
}
apk_signature() {
  local apksigner
  apksigner=$(ls "$ANDROID_HOME"/build-tools/*/apksigner | sort -V | tail -1)
  PASSWORD=$(property keystore.properties password) "$apksigner" sign --ks "$keys/superapp.jks" --ks-key-alias "$(property keystore.properties keyAlias)" --ks-pass env:PASSWORD \
    --v1-signing-enabled false --v4-signing-enabled false --alignment-preserved true --out "$work/signed.apk" "$1" > /dev/null
  node scripts/apk-signature.mjs extract "$1" "$work/signed.apk"
}
windows=$(update_signature "$work"/files/*-setup.exe)
macos=$(update_signature "$work"/files/*.app.tar.gz)
android=$(apk_signature "$work"/files/*-unsigned.apk)
signatures=$(jq -nc --arg windows "$windows" --arg macos "$macos" --arg android "$android" '$ARGS.named')
scripts/assemble.sh "$work/files" "$signatures" https://example.invalid
gh api -X POST "repos/$repo/actions/workflows/publish.yml/dispatches" -f ref=main -f "inputs[signatures]=$signatures"
echo "v$version 공개를 시작했다"
