# SuperApp

혼자 쓰는 메모, 일정, 가계부 앱. Tauri 2, React, TypeScript, SQLite.

## 실행
```
pnpm install
pnpm dev            # 브라우저에서 화면만 (http://localhost:1420, IndexedDB에 저장)
pnpm tauri dev      # 데스크톱 앱
pnpm test           # 단위 시험
```
한글 조합 입력 흉내 시험: `pnpm dev`를 켠 채 `CHROME=<크롬 실행 파일> node e2e/hangul.mjs`

## 설치 파일
```
pnpm tauri build --bundles dmg                       # 맥
pnpm tauri android build --apk --target aarch64      # 안드로이드
```
윈도우는 GitHub의 Actions > build > Run workflow에서 만든다.

안드로이드 서명 정보는 `src-tauri/gen/android/keystore.properties`(커밋하지 않음)에 둔다. 서명 키가 바뀌면 앱을 지우고 다시 깔아야 하고, 그때 폰의 데이터도 지워진다.

## 구조
- `migrations/`: SQLite 스키마. 앱(Rust)과 브라우저가 같은 파일을 쓴다.
- `src/data/`: 저장소 인터페이스. 앱은 `tauriDb`, 브라우저는 `browserDb`.
- `src/features/notes/`: 메모 화면. BlockNote는 `NoteEditor.tsx`에서만 쓴다.
- `docs/hangul-test.md`: 폰에서 하는 한글 입력 시험.

`tauri-plugin-sql`은 연결 풀을 쓰므로 JS에서 BEGIN과 COMMIT을 나눠 호출하면 안 된다. 여러 문장을 묶어야 하는 동기화는 Rust 명령으로 만든다.
