# 작업 규칙

구조와 기능별 규칙은 README.md에 있다. 코드를 고치기 전에 해당 부분을 읽는다.

- 서버(`server/`), 동기화(`src/data/sync/`), 연결 화면(`src/app/sync/`)에서 사용자가 겪는 것이 바뀌면 같은 커밋에서 `docs/self-hosting.md`와 `docs/aws-lightsail.md`도 고친다. 설정, 명령, 화면 글자는 `guide.test.ts`가 어긋남을 잡지만 설명 글은 사람이 봐야 한다.
- 새 표를 만들면 `src/data/sync/tables.ts`의 `SYNCED`나 `LOCAL_ONLY`에 넣는다. 공유하는 표에는 `id`, `created_at`, `updated_at`, `deleted`를 두고, NOT NULL인 새 열에는 기본값을 준다.
- 사용자가 고친 행은 저장소의 `now()`로 `updated_at`을 올린다. 앱이 저절로 만드는 행은 모든 기기에서 같은 id와 `updated_at = 0`을 쓴다.
- 이전 앱이나 서버와 맞지 않게 바꾸면 `server/Api.cs`와 `src/data/sync/api.ts`의 약속 번호를 함께 올린다.
- 서버 주소, 토큰, 서명 키, 개인정보는 커밋하지 않는다.
