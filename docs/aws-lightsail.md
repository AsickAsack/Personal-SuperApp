# AWS Lightsail에 서버 올리기

윈도우 PC에서 AWS 서울에 작은 서버를 만들어 앱에 연결하는 순서입니다. 명령은 모두 웹 브라우저 안의 터미널에 붙여 넣습니다. 도메인이 없어도 되고, PC나 폰에 따로 설치할 것도 없습니다. 서버를 인터넷에 열지 않는 방법(Tailscale)은 [내 서버로 동기화하기](self-hosting.md#가-tailscale-인터넷에-열지-않기)에 있습니다.

> AWS 비밀번호, 접속 키, 처음 설정 코드, 동기화 암호는 채팅이나 이슈에 붙이지 마세요. 오류를 물어볼 때는 그 부분을 지우고 보내세요.

## 비용 (2027년 1월 기준)

| 항목 | 요금 |
| --- | --- |
| 서버 (메모리 1GB, 디스크 40GB, 공인 IPv4) | [월 7달러](https://aws.amazon.com/lightsail/pricing/), 한국은 [부가세 10%](https://aws.amazon.com/tax-help/apac-vat-rates/) 별도. 쓴 시간만큼 계산 |
| 서버 스냅샷 | 만들 때만. 1GB에 월 0.05달러 |
| 고정 IP | [서버에 붙어 있는 동안 무료](https://docs.aws.amazon.com/lightsail/latest/userguide/amazon-lightsail-frequently-asked-questions-faq-billing-and-account-management.html). 떼어 두면 1시간 뒤부터 시간당 0.005달러 |
| https 인증서 | [Let's Encrypt](https://letsencrypt.org/2026/01/15/6day-and-ip-general-availability), 무료 |

- **서버를 중지해도 요금은 계속 나옵니다.** [삭제해야 멈춥니다](https://docs.aws.amazon.com/lightsail/latest/userguide/amazon-lightsail-frequently-asked-questions-faq-billing-and-account-management.html).
- AWS를 처음 쓰는 사람은 가입할 때 100달러, 안내된 활동을 마치면 최대 100달러의 [크레딧](https://aws.amazon.com/free/free-tier-faqs/)을 더 받습니다. 예전에 AWS 계정이 있었다면 받지 못합니다.
- **무료 플랜은 6개월이 지나거나 크레딧을 다 쓰면 계정이 정지됩니다.** 그 뒤 90일 안에 유료 플랜으로 바꾸지 않으면 서버도 지워집니다. 계속 쓰려면 그 전에 유료 플랜으로 바꾸세요. 그때부터는 크레딧을 넘는 사용량이 청구됩니다.

## 1. AWS 가입하고 요금 알림 켜기

1. [AWS](https://aws.amazon.com/)에서 계정을 만듭니다. 플랜을 고르는 화면에서 시험해 볼 때는 무료 플랜을 고르면 됩니다.
2. 로그인한 뒤 오른쪽 위 계정 메뉴의 보안 자격 증명에서 MFA(2단계 인증)를 켭니다.
3. [비용 관리 화면](https://console.aws.amazon.com/cost-management/)에서 **Budgets > Create budget > Use a template (simplified) > Monthly cost budget**을 골라 10달러와 이메일을 적습니다. 알림만 오고 서버가 멈추지는 않습니다.

## 2. 서버 만들기 (여기서부터 요금)

1. [Lightsail 콘솔](https://lightsail.aws.amazon.com/)에서 **Create instance**를 누릅니다.
2. 지역이 **Seoul**(ap-northeast-2)이 아니면 **Change AWS Region and Availability Zone**으로 바꿉니다.
3. **Linux/Unix**, **OS Only**, **Ubuntu 24.04 LTS**를 고릅니다.
4. 네트워크는 **Dual-stack**, 크기는 **월 7달러(1GB)**를 고릅니다.
5. 이름을 `dovle`로 적고 **Create instance**를 누릅니다.
6. 왼쪽 메뉴의 **Networking > Create static IP**에서 서울을 고르고 방금 만든 서버에 붙입니다. 나온 IP를 적어 둡니다. 고정 IP가 없으면 서버를 중지했다 켤 때 주소가 바뀝니다.
7. 서버 이름을 눌러 **Networking** 탭으로 갑니다. **IPv4 Firewall**에 **HTTPS 443** 규칙을 더합니다. **HTTP 80**은 인증서를 받을 때 쓰고 **SSH 22**는 다음 단계에서 쓰므로 둡니다. 다른 포트는 열지 않습니다.

## 3. 서버에 설치하기

**Connect** 탭의 **Connect using SSH**를 누르면 터미널이 열립니다. 붙여 넣을 때는 터미널의 클립보드 아이콘을 눌러 나온 칸에 `Ctrl+V`로 넣은 뒤, 터미널 화면을 마우스 오른쪽 버튼으로 누릅니다.

메모리가 모자랄 때 쓸 스왑 2GB를 만듭니다. 한 번만 합니다.

```sh
sudo fallocate -l 2G /swapfile && sudo chmod 600 /swapfile && sudo mkswap /swapfile && sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
```

[Docker](https://docs.docker.com/engine/install/ubuntu/)를 설치하고 동기화 서버를 켭니다.

```sh
curl -fsSL https://get.docker.com -o get-docker.sh && sudo sh get-docker.sh
git clone https://github.com/AsickAsack/Personal-SuperApp.git
cd Personal-SuperApp/server
```

아래의 `203.0.113.10`을 **내 고정 IP로 바꿔서** 실행합니다.

```sh
printf 'DOMAIN=203.0.113.10\nCOMPOSE_PROFILES=https\n' > .env
sudo docker compose up -d
sudo docker compose logs server
```

마지막에 나오는 **처음 설정 코드** 12글자를 적어 둡니다. 안 보이면 잠시 뒤 마지막 줄만 다시 실행합니다.

도메인이 있으면 IP 대신 도메인을 적습니다. 그 전에 도메인을 산 곳에서 A 레코드를 고정 IP로 돌려 두세요. 나중에 IP에서 도메인으로 바꿔도 되지만, 주소가 달라지므로 기기마다 다시 연결해야 합니다.

[다른 안내](self-hosting.md)의 `docker` 명령도 이 서버에서는 앞에 `sudo`를 붙입니다.

## 4. https 주소 확인하기

PC 브라우저에서 `https://내 고정 IP/api/info`를 엽니다. 경고 없이 `"kind":"sync-server"`가 든 글이 나오면 된 것입니다. 이 주소의 `/api/info` 앞부분(`https://내 고정 IP`)이 서버 주소입니다.

열리지 않으면 1분쯤 기다린 뒤 `sudo docker compose logs caddy`를 봅니다. 대개 방화벽의 443이나 80이 닫혀 있거나 `.env`의 IP가 틀린 경우입니다.

인증서는 6일마다 바뀌고 서버가 저절로 갱신합니다. 서버를 며칠 꺼 두었다면 켠 뒤 잠시 기다리면 새로 받습니다.

## 5. 앱 연결하기

1. 앱의 사이드바 맨 아래에서 **설정 > 동기화**를 엽니다. 연결하기 전에는 **이 기기에만 저장**이라고 나옵니다. **서버 주소**에 위의 주소를 넣습니다.
2. **처음 설정 코드**를 넣고 **동기화 암호**를 새로 정해 연결합니다. 서버가 인터넷에 열려 있으므로 이 암호가 문을 지킵니다. 다른 곳에서 쓰지 않는, 서로 관계없는 낱말 네 개 이상처럼 긴 것으로 정하세요. 암호를 잊고 연결된 기기도 모두 잃으면 서버의 내용을 아무도 열 수 없으니 잘 보관하세요.
3. **설정 > 동기화**에 `모두 맞춰져 있습니다`가 나오면 끝입니다.

다음 기기부터는 서버 주소와 동기화 암호만 넣습니다. 앱이 켜져 있으면 고친 내용이 몇 초 안에 다른 기기에 나옵니다. 폰을 다시 켜거나 인터넷이 돌아왔을 때는 바로 맞춥니다.

## 6. 안전하게 두기

- **SSH 닫기**: 설치가 끝나면 방화벽의 **SSH 22** 규칙을 지우고, 서버에 들어갈 때만 다시 더합니다. 앱 연결에는 영향이 없습니다.
- **우분투 보안 업데이트**: 저절로 설치됩니다. 다시 켜야 적용되는 것도 새벽에 알아서 켜지게 하려면 한 번 실행합니다.

  ```sh
  echo 'Unattended-Upgrade::Automatic-Reboot "true";' | sudo tee /etc/apt/apt.conf.d/52reboot
  ```

- **서버 프로그램 업데이트**: 저절로 되지 않습니다. 한 달에 한 번쯤, 그리고 앱이 서버를 업데이트하라고 할 때 실행합니다.

  ```sh
  cd ~/Personal-SuperApp && git pull && cd server
  sudo apt update && sudo apt upgrade -y
  sudo docker compose pull caddy
  sudo docker compose build --pull
  sudo docker compose up -d
  ```

- **디스크**: 사진은 용량을 줄여 저장하고, 안 쓰는 사진은 30일쯤 뒤에 [저절로 지웁니다](self-hosting.md#사진).
- **백업**: 서버 밖에도 보관하려면 [백업](self-hosting.md#4-백업)을 따릅니다. `.env`에는 `COMPOSE_PROFILES=https,backup`으로 적습니다.

서버 주소는 비밀이 아닙니다. 인증서를 받으면 공개 기록에 남아 모르는 곳에서 접속해 보기도 합니다. 연결되지 않은 기기는 서버의 상태 말고는 아무것도 볼 수 없고, 로그인 시도는 횟수가 제한되며, 서버에는 암호문만 있습니다.

## 그만 쓰고 요금 멈추기

1. 기기마다 **설정 > 동기화**에서 **연결 끊기**를 누릅니다. 내용은 기기에 그대로 남습니다.
2. Lightsail의 **Instances**에서 서버의 **⋮** 메뉴를 열어 **Delete**, **Yes, delete**를 누릅니다. 서버의 내용은 되돌릴 수 없습니다.
3. 왼쪽 메뉴의 **Networking**에서 **고정 IP를 지웁니다.** 서버만 지우면 고정 IP 요금이 나옵니다.
4. **Snapshots**에 직접 만든 스냅샷이 있으면 지웁니다.
