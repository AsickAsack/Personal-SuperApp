-- 앱에 적기 전부터 갚던 할부. 이미 낸 횟수를 적고, 보통 내역이면 NULL이다.
-- 금액(amount)에는 남은 돈, 횟수(installments)에는 남은 횟수, date에는 첫 청구서의 이용기간 안 날짜를 적고 통계에서 뺀다(excluded).
-- 그래서 이 열을 모르는 이전 버전 앱도 청구서, 빚, 지출을 같은 값으로 계산한다.
ALTER TABLE ledger_transactions ADD COLUMN installments_paid INTEGER;

-- 가스비처럼 금액이 매번 다른 고정 내역. 이 날짜부터 기록한 내역은 예상 금액이고, 실제 금액을 확인하면 confirmed를 1로 한다.
-- "확인 전"이 아니라 "확인함"을 적는다. 이 열을 모르는 이전 버전 앱이 먼저 기록한 내역도 확인 전으로 보이게 하기 위해서다.
ALTER TABLE ledger_recurring ADD COLUMN varies_from TEXT;
ALTER TABLE ledger_transactions ADD COLUMN confirmed INTEGER NOT NULL DEFAULT 0;

-- 자산 비밀번호의 해시. 한 행만 쓰고 모든 기기가 같이 쓴다. stored가 ''이면 잠그지 않음. 금액을 암호화하지는 않는다.
CREATE TABLE ledger_lock (
  id         TEXT PRIMARY KEY NOT NULL,
  stored     TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  deleted    INTEGER NOT NULL DEFAULT 0
);
