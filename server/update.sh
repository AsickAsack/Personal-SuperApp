#!/bin/sh
# 서버를 새 버전으로 바꾼다. 쓰는 법은 docs/self-hosting.md의 "저절로 업데이트하기"
#   sudo sh update.sh install     10분마다 새 버전을 확인해 저절로 바꾼다 (systemd가 있는 리눅스)
#   sudo sh update.sh             지금 한 번 확인해 바꾼다
#   sudo sh update.sh uninstall   저절로 바꾸기를 끈다
#
# 새 버전은 저장소의 server-v1.2.3 태그로 안다. 태그는 시험을 통과한 이미지를 올린 뒤에만 생긴다(server-release.yml).
# 바꾸기 전에 DB 사본을 만들고, 새 버전이 정상으로 켜지지 않으면 사본과 이전 버전으로 되돌린다.
# 되돌린 버전은 다시 시도하지 않고 그다음 버전을 기다린다.
set -u

image=${SERVER_IMAGE:-ghcr.io/asickasack/dovle-server}
unit=dovle-server-update
state=/var/lib/$unit
here=$(cd "$(dirname "$0")" && pwd)
owner=$(stat -c %U "$here")

say() { echo "$*"; }
die() { echo "$*" >&2; exit 1; }
# 저장소의 파일 주인이 바뀌지 않게, 그리고 저장소의 훅이 관리자 권한으로 돌지 않게 주인 계정으로 실행한다.
repo() { runuser -u "$owner" -- env HOME="$(getent passwd "$owner" | cut -d: -f6)" git -C "$here" "$@"; }
compose() { docker compose --project-directory "$here" -f "$here/compose.yaml" --profile '*' "$@"; }
running() { compose ps --services --status running --status restarting; }
image_of() { docker inspect -f '{{.Image}}' "$(compose ps -q "$1")"; }
start() { compose up -d --no-build --wait --wait-timeout 180 "$@"; }

# 진행 중이라는 표시. 도중에 서버가 꺼져도 다음 실행이 이것을 보고 되돌린다.
#   새 버전, 이전 이미지, 이전 커밋이나 가지, 되돌릴 DB 사본(아직 없으면 -), 켜져 있던 서비스들
pending() { echo "$*" > "$state/pending.part" && mv "$state/pending.part" "$state/pending"; }

roll_back() {
  read -r version old ref copy services < "$state/pending"
  say "$version(으)로 바꾸지 못해 이전 버전으로 되돌립니다."
  echo "$version" > "$state/failed"
  compose logs --tail 30 server
  compose stop server
  # 새 이미지가 아직 sync-server인 동안 그 이미지로 되돌린다. 예전 이미지는 새 DB를 읽지 못할 수 있다.
  if [ "$copy" != - ]; then
    compose run --rm --no-deps -T server restore "$copy" || say "DB 사본 $copy(으)로 되돌리지 못했습니다."
    pending "$version $old $ref - $services"
  fi
  docker tag "$old" sync-server
  repo checkout -q "$ref"
  # shellcheck disable=SC2086 # 서비스 이름을 나눠 넘긴다
  start $services || die "이전 버전도 켜지지 않았습니다. 잠시 뒤 다시 합니다."
  rm "$state/pending"
  say "이전 버전으로 되돌렸습니다."
}

update_server() {
  latest=$(repo ls-remote --tags --refs origin 'server-v*' | sed 's|.*refs/tags/server-v||' | grep -E '^[0-9]+\.[0-9]+\.[0-9]+$' | sort -V | tail -1)
  [ -n "$latest" ] || { say "아직 나온 서버 버전이 없거나 저장소에 닿지 못했습니다."; return; }
  services=$(running | tr '\n' ' ')
  case " $services" in
    *" server "*) ;;
    *) say "서버가 꺼져 있어 바꾸지 않습니다."; return ;;
  esac
  old=$(image_of server)
  # 직접 빌드한 이미지에는 버전이 없다. 그때는 나온 버전으로 바꾼다.
  current=$(docker image inspect -f '{{index .Config.Labels "org.opencontainers.image.version"}}' "$old" | grep -E '^[0-9]')
  if [ "$(printf '%s\n' "$current" "$latest" | sort -V | tail -1)" = "$current" ]; then say "최신 버전입니다: $current"; return; fi
  if [ "$auto" = yes ] && [ "$(cat "$state/failed" 2> /dev/null)" = "$latest" ]; then
    say "$latest은(는) 전에 켜지지 않아 되돌렸습니다. 다음 버전을 기다립니다."
    return
  fi

  # 여기까지는 서버가 그대로 돈다. 실패하면 다음에 다시 한다.
  say "$latest을(를) 받습니다."
  docker pull -q "$image:$latest" || return 1
  repo fetch -q --no-tags origin "+refs/tags/server-v$latest:refs/tags/server-v$latest" || return 1
  ref=$(repo symbolic-ref -q --short HEAD || repo rev-parse HEAD)
  before=$(docker image inspect -f '{{.Id}}' sync-server:previous 2> /dev/null)
  docker tag "$old" sync-server:previous || return 1
  repo checkout -q --detach "server-v$latest" || { say "server 폴더에 직접 고친 파일이 있어 바꾸지 않았습니다."; return 1; }

  pending "$latest $old $ref - $services"
  copy=before-update-$(date -u +%Y%m%d%H%M%S).db
  docker tag "$image:$latest" sync-server && compose stop server \
    && compose run --rm --no-deps -T server snapshot "$copy" || { roll_back; return 1; }
  pending "$latest $old $ref $copy $services"
  # shellcheck disable=SC2086
  start $services || { roll_back; return 1; }
  rm -f "$state/pending" "$state/failed"
  docker image rm "$image:$latest" > /dev/null # 이름만 지운다. 이미지는 sync-server로 남는다.
  if [ -n "$before" ] && [ "$before" != "$old" ]; then docker image rm "$before" > /dev/null 2>&1; fi
  say "$latest(으)로 바꿨습니다. 바꾸기 전 DB 사본: $copy"
}

# 인터넷을 마주하는 Caddy와 백업 도구는 하루에 한 번 보안 수정을 받는다.
update_others() {
  if [ "$auto" = yes ] && [ -n "$(find "$state/others" -mmin -1440 2> /dev/null)" ]; then return; fi
  for service in $(running | grep -vx server); do
    old=$(image_of "$service")
    compose pull -q "$service" && compose up -d --no-build --no-deps "$service" || return 1
    if [ "$(image_of "$service")" != "$old" ]; then
      say "$service을(를) 새로 받았습니다."
      docker image rm "$old" > /dev/null 2>&1
    fi
  done
  touch "$state/others"
}

update() {
  mkdir -p "$state"
  exec 9> "$state/lock"
  flock 9
  if [ -e "$state/pending" ]; then roll_back; fi
  update_server
  result=$?
  update_others && return $result
}

install() {
  command -v systemctl > /dev/null || die "systemd가 있는 리눅스에서만 됩니다."
  cat > "/etc/systemd/system/$unit.service" << UNIT
[Unit]
Description=Dovle 동기화 서버 업데이트
Wants=network-online.target
After=network-online.target docker.service

[Service]
Type=oneshot
Environment=HOME=/root SERVER_IMAGE=$image
ExecStart=/bin/sh "$here/update.sh" auto
TimeoutStartSec=30min
UNIT
  cat > "/etc/systemd/system/$unit.timer" << UNIT
[Unit]
Description=Dovle 동기화 서버의 새 버전 확인

[Timer]
OnActiveSec=10min
OnUnitInactiveSec=10min
RandomizedDelaySec=1min

[Install]
WantedBy=timers.target
UNIT
  systemctl daemon-reload && systemctl enable --now "$unit.timer" || die "켜지 못했습니다."
  say "자동 업데이트를 켰습니다. 10분마다 새 버전을 확인합니다."
  update
}

uninstall() {
  systemctl disable --now "$unit.timer"
  rm -f "/etc/systemd/system/$unit.service" "/etc/systemd/system/$unit.timer"
  systemctl daemon-reload
  say "자동 업데이트를 껐습니다. 서버는 그대로 돕니다."
}

[ "$(id -u)" = 0 ] || die "sudo를 붙여 실행하세요."
auto=no
case "${1:-}" in
  "") update ;;
  auto) auto=yes; update ;;
  install) install ;;
  uninstall) uninstall ;;
  *) die "쓰는 법: sudo sh update.sh [install | uninstall]" ;;
esac
# 실행 중에 이 파일이 새 버전으로 바뀌므로 그 뒤를 읽지 않게 한다.
exit
