#!/bin/bash
# server/update.sh를 진짜 Docker로 시험한다. 저장소와 이미지 저장소를 이 컴퓨터 안에 흉내 내고,
# 기기 하나가 올린 기록이 업데이트와 되돌리기 뒤에도 남는지 본다.
#   sudo e2e/server-update.sh
# OLD=<폴더>를 주면 처음 켤 서버를 그 server 폴더로 빌드한다(지난 버전에서 올라오는지 볼 때).
# BUILD_FLAGS로 docker build에 옵션을 더한다.
set -euo pipefail
cd "$(dirname "$0")/.."
if docker image inspect sync-server > /dev/null 2>&1 || [ -e /var/lib/dovle-server-update ]; then
  echo "이 컴퓨터에는 이미 동기화 서버가 있어 시험하지 않습니다."; exit 1
fi
work=$(mktemp -d)
chmod 755 "$work"
user=${SUDO_USER:-nobody}
export COMPOSE_PROJECT_NAME=sync-update-test SERVER_IMAGE=localhost:5099/dovle-server
app=$work/app/server
url=http://127.0.0.1:18080/api
cleanup() {
  code=$?
  [ $code = 0 ] || (cd "$app" && docker compose logs --tail 40) || true
  if [ -n "${installed:-}" ]; then sh "$app/update.sh" uninstall; fi
  (cd "$app" && docker compose down -v) > /dev/null 2>&1 || true
  docker rm -f update-test-registry > /dev/null
  docker image rm -f sync-server sync-server:previous "$SERVER_IMAGE":{1.9.0,1.9.1,1.9.2} test-old > /dev/null 2>&1 || true
  rm -rf "$work" /var/lib/dovle-server-update
  exit $code
}
trap cleanup EXIT
step() { echo; echo "== $*"; }
fail() { echo "실패: $*"; exit 1; }
git_() { git -c safe.directory='*' -c user.name=test -c user.email=test@example.com -C "$work/source" "$@"; }

step "이미지 빌드"
mkdir "$work/source"
cp -r server "$work/source/server"
rm -rf "$work"/source/server/{bin,obj,data,.env}
git_ init -q -b main
printf 'bin/\nobj/\n.env\n' > "$work/source/.gitignore"
git_ add -A
git_ commit -qm old
# 켜지면서 DB를 새 모양으로 바꾸지만 정상이 되지 못하는 버전. 예전 서버는 이 DB를 열지 못한다.
cp -r "$work/source/server" "$work/broken"
sed -i '/^    static readonly string\[\] Migrations/,/^    \];/s|^    \];|        "CREATE TABLE broken (id TEXT)",\n    ];|' "$work/broken/Store.cs"
sed -i 's|IsSuccessStatusCode ? 0 : 1|IsSuccessStatusCode ? 1 : 1|' "$work/broken/Program.cs"
grep -q broken "$work/broken/Store.cs" && grep -q "1 : 1" "$work/broken/Program.cs"
# 시험을 빨리 끝내려고 상태를 자주 확인한다.
sed -i 's|--interval=30s|--interval=2s|' "$work/broken/Dockerfile"
docker run -d --name update-test-registry -p 127.0.0.1:5099:5000 registry:2 > /dev/null
build() { docker build -q ${BUILD_FLAGS:-} -t "$@" > /dev/null; }
build test-old "${OLD:-$work/source/server}" & a=$!
build "$SERVER_IMAGE:1.9.0" --label org.opencontainers.image.version=1.9.0 "$work/source/server" & b=$!
build "$SERVER_IMAGE:1.9.1" --label org.opencontainers.image.version=1.9.1 "$work/broken" & c=$!
wait $a; wait $b; wait $c
echo "FROM $SERVER_IMAGE:1.9.0" | docker build -q -t "$SERVER_IMAGE:1.9.2" --label org.opencontainers.image.version=1.9.2 - > /dev/null
for v in 1.9.0 1.9.1 1.9.2; do docker push -q "$SERVER_IMAGE:$v"; docker image rm "$SERVER_IMAGE:$v" > /dev/null; done
release() { echo "# $1" >> "$work/source/server/compose.yaml"; git_ commit -qam "$1"; git_ tag "server-v$1"; }

step "예전 서버를 켜고 기기 하나를 연결한다"
chown -R "$user" "$work/source"
mkdir "$work/app" && chown "$user" "$work/app"
runuser -u "$user" -- git -c safe.directory='*' clone -q "file://$work/source" "$work/app"
printf 'PORT=18080\nDOMAIN=localhost\nCOMPOSE_PROFILES=https\nCOMPOSE_PROJECT_NAME=%s\n' "$COMPOSE_PROJECT_NAME" > "$app/.env"
docker tag test-old sync-server
(cd "$app" && docker compose up -d --no-build --wait --quiet-pull)
code=$(cd "$app" && docker compose logs server | sed -n 's/.*처음 설정 코드: //p')
secret=$(printf 'x%.0s' {1..44})
json=(-H 'content-type: application/json')
token=$(curl -sf "${json[@]}" "$url/setup" -d "{\"setupCode\":\"$code\",\"authKey\":\"$secret\",\"salt\":\"$secret\",\"iterations\":600000,\"wrappedKey\":\"$secret\",\"deviceName\":\"시험\"}" | jq -r .token)
json+=(-H "authorization: Bearer $token")
cursor=$(curl -sf "${json[@]}" "$url/changes" -d '{"since":"0","records":[{"key":"first","data":"aGVsbG8="}]}' | jq -r .cursor)
intact() {
  [ "$(curl -sf "${json[@]}" "$url/changes?since=0" | jq -c '[[.records[].key], .cursor]')" = "[[\"first\"],\"$cursor\"]" ] || fail "기록이 달라졌다"
  curl -skf --retry 5 --retry-all-errors --retry-delay 1 -o /dev/null https://localhost/api/info || fail "Caddy로 닿지 않는다"
  [ "$(stat -c %U "$app/compose.yaml")" = "$user" ] || fail "파일 주인이 바뀌었다"
  [ ! -e /var/lib/dovle-server-update/pending ] || fail "진행 중 표시가 남았다"
}
version() { docker image inspect -f '{{index .Config.Labels "org.opencontainers.image.version"}}' "$(docker inspect -f '{{.Image}}' "$(cd "$app" && docker compose ps -q server)")"; }
started() { docker inspect -f '{{.Id}} {{.State.StartedAt}}' "$(cd "$app" && docker compose ps -q server)"; }
intact

step "나온 버전이 없으면 그대로 둔다"
was=$(started)
sh "$app/update.sh"
[ "$(started)" = "$was" ] || fail "서버를 건드렸다"

step "새 버전으로 바꾼다"
release 1.9.0
if [ -d /run/systemd/system ]; then
  installed=yes
  sh "$app/update.sh" install
  systemctl is-active dovle-server-update.timer
else
  sh "$app/update.sh"
fi
[ "$(version)" = 1.9.0 ] || fail "바뀌지 않았다"
grep -q '# 1.9.0' "$app/compose.yaml" || fail "구성 파일이 그대로다"
intact

[ -e /var/lib/dovle-server-update/others ] || fail "Caddy의 새 버전을 확인하지 않았다"

step "최신이면 그대로 둔다"
was=$(started)
if [ -n "${installed:-}" ]; then systemctl start dovle-server-update.service; else sh "$app/update.sh" auto; fi
[ "$(started)" = "$was" ] || fail "서버를 건드렸다"

step "켜지지 않는 버전은 DB까지 되돌린다"
release 1.9.1
if sh "$app/update.sh" auto; then fail "실패를 알리지 않았다"; fi
[ "$(version)" = 1.9.0 ] || fail "되돌리지 않았다"
if grep -q '# 1.9.1' "$app/compose.yaml"; then fail "구성 파일을 되돌리지 않았다"; fi
intact
was=$(started)
sh "$app/update.sh" auto
[ "$(started)" = "$was" ] || fail "되돌린 버전을 또 시도했다"

step "도중에 꺼졌으면 다음 실행이 되살린다"
image=$(docker inspect -f '{{.Image}}' "$(cd "$app" && docker compose ps -q server)")
echo "1.9.1 $image $(git -c safe.directory='*' -C "$app" rev-parse HEAD) - server caddy" > /var/lib/dovle-server-update/pending
(cd "$app" && docker compose stop server)
sh "$app/update.sh" auto
intact

step "그다음 버전으로 바꾼다"
release 1.9.2
sh "$app/update.sh" auto
[ "$(version)" = 1.9.2 ] || fail "바뀌지 않았다"
intact

step "일부러 끈 서버는 켜지 않는다"
(cd "$app" && docker compose stop server)
sh "$app/update.sh" auto
[ -z "$(cd "$app" && docker compose ps -q server)" ] || fail "서버를 켰다"
echo; echo "모두 통과"
