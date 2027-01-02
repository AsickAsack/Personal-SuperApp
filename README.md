<!-- 앱 이름은 아래 제목에만 적는다. 화면이 바뀌면 docs/images/shots.mjs로 다시 찍고 build.mjs로 그림을 만든다. -->
<div align="center">

<img src="branding/icon.svg" alt="" width="96">

# Dovle

**메모, 캘린더, 프로젝트, 가계부, 리뷰를 한곳에서 쓰는 데스크톱 앱**

[공간](#공간) · [메모](#메모) · [캘린더](#캘린더) · [프로젝트](#프로젝트) · [가계부](#가계부) · [리뷰](#리뷰) · [테마](#테마) · [동기화](#동기화) · [설치](#설치) · [개발](#개발)

<img src="docs/images/hero.webp" alt="메모, 프로젝트 타임라인, 가계부 화면" width="100%">

</div>

- **내 컴퓨터에 저장합니다.** 계정도 서버도 필요 없고, 인터넷이 끊겨도 그대로 씁니다.
- **원하면 내 서버로 동기화합니다.** 작은 서버를 직접 띄워 언제든 연결하면 여러 기기에서 같은 내용을 봅니다. 서버에는 암호문만 남습니다. [서버 띄우기](docs/self-hosting.md)
- **기능끼리 이어집니다.** 프로젝트 작업에 메모를 붙이고, 메모에서는 연결된 작업이 보입니다.
- **한 번에 찾습니다.** `Ctrl+K`(맥은 `⌘K`)로 메모, 일정, 작업, 가계부 내역, 리뷰를 함께 검색합니다.
- **한국 생활에 맞췄습니다.** 공휴일과 대체공휴일, 음력, 카드 결제일과 실적, 할부, 승인 문자를 압니다.
- **폰과 폴드에서도 편합니다.** 안드로이드에서는 접은 화면과 펼친 화면에 맞춰 배치가 바뀌고, 접었다 펴도 보던 곳과 쓰던 글이 이어집니다.

## 공간

<img src="docs/images/spaces.webp" alt="왼쪽 위 메뉴에서 개인과 회사 공간을 바꾸는 화면" width="100%">

메모, 캘린더, 프로젝트를 개인과 회사로 완전히 나눠 씁니다. 왼쪽 위 이름을 눌러 바꾸면 목록과 검색에도 그 공간의 내용만 나옵니다. 가계부와 리뷰는 어느 공간에서든 하나입니다.

## 메모

<img src="docs/images/notes.webp" alt="할 일, 표, 이미지가 들어간 여행 메모와 블록 메뉴" width="100%">

`/`를 누르면 제목, 할 일, 표, 콜아웃, 코드, 이미지, 접는 목록을 바로 넣을 수 있습니다. 페이지 안에 페이지를 만들고, 서로 링크하고, 끌어서 옮깁니다. 저장은 저절로 되며 이전 버전과 휴지통에서 되살릴 수 있습니다.

<img src="docs/images/groups.webp" alt="표지가 있는 메모 그룹" width="100%">

메모가 늘어나면 표지가 있는 그룹과 폴더로 묶습니다. 일기처럼 남에게 보이기 싫은 그룹에는 비밀번호를 겁니다.

> 그룹 비밀번호는 화면에서 내용을 가리는 잠금입니다. 저장 파일을 암호화하지는 않습니다.

## 캘린더

<img src="docs/images/calendar.webp" alt="한 달 일정" width="100%">

월, 주, 일, 목록으로 보고, 일정을 끌어서 옮깁니다. 반복 일정은 이 일정만, 이후 모두, 전체 가운데 골라 고칩니다. 앱이 켜져 있으면 일정 시간에 알림을 보냅니다.

## 프로젝트

<img src="docs/images/projects.webp" alt="작업 표와 작업 상세" width="100%">

상태, 우선순위, 기간에 더해 비용이나 업체처럼 필요한 열을 직접 만듭니다. 하위 작업은 몇 단계든 나눌 수 있고, 진행 기록과 관련 메모도 작업 안에 모입니다. 설명과 기록에는 화면 캡처나 사진을 붙여 넣고 크게 볼 수 있습니다.

<table>
<tr>
<td width="50%"><img src="docs/images/board.webp" alt="상태별 보드"></td>
<td width="50%"><img src="docs/images/timeline.webp" alt="날짜별 타임라인"></td>
</tr>
<tr>
<td><b>보드</b><br>카드를 끌어 상태를 바꿉니다.</td>
<td><b>타임라인</b><br>막대를 끌어 기간을 조정합니다.</td>
</tr>
</table>

## 가계부

<img src="docs/images/ledger.webp" alt="이번 달 지출, 예산, 다가오는 결제, 순자산" width="100%">

이번 달에 쓴 돈, 남은 예산, 곧 나갈 결제, 순자산을 한 화면에서 봅니다. 카드 승인 문자를 붙여넣으면 금액과 날짜, 가게를 읽어 옵니다. 월세나 구독처럼 반복되는 내역은 저절로 기록되고, 가스비처럼 금액이 바뀌는 것은 실제 금액을 물어봅니다. 전부터 갚던 할부는 남은 횟수와 금액만 적으면 됩니다.

안드로이드에서는 고른 카드사 앱의 결제 알림을 읽어 "확인할 내역"에 모으고, 분류만 확인해 저장합니다. 알림 원문은 폰 밖으로 나가지 않습니다.

다른 사람이 볼까 걱정되면 자산에 비밀번호를 겁니다. 앱을 껐다 켤 때마다 다시 잠깁니다.

<table>
<tr>
<td width="50%"><img src="docs/images/cards.webp" alt="카드 청구 금액과 실적"></td>
<td width="50%"><img src="docs/images/stats.webp" alt="월별 수입과 지출, 분류별 통계"></td>
</tr>
<tr>
<td><b>카드</b><br>결제일별 청구 금액, 할부, 실적, 한도를 계산합니다.</td>
<td><b>통계</b><br>열두 달 흐름과 어디에 많이 썼는지 보여 줍니다.</td>
</tr>
</table>

## 리뷰

맛집, 게임, 영화·드라마, 책을 별점과 사진, 글로 적습니다. 썸네일은 이미지를 올리거나 이미지나 페이지의 링크로 넣고, 그림을 끌어 자리에 맞춥니다.

- **게임**은 플랫폼과 장르, 어떻게 플레이했는지, 재밌었던 점, 아쉬웠던 점, 인사이트를 나눠 적고, 한 칸만 모아서 이어 읽습니다.
- **영화·드라마**는 본 곳과 감상을 적습니다.
- **책**은 지은이, 읽은 기간, 기억에 남는 문장, 독후감을 적습니다.

### 맛집

먹은 곳의 별점, 메뉴, 금액, 코멘트, 사진을 적습니다. 한 가게에 여러 번 적으면 기록이 쌓이고 평균 별점이 나옵니다. 매장과 배달을 나눠 보고, 종류와 지역, "또 갈 곳"으로 골라 봅니다.

위치는 지도에 핀을 찍어 넣습니다. 안드로이드에서는 지도 앱의 공유에서 Dovle을 고르면 가게 이름과 주소, 링크가 채워집니다. 계정이나 API 키는 필요 없습니다. 지도를 볼 때만 보는 곳의 지도를 [OpenFreeMap](https://openfreemap.org)에서 받고, 적은 내용은 보내지 않습니다.

## 테마

<img src="docs/images/dark.webp" alt="라이트와 다크 화면" width="100%">

**설정 > 테마**에서 라이트와 다크를 고르거나 시스템 설정을 따릅니다. 좋아하는 캐릭터 이미지를 넣고 색과 무늬를 고르면 앱 전체가 그 테마로 바뀝니다.

## 시작 화면

앱을 켜면 마지막에 보던 화면이 열립니다. 사이드바 아래의 **설정**에서 메모, 캘린더, 프로젝트, 가계부, 리뷰 가운데 하나로 바꿀 수 있고, 기기마다 다르게 고를 수 있습니다.

## 동기화

<img src="docs/images/sync.webp" alt="서버 주소를 넣어 연결하는 창" width="100%">

처음에는 이 기기에만 저장합니다. 여러 기기에서 같은 내용을 보고 싶어지면 그때 내 서버를 띄워 연결하세요. 그동안 쓴 내용도 모두 올라갑니다.

- Docker 명령 하나로 켜고, 데이터는 폴더 하나에 모입니다.
- 내용은 기기에서 암호화해 올립니다. 서버와 백업에는 암호문만 남습니다.
- 서버가 꺼져 있어도 평소처럼 쓰고, 다시 닿으면 저절로 맞춥니다.

**설정 > 동기화**에서 연결합니다. 순서는 [서버 띄우기 안내](docs/self-hosting.md)에 있습니다.

## 백업

**설정 > 백업**에서 모든 공간의 메모, 일정, 프로젝트와 가계부, 리뷰, 사진을 파일 하나에 담습니다. 서버 없이 쓰는 기기라면 가끔 만들어 다른 곳에 두세요.

- 파일에 비밀번호를 걸면 내용을 암호화합니다. 비밀번호를 잊으면 열 수 없습니다.
- **없어진 것만 채우기**는 지금 내용을 그대로 두고, 이 기기에 없거나 지운 것을 되살립니다. 새 기기로 옮길 때도 이것을 씁니다.
- **백업한 때로 되돌리기**는 그 뒤에 만들고 고친 것을 없던 일로 합니다. 먼저 지금 내용을 다른 파일에 저장합니다.
- 메모 그룹과 자산의 비밀번호는 지금 걸린 것을 그대로 둡니다.
- 서버 연결 정보와 폰의 "확인할 내역"은 담지 않습니다. 새 기기에서는 서버에 다시 연결합니다.

## 설치

[최신 릴리스](https://github.com/AsickAsack/Personal-SuperApp/releases/latest)에서 기기에 맞는 파일을 받습니다.

- **윈도우:** `setup.exe`를 실행합니다. 경고가 뜨면 "추가 정보 > 실행"을 누릅니다.
- **맥:** `.dmg`를 열어 앱을 응용 프로그램 폴더로 옮기고 한 번 실행합니다. 확인할 수 없는 앱이라고 막으면 창을 닫고 **시스템 설정 > 개인정보 보호 및 보안**을 맨 아래로 내려 **그래도 열기**를 누릅니다. 이 단추는 앱을 열어 본 뒤 한 시간쯤 보입니다([Apple 안내](https://support.apple.com/ko-kr/guide/mac-help/mh40616/mac)). 인텔과 애플 칩 모두 됩니다.
- **안드로이드:** `.apk`를 받아 엽니다. 브라우저에 앱 설치를 허용할지 물으면 허용합니다. 안드로이드 7 이상, 64비트 ARM 기기에서 됩니다.

경고가 뜨는 것은 유료 개발자 인증서로 서명하지 않았기 때문입니다.

| 운영체제 | 상태 |
| --- | --- |
| 윈도우 | 설치 파일로 실제 앱까지 자동 시험 |
| 맥 | 설치 파일로 실제 앱까지 자동 시험 |
| 안드로이드 | 에뮬레이터에서 실제 앱까지 자동 시험 |

새 버전이 나오면 사이드바 아래의 **설정**에 표시됩니다. 윈도우와 맥은 앱 안에서 바로 설치하고, 안드로이드는 누르면 새 APK를 받습니다.

## 개발

Tauri 2, React, TypeScript, SQLite로 만듭니다.

### 실행
```
pnpm install
pnpm dev            # 브라우저에서 화면만 (http://localhost:1420, IndexedDB에 저장)
pnpm tauri dev      # 데스크톱 앱
pnpm test           # 단위 시험
```
화면 시험(`pnpm dev`를 켠 채): `CHROME=<크롬 실행 파일> node e2e/hangul.mjs`(한글 조합 입력 흉내), `notes.mjs`(메모), `ledger.mjs`(가계부), `alerts.mjs`(카드 알림), `food.mjs`(맛집), `reviews.mjs`(게임, 영화·드라마, 책), `planner.mjs`(캘린더, 프로젝트), `spaces.mjs`(공간), `themes.mjs`(테마), `start.mjs`(시작 화면), `backup.mjs`(백업), `motion.mjs`(움직임), `mobile.mjs`(폰과 폴드). 단위 시험과 화면 시험은 main에 올릴 때마다 GitHub Actions가 모두 돌린다.

### 설치 파일
```
pnpm tauri build --bundles dmg                       # 맥
pnpm tauri android build --apk --target aarch64      # 안드로이드
```
세 가지 모두 GitHub의 Actions > build > Run workflow에서 만든다. 만든 파일로 설치해 실제 앱을 시험하고(`e2e/windows.mjs`, `macos.mjs`, `android.mjs`), 통과하면 초안 릴리스에 올린다.

### 새 버전 내기
앱은 공개된 최신 릴리스의 `latest.json`을 보고 새 버전을 찾고, `tauri.conf.json`에 든 공개 키로 서명을 확인한 뒤에만 설치한다.
1. `package.json`, `src-tauri/tauri.conf.json`, `src-tauri/Cargo.toml`, `src-tauri/Cargo.lock`의 버전을 올리고 `CHANGELOG.md`에 바뀐 점을 적는다. 적는 방법은 그 파일 맨 위에 있다.
2. Actions의 build를 platform `all`로 실행한다. 덮어 설치하기와 앱 안 업데이트까지 시험한다.
3. `ANDROID_HOME=<SDK 폴더> scripts/publish.sh <서명 키 폴더> <소유자/저장소>`로 서명하고 공개한다. 윈도우, 맥, 안드로이드 파일이 다 있어야 한다. 키는 GitHub에 올리지 않고 서명만 보낸다. APK도 서명 덩어리만 떼어 보내 그쪽에서 끼운다(`scripts/apk-signature.mjs`).

- 서명 키를 잃으면 이미 설치된 앱은 더 이상 업데이트를 받지 못한다. 저장소에는 넣지 않는다.
- 아이콘은 `branding/`의 SVG를 고친 뒤 `scripts/icons.sh`로 모두 다시 만든다.
- 앱 이름(`productName`)을 바꿀 때는 `src-tauri/windows/hooks.nsh`에 새 이름도 더한다. 릴리스했던 이름이 모두 있어야 예전 설치와 바로가기가 이어진다. `identifier`, `mainBinaryName`, `superapp.db`는 바꾸지 않는다. 데이터와 예전 설치를 이 값으로 찾는다.

직접 빌드한 APK에 서명하려면 서명 정보를 `src-tauri/gen/android/keystore.properties`(커밋하지 않음)에 둔다. 서명 키가 바뀌면 앱을 지우고 다시 깔아야 하고, 그때 폰의 데이터도 지워진다.

### 구조
- `migrations/<번호>_<이름>.sql`: SQLite 스키마. 번호는 겹치면 안 되고, 병합된 파일은 고치지 않는다. 앱은 `src-tauri/build.rs`가, 브라우저는 `browserDb`가 자동으로 모으므로 따로 등록하지 않는다.
- `src/data/`: 저장소 인터페이스. 앱은 `tauriDb`, 브라우저는 `browserDb`. 새 저장소는 `src/data/<기능>.ts`에 만들고 `index.ts`에 한 줄 더한다.
- 공간(개인, 회사1, 회사2): 메모, 캘린더, 프로젝트는 공간마다 완전히 나뉘고 가계부와 리뷰는 하나다. 규칙은 아래 "공간 구조".
- `src/app/`: 공통 화면 틀. 기능 화면은 `features.tsx`에 등록한다.
- `src/app/settings/`: 앱 설정 창. 항목은 `sections.tsx`의 목록에 하나 더하면 된다. 내용(`panel`)은 기능 폴더에 두고 제목은 `<PanelHeader>`로 단다. 사용자가 알아야 할 일은 `notice`로 사이드바의 "설정"에 표시한다. 시작 화면은 `router.ts`가 이 기기의 localStorage에서 읽는다.
- `src/features/<기능>/`: 기능별 화면. BlockNote는 `src/features/notes/`에서만 쓴다.
- `src/components/ui/`: 공통 컴포넌트(shadcn/ui 방식).
- `src/features/ledger/`: 가계부. 계산은 `calc.ts`, 반복 내역과 카드 대금 자동 기록은 `autopost.ts`, 문자 읽기는 `sms.ts`. 앱에 적기 전부터 갚던 할부(`installmentsPaid`)는 남은 돈만 담고 통계에서 빼며, 금액이 바뀌는 고정 내역은 `needsConfirm`으로 확인 전인지 가린다. 자산 금액을 보이는 새 화면은 `useLedger().locked`를 지켜야 한다.
- 카드 알림: 안드로이드의 `CardAlerts.kt`가 고른 앱의 결제 알림을 폰의 임시 파일에 적고(앱이 꺼져 있어도 돈다), 앱이 켜지면 `useCardAlerts`가 `ledger_inbox`로 옮긴다. 금액과 가게는 볼 때마다 원문에서 읽고(`alerts.ts`), 한 결제의 알림 묶기와 취소 짝짓기도 거기서 한다. 원문이 든 `ledger_inbox`는 동기화하지 않는다. 안드로이드 15부터는 인증번호가 든 것 같은 알림의 내용을 시스템이 바꿔서 주는데 결제 알림도 걸릴 수 있어, 그때는 화면에 알린다(`HiddenAlert`). 시험 자료에는 실제 알림의 모양만 쓰고 이름, 카드번호, 금액은 지어낸다.
- `src/features/reviews/`: 리뷰. 종류는 `sections.ts`에 있다. 게임, 영화·드라마, 책은 `works/`가 함께 그리고 `reviews` 표에 담으며, 종류마다 보이는 칸과 이름은 `works/kinds.ts`가 정한다. 비슷한 종류를 더할 때는 이 둘과 `WorkKind`만 고치면 된다. 이미 공개한 버전은 모르는 종류를 보여 주지 않지만 지우지도 않는다.
- 리뷰의 썸네일(`reviews.cover`)은 원래 그림을 그대로 저장하고 보이는 위치와 크기만 함께 적는다. 링크는 `src/data/webImage.ts`가 받아 파일로 저장한다. 그릴 때는 `<FramedImage>`를 쓴다.
- `src/features/reviews/food/`: 맛집. 가게(`food_places`)에 먹은 기록(`food_visits`)이, 기록에 사진(`food_photos`)이 달린다. 평균 별점과 지역은 저장하지 않고 `model.ts`가 계산한다. 네이버, 구글, 카카오의 검색 결과는 저장하면 안 되므로 검색 API를 쓰지 않고, 사용자가 공유한 글과 직접 찍은 핀만 담는다.
- 지도는 `<FoodMap>`(MapLibre, OpenFreeMap). 지도 서버를 바꾸면 `tauri.conf.json`의 `connect-src`도 고친다. 공유받기는 안드로이드의 `SharedText.kt`가 받아 `src/features/reviews/food/shared.ts`가 폼을 연다.
- `docs/images/`: 이 문서의 그림. `shots.mjs`가 예시 데이터를 채워 화면을 찍고, `build.mjs`가 그림으로 만든다. 공개 저장소이니 예시 데이터로만 찍는다.
- `docs/hangul-test.md`: 폰에서 하는 한글 입력 시험.

- `src/lib/`: 화면과 저장소가 함께 쓰는 계산(날짜, 반복 규칙, 공휴일, 한글 검색). `src/data/`와 `src/lib/`는 `src/features/`를 가져다 쓰지 않는다.

#### 테마 구조
- `src/app/theme/`: 밝기(시스템, 라이트, 다크)와 캐릭터 테마를 따로 고른다. 목록과 선택은 이 기기의 localStorage에, 이미지는 첨부 파일 저장소에 남는다.
- 캐릭터 테마는 사용자가 앱에서 이미지, 이름, 색, 무늬를 골라 만든다. 색은 `theme.css`가 기준 색상(hue) 하나로 계산하고, 무늬는 `themes.ts`의 `MOTIFS`에 더한다.
- 화면에 캐릭터를 그릴 때는 `<Character className>`을 쓴다. 기본 테마에서는 아무것도 그리지 않는다.

#### 움직임
시간과 곡선, 이름은 `src/components/motion/motion.css`에 모여 있다. 화면에서 새로 정하지 말고 아래를 쓴다. 운영체제의 "움직임 줄이기"를 켜면 모두 꺼진다.
- 맨 윗줄(`PageHeader`)과 사이드바에는 나타나는 움직임을 넣지 않는다. 화면을 오갈 때 단추가 깜빡인다. 저장소에서 읽은 목록은 `useRemembered`에 두면 돌아왔을 때 비어 보이지 않는다.
- 바뀌는 본문: 처음 나타날 때 `animate-page`, 달이나 탭처럼 앞뒤가 있으면 `<Slide value>`로 감싼다.
- `{open && <창 />}`처럼 바로 없어지는 것은 `<Exit>`로 감싼다. `Dialog`와 `Popover`는 알아서 닫히고, 직접 만든 패널은 `useLeaving()`을 보고 나가는 움직임과 `inert`를 단다.
- 접었다 펴는 칸은 `<Collapse open>`, 가상 목록의 줄은 `useGlide(목록 ref, rows)`, 카드 묶음은 `stagger`, 막대는 `animate-grow`.
- 가상 목록의 줄에 나타나는 움직임을 늘 켜 두지 않는다. 스크롤할 때마다 움직인다.

#### 화면 크기
새 화면은 PC, 접은 폴드(폭 369 안팎), 펼친 폴드(707×775 안팎)에서 모두 확인한다. 크기와 시험은 `e2e/mobile.mjs`에 있다.
- 공통 틀은 `useLayout()`의 세 가지다. `phone`(폭 600 미만)은 서랍과 아래 탭, `rail`(600 이상의 터치 기기나 768 미만)은 사이드바나 좁은 막대, `desktop`은 사이드바. CSS로는 `md:`와 `rail:`을 쓴다.
- 본문은 창이 아니라 놓인 칸을 잰다. CSS는 `@lg/main:` 같은 컨테이너 쿼리, 계산이 필요하면 `useNarrow(ref, 폭)`을 쓴다. 사이드바나 상세 패널을 열어도 맞는다.
- 키보드가 올라온 동안은 `useKeyboard()`가 참이다. 사이드바와 아래쪽 줄은 이때 꼭 필요한 것만 남긴다.
- 폰에서 기능 안의 보기는 화면 아래에 둔다(`<ViewBar>`). 위쪽은 한 손으로 닿기 어렵다.
- 손가락용 크기는 `touch:`, 코드에서는 `TOUCH`로 준다. 가리켜야 나타나는 단추에는 `touch:opacity-100`을 함께 단다.
- 머리글에 단추가 많으면 `<PageHeader twoRows>`와 `secondRow`로 좁을 때 두 줄로 나눈다.
- 끌기는 `startDrag`를 쓴다. 손가락은 길게 눌러야 끌리고, 그 전에는 스크롤이다. 옆으로 밀어 넘기는 화면은 `<Slide swipe>`.
- 직접 만든 패널과 서랍은 닫는 단추에 `data-back`을 단다. 안드로이드의 뒤로 가기가 이것을 누른다. `Dialog`, `Popover`, 메뉴는 알아서 닫힌다.
- 입력하는 창은 바깥을 눌러도 쓰던 것을 잃지 않게 `onInteractOutside`를 막고, 저장은 `useOnce`로 감싼다. 닫은 뒤 이어 쓰게 하려면 `useResume`을 쓴다(`src/lib/useUnsaved.ts`). 지우는 단추는 확인을 받거나 "되돌리기" 알림을 띄운다.
- 폭에 따라 입력하는 컴포넌트를 바꿔 끼우지 않는다. 접었다 펼 때 쓰던 것이 사라진다. 스크롤 위치는 `useKeepPlace`가 모든 화면에서 맞춘다.

#### 공간 구조
- `storage.openSpace(id)`가 한 공간만 보는 저장소를 만들고, 화면은 `useRepos()`로 그것만 받는다. 공간 저장소의 새 조회에는 공간 조건을 넣고 `spaces.test.ts`에 시험을 더한다.
- `space_id`는 가장 위의 행(`calendars`, `projects`, 최상위 `notes`)에만 적는다. 일정, 작업, 하위 페이지는 위를 따라간다. 메모의 공간은 `note_spaces` 보기로 찾는다.
- 지금 공간은 주소(`#/@<공간>/notes/...`)에 있다. `navigate`, `hrefFor`는 지금 공간 안에서 움직이고, 공간은 `switchSpace(id)`로 바꾼다. 공간 목록과 지금 공간은 `useApp()`의 `spaces`, `space`.
- 일정 알림은 모든 공간의 것을 띄운다. 가계부 검색 결과는 기본 공간이나 가계부를 보고 있을 때만 나온다(`features.tsx`의 `shared`).
- 통째로 옮기기는 `<MoveToSpace>`와 저장소의 `moveToSpace`, `moveCalendar`를 쓴다.
- 기본 공간(`DEFAULT_SPACE`)은 모든 기기에서 id가 같고 지울 수 없다. 공간을 지우면 그 행에만 표시하므로 되살리면 내용이 모두 돌아온다.
- 앱이나 마이그레이션이 저절로 만드는 행은 id를 고정하고(`uuidFrom`) 수정시각을 0으로 둔다. 새 기기의 기본값이 이미 고쳐 둔 것을 덮지 않게 하기 위해서다.

#### 기능 화면 만들기
- 맨 위에 `<PageHeader title actions>`, 기능 안의 메뉴는 `<SidebarPanel>` 안에 `<SidebarItem>`으로 둔다.
- `useRepos()`로 저장소, `useRoute().params`와 `navigate("projects", id)`로 화면 이동. 메모는 `openNote(id)`로 연다.
- 다른 화면에 메모를 넣을 때는 `<NotePane noteId>`(편집기 전체), 메모를 고를 때는 `<NotePicker open onOpenChange title onPick onCreate exclude>`를 쓴다.
- 메모의 그룹과 폴더도 `notes`의 한 행이다(`kind`). 무엇을 어디에 담는지는 `canContain`, 기본 표지는 `src/features/notes/covers.ts`에서 정한다.
- 잠긴 그룹 안의 메모는 `src/data/notes.ts`가 모든 조회에서 뺀다. 메모를 읽는 새 조회를 만들 때도 여기를 거치고, 다른 표에서 `notes`를 바로 읽어 제목을 보여 주지 않는다. 잠금은 화면에서 가리는 것이며 저장 내용을 암호화하지 않는다.
- 첨부 파일은 `files.add`가 돌려준 주소만 저장하고 `useFileUrl(주소)`로 그린다. 이미지는 넣을 때 `shrinkImage`가 줄인다(`original`이면 그대로).
- 어디에서도 쓰지 않는 파일은 30일 뒤 `fileCleanup.ts`가 지운다. 동기화하는 모든 표의 모든 열에서 주소를 찾으므로 새 표도 저절로 지켜진다. 주소를 줄여 적거나 나눠 적지 않는다. DB가 아닌 곳에 주소를 두면 `keep`으로 넣고, 그만 쓸 때 `release`를 부른다. 상위만 지우는 표를 만들면 `GONE`에 적는다.
- 사진을 고르고 붙여 넣고 보여 주는 것은 `src/components/images.tsx`, 크게 보기는 `<ImageViewer>`, 폼의 칸과 금액은 `src/components/form.tsx`. 작업의 사진은 사진마다 `project_images`의 한 행이다.
- 전체 검색(⌘/Ctrl+K)에 넣으려면 `features.tsx`의 `search`에 `SearchProvider`를 단다.
- 색은 `src/index.css`의 토큰만 쓴다. 그래야 캐릭터 테마가 저절로 적용된다. 분류 색은 `src/lib/tagColors.ts`, 증감은 `text-positive`와 `text-negative`.
- 날짜는 `src/lib/dates.ts`의 'YYYY-MM-DD' 문자열로 다룬다. 달력과 색 고르기는 `src/components/`의 `MonthGrid`, `DatePicker`(하루 전후 단추가 필요하면 `DateStepper`), `ColorPicker`를 쓴다.
- 미뤄 둔 저장이 있으면 `src/app/closing.ts`의 `beforeClose`에 등록한다. 창을 닫기 전에 끝낸다.
- 단축키는 `useShortcut("KeyK", ...)`. 글자가 아니라 자판 위치로 비교해 한글 상태에서도 된다.

`tauri-plugin-sql`은 연결 풀을 쓰므로 JS에서 BEGIN과 COMMIT을 나눠 호출하면 안 된다. 여러 문장을 묶을 때는 `SqlDb.batch`를 쓴다.

### 동기화 구조
- `server/`: ASP.NET Core와 SQLite로 된 서버. 기기가 올린 암호문에 순번을 매겨 보관하고 나눠 줄 뿐, 내용은 모른다. 그래서 표나 열이 늘어도 서버는 고치지 않는다.
- `src/data/sync/`: 연결하면 표마다 트리거를 만들어 고친 행을 `sync_outbox`에 적고, `engine.ts`가 먼저 받아서 합친 뒤 올린다. 서버의 끝과 같을 때만 올릴 수 있어 충돌은 언제나 기기에서 푼다. 합치는 규칙은 `merge.ts`, 암호화는 `crypto.ts`.
- 저장소와 화면은 동기화를 몰라도 된다. 새 표는 `tables.ts`에 넣고, 다른 기기의 변경은 저장소의 `subscribe`나 `sync.onRemoteChange`로 안다.
- `pnpm test:sync`는 진짜 서버를 띄워 여러 기기를 흉내 낸다(.NET 10 SDK 필요). 화면은 `e2e/sync.mjs`.
- 새 서버 버전: `SyncServer.csproj`의 버전을 올려 main에 푸시하고 Actions의 `server-release`를 손으로 실행한다. 시험을 통과하면 이미지를 올리고 `server-v버전` 태그를 만들며, 자동 업데이트를 켠 서버들이 그 태그를 보고 바꾼다. main에 푸시하는 것만으로는 나가지 않는다.
- `server/update.sh`가 서버 쪽에서 바꾸고 되돌린다. 고치면 `sudo e2e/server-update.sh`로 시험한다(Docker 필요). 서버의 DB 모양은 `Store.cs`의 `Migrations` 끝에 더하기만 한다.
- 사용자가 겪는 것이 바뀌면 [배포 가이드](docs/self-hosting.md)를 함께 고친다. 설정, 명령, 화면 글자가 어긋나면 `guide.test.ts`가 실패한다.

### 백업 구조
- `src/data/backup/`: 동기화하는 표(`SYNCED`)와 첨부 파일을 파일 하나에 담는다. 새 표와 열은 저절로 들어간다. 파일의 모양과 암호화는 `format.ts`, 되살릴 때의 규칙은 `plan.ts`, 파일 고르기와 읽고 쓰기는 `device.ts`와 `src-tauri/src/backup.rs`.
- 새 표에 되살릴 때 지키거나 지우면 안 되는 것(잠금, 저절로 적은 내역, 어디까지 했는지)이 있으면 `plan.ts`의 `RULES`에 적는다.
- 이 기기에 없던 행은 백업의 `updated_at`을 그대로 쓴다. 오래된 백업을 되살린 뒤 서버에 연결해도 서버의 새 내용을 덮지 않게 하기 위해서다. 지금 내용을 일부러 바꾸는 행만 `now()`를 쓴다.
- 사진까지 모두 읽고 확인한 뒤에 기록을 한 트랜잭션으로 바꾼다. 도중에 실패하면 아무것도 바뀌지 않는다.

## 라이선스

[MIT](LICENSE)
