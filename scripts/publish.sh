#!/usr/bin/env bash
# 초안 릴리스의 윈도우 설치 파일에 서명하고 공개한다. build 워크플로의 시험을 통과한 뒤에 쓴다.
# 실행: scripts/publish.sh <updater.key와 updater.properties가 있는 폴더> <소유자/저장소>
set -euo pipefail
keys=$1 repo=$2
version=$(node -p 'JSON.parse(fs.readFileSync("src-tauri/tauri.conf.json")).version')
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT

asset=$(gh api "repos/$repo/releases" --jq ".[] | select(.tag_name == \"v$version\" and .draft) | .assets[] | select(.name | endswith(\"-setup.exe\")) | .id")
[ -n "$asset" ] || { echo "v$version 초안에 설치 파일이 없다" >&2; exit 1; }
gh api -H 'Accept: application/octet-stream' "repos/$repo/releases/assets/$asset" > "$work/setup.exe"
TAURI_SIGNING_PRIVATE_KEY_PASSWORD=$(sed -n 's/^password=//p' "$keys/updater.properties") \
  node_modules/.bin/tauri signer sign -f "$keys/updater.key" --app-version "$version" "$work/setup.exe" > /dev/null
node scripts/latest.mjs "$work/setup.exe" "$(cat "$work/setup.exe.sig")" "https://example.invalid" > /dev/null
gh api -X POST "repos/$repo/actions/workflows/publish.yml/dispatches" -f ref=main -f "inputs[signature]=$(cat "$work/setup.exe.sig")"
echo "v$version 공개를 시작했다"
