# SuperApp

혼자 쓰는 메모, 일정, 가계부 앱. Tauri 2, React, TypeScript, SQLite.

## 실행
```
pnpm install
pnpm dev            # 브라우저에서 화면만 (http://localhost:1420, IndexedDB에 저장)
pnpm tauri dev      # 데스크톱 앱
pnpm test           # 단위 시험
```
화면 시험(`pnpm dev`를 켠 채): `CHROME=<크롬 실행 파일> node e2e/hangul.mjs`(한글 조합 입력 흉내), `notes.mjs`(메모), `ledger.mjs`(가계부), `planner.mjs`(캘린더, 프로젝트), `themes.mjs`(테마). 단위 시험과 화면 시험은 main에 올릴 때마다 GitHub Actions가 모두 돌린다.

## 설치 파일
```
pnpm tauri build --bundles dmg                       # 맥
pnpm tauri android build --apk --target aarch64      # 안드로이드
```
윈도우는 GitHub의 Actions > build > Run workflow에서 만든다. 만든 설치 파일로 설치해 `e2e/windows.mjs`로 실제 앱까지 시험하고, 통과하면 초안 릴리스에 올린다.

### 새 버전 내기
앱은 공개된 최신 릴리스의 `latest.json`을 보고 새 버전을 찾고, `tauri.conf.json`에 든 공개 키로 서명을 확인한 뒤에만 설치한다.
1. `package.json`, `src-tauri/tauri.conf.json`, `src-tauri/Cargo.toml`, `src-tauri/Cargo.lock`의 버전을 올리고 `CHANGELOG.md`에 바뀐 점을 적는다.
2. Actions의 build를 실행한다. 지난 릴리스 위에 덮어 설치하기와 앱 안 업데이트까지 시험한다.
3. `scripts/publish.sh <서명 키 폴더> <소유자/저장소>`로 서명하고 공개한다.

- 서명 키를 잃으면 이미 설치된 앱은 더 이상 업데이트를 받지 못한다. 저장소에는 넣지 않는다.
- 앱 이름(`productName`)을 바꿀 때는 `src-tauri/windows/hooks.nsh`에 예전 이름을 더한다. `identifier`, `mainBinaryName`, `superapp.db`는 바꾸지 않는다. 데이터와 예전 설치를 이 값으로 찾는다.

안드로이드 서명 정보는 `src-tauri/gen/android/keystore.properties`(커밋하지 않음)에 둔다. 서명 키가 바뀌면 앱을 지우고 다시 깔아야 하고, 그때 폰의 데이터도 지워진다.

## 구조
- `migrations/<번호>_<이름>.sql`: SQLite 스키마. 번호는 겹치면 안 되고, 병합된 파일은 고치지 않는다. 앱은 `src-tauri/build.rs`가, 브라우저는 `browserDb`가 자동으로 모으므로 따로 등록하지 않는다.
- `src/data/`: 저장소 인터페이스. 앱은 `tauriDb`, 브라우저는 `browserDb`. 새 저장소는 `src/data/<기능>.ts`에 만들고 `index.ts`에 한 줄 더한다.
- 공간(개인, 회사1, 회사2): 메모, 캘린더, 프로젝트는 공간마다 완전히 나뉘고 가계부는 하나다. 규칙은 아래 "공간".
- `src/app/`: 공통 화면 틀. 기능 화면은 `features.tsx`에 등록한다.
- `src/features/<기능>/`: 기능별 화면. BlockNote는 `src/features/notes/`에서만 쓴다.
- `src/components/ui/`: 공통 컴포넌트(shadcn/ui 방식).
- `src/features/ledger/`: 가계부. 계산은 `calc.ts`, 반복 내역과 카드 대금 자동 기록은 `autopost.ts`, 문자 읽기는 `sms.ts`.
- `docs/hangul-test.md`: 폰에서 하는 한글 입력 시험.

- `src/lib/`: 화면과 저장소가 함께 쓰는 계산(날짜, 반복 규칙, 공휴일, 한글 검색). `src/data/`와 `src/lib/`는 `src/features/`를 가져다 쓰지 않는다.

### 테마
- `src/app/theme/`: 밝기(시스템, 라이트, 다크)와 캐릭터 테마를 따로 고른다. 목록과 선택은 이 기기의 localStorage에, 이미지는 첨부 파일 저장소에 남는다.
- 캐릭터 테마는 사용자가 앱에서 이미지, 이름, 색, 무늬를 골라 만든다. 색은 `theme.css`가 기준 색상(hue) 하나로 계산하고, 무늬는 `themes.ts`의 `MOTIFS`에 더한다.
- 화면에 캐릭터를 그릴 때는 `<Character className>`을 쓴다. 기본 테마에서는 아무것도 그리지 않는다.

### 공간
- `storage.openSpace(id)`가 한 공간만 보는 저장소를 만들고, 화면은 `useRepos()`로 그것만 받는다. 공간 저장소의 새 조회에는 공간 조건을 넣고 `spaces.test.ts`에 시험을 더한다.
- `space_id`는 가장 위의 행(`calendars`, `projects`, 최상위 `notes`)에만 적는다. 일정, 작업, 하위 페이지는 위를 따라간다. 메모의 공간은 `note_spaces` 보기로 찾는다.
- 기본 공간(`DEFAULT_SPACE`)은 모든 기기에서 id가 같고 지울 수 없다. 공간을 지우면 그 행에만 표시하므로 되살리면 내용이 모두 돌아온다.
- 앱이나 마이그레이션이 저절로 만드는 행은 id를 고정하고(`uuidFrom`) 수정시각을 0으로 둔다. 새 기기의 기본값이 이미 고쳐 둔 것을 덮지 않게 하기 위해서다.

### 기능 화면 만들기
- 맨 위에 `<PageHeader title actions>`, 기능 안의 메뉴는 `<SidebarPanel>` 안에 `<SidebarItem>`으로 둔다.
- `useRepos()`로 저장소, `useRoute().params`와 `navigate("projects", id)`로 화면 이동. 메모는 `openNote(id)`로 연다.
- 다른 화면에 메모를 넣을 때는 `<NotePane noteId>`(편집기 전체), 메모를 고를 때는 `<NotePicker open onOpenChange title onPick onCreate exclude>`를 쓴다.
- 메모의 그룹과 폴더도 `notes`의 한 행이다(`kind`). 무엇을 어디에 담는지는 `canContain`, 기본 표지는 `src/features/notes/covers.ts`에서 정한다.
- 잠긴 그룹 안의 메모는 `src/data/notes.ts`가 모든 조회에서 뺀다. 메모를 읽는 새 조회를 만들 때도 여기를 거치고, 다른 표에서 `notes`를 바로 읽어 제목을 보여 주지 않는다. 잠금은 화면에서 가리는 것이며 저장 내용을 암호화하지 않는다.
- 전체 검색(⌘/Ctrl+K)에 넣으려면 `features.tsx`의 `search`에 `SearchProvider`를 단다.
- 색은 `src/index.css`의 토큰만 쓴다. 그래야 캐릭터 테마가 저절로 적용된다. 분류 색은 `src/lib/tagColors.ts`, 증감은 `text-positive`와 `text-negative`.
- 날짜는 `src/lib/dates.ts`의 'YYYY-MM-DD' 문자열로 다룬다. 달력과 색 고르기는 `src/components/`의 `MonthGrid`, `DatePicker`, `ColorPicker`를 쓴다.
- 미뤄 둔 저장이 있으면 `src/app/closing.ts`의 `beforeClose`에 등록한다. 창을 닫기 전에 끝낸다.
- 단축키는 `useShortcut("KeyK", ...)`. 글자가 아니라 자판 위치로 비교해 한글 상태에서도 된다.

`tauri-plugin-sql`은 연결 풀을 쓰므로 JS에서 BEGIN과 COMMIT을 나눠 호출하면 안 된다. 여러 문장을 묶어야 하는 동기화는 Rust 명령으로 만든다.
