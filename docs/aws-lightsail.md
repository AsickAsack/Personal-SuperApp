# AWS Lightsail에 서버 올리기

윈도우 PC에서 AWS 서울에 작은 서버를 만들고, Tailscale로 이어 앱에 연결하는 순서입니다. 명령은 모두 웹 브라우저 안의 터미널에 붙여 넣습니다. 인터넷에 서비스 포트를 열지 않습니다. 다른 방법은 [내 서버로 동기화하기](self-hosting.md)에 있습니다.

> AWS 비밀번호, 접속 키, 처음 설정 코드, 동기화 암호는 채팅이나 이슈에 붙이지 마세요. 오류를 물어볼 때는 그 부분을 지우고 보내세요.

## 비용 (2027년 1월 기준)

| 항목 | 요금 |
| --- | --- |
| 서버 (메모리 1GB, 디스크 40GB, 공인 IPv4) | [월 7달러](https://aws.amazon.com/lightsail/pricing/), 한국은 [부가세 10%](https://aws.amazon.com/tax-help/apac-vat-rates/) 별도. 쓴 시간만큼 계산 |
| 서버 스냅샷 | 만들 때만. 1GB에 월 0.05달러 |
| Tailscale | [개인용 무료 요금제](https://tailscale.com/pricing). 비상업적 용도만 됩니다 |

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
6. 상태가 **Running**이 되면 이름을 눌러 **Networking** 탭으로 갑니다. **IPv4 Firewall**과 **IPv6 Firewall** 양쪽에서 **HTTP 80** 규칙을 지웁니다. **SSH 22**는 다음 단계의 접속에 쓰므로 둡니다.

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
sudo docker compose up -d
sudo docker compose logs server
```

마지막에 나오는 **처음 설정 코드** 12글자를 적어 둡니다. 안 보이면 잠시 뒤 마지막 줄만 다시 실행합니다. [다른 안내](self-hosting.md)의 `docker` 명령도 이 서버에서는 앞에 `sudo`를 붙입니다.

## 4. Tailscale로 잇기

1. 윈도우 PC에 [Tailscale](https://tailscale.com/download)을 설치하고 로그인합니다.
2. [관리 화면의 DNS](https://login.tailscale.com/admin/dns)에서 **MagicDNS**를 켜고 **HTTPS Certificates**의 **Enable HTTPS**를 누릅니다. 서버 이름과 내 사설망 이름이 공개 인증서 기록에 남는다는 안내가 나옵니다. 내용이나 접속 권한이 공개되는 것은 아닙니다.
3. 서버 터미널에서 실행하고, 나온 주소를 PC 브라우저로 열어 **같은 계정**으로 로그인합니다.

   ```sh
   curl -fsSL https://tailscale.com/install.sh | sh
   sudo tailscale up --hostname=dovle
   ```

4. 이어서 실행합니다. 화면에 나온 `https://dovle.….ts.net`이 서버 주소입니다.

   ```sh
   sudo tailscale serve --bg localhost:8080
   ```

5. [관리 화면의 Machines](https://login.tailscale.com/admin/machines)에서 `dovle` 줄의 **···** 메뉴를 열어 **Disable Key Expiry**를 누릅니다. 하지 않으면 보통 180일 뒤 서버 연결이 끊깁니다.

## 5. 앱 연결하기

1. 앱 왼쪽 아래 **이 기기에만 저장**을 누르고 **서버 주소**에 위의 주소를 넣습니다.
2. **처음 설정 코드**를 넣고 **동기화 암호**를 새로 정해 연결합니다. 이 암호를 잊고 연결된 기기도 모두 잃으면 서버의 내용을 아무도 열 수 없으니 잘 보관하세요.
3. 동기화 창에 `모두 맞춰져 있습니다`가 나오면 끝입니다.

다음 기기부터는 그 기기에 Tailscale을 깔아 같은 계정으로 로그인하고, 서버 주소와 동기화 암호만 넣습니다.

연결되면 Lightsail의 **SSH 22** 규칙도 지울 수 있습니다. 서버에 다시 들어갈 때만 더하세요. 서버 밖 백업은 [백업](self-hosting.md#4-백업)을 따릅니다.

## 그만 쓰고 요금 멈추기

1. 기기마다 동기화 창에서 **연결 끊기**를 누릅니다. 내용은 기기에 그대로 남습니다.
2. Lightsail의 **Instances**에서 서버의 **⋮** 메뉴를 열어 **Delete**, **Yes, delete**를 누릅니다. 서버의 내용은 되돌릴 수 없습니다.
3. **Snapshots**와 **Networking**에 직접 만든 스냅샷이나 고정 IP가 남아 있으면 지웁니다. 남아 있으면 요금이 나옵니다.
4. Tailscale의 Machines에서 `dovle`을 지웁니다.
