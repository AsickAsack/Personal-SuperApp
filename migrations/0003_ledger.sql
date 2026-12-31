-- 가계부. 금액은 원 단위 정수, 날짜는 기기 시간대와 무관한 'YYYY-MM-DD', 수정 시각은 UTC epoch 밀리초.
-- 동기화 때 행이 도착하는 순서를 보장할 수 없으므로 외래 키는 걸지 않는다.

CREATE TABLE ledger_accounts (
  id               TEXT    PRIMARY KEY NOT NULL,
  name             TEXT    NOT NULL,
  kind             TEXT    NOT NULL, -- cash, bank, savings, invest, property, loan, credit, debit
  opening_balance  INTEGER NOT NULL DEFAULT 0, -- 빚은 음수
  opened_on        TEXT    NOT NULL,
  memo             TEXT    NOT NULL DEFAULT '',
  sort             INTEGER NOT NULL DEFAULT 0,
  archived         INTEGER NOT NULL DEFAULT 0,
  in_total         INTEGER NOT NULL DEFAULT 1,
  pay_account_id   TEXT,    -- 신용카드 결제 계좌, 체크카드 연결 계좌
  closing_day      INTEGER, -- 이용기간 마감일. 31은 말일
  pay_day          INTEGER,
  auto_pay         INTEGER NOT NULL DEFAULT 0,
  credit_limit     INTEGER,
  monthly_target   INTEGER, -- 전월 실적 기준 금액
  created_at       INTEGER NOT NULL,
  updated_at       INTEGER NOT NULL,
  deleted          INTEGER NOT NULL DEFAULT 0 CHECK (deleted IN (0, 1))
);

CREATE TABLE ledger_categories (
  id         TEXT    PRIMARY KEY NOT NULL,
  kind       TEXT    NOT NULL, -- expense, income
  parent_id  TEXT,
  name       TEXT    NOT NULL,
  icon       TEXT    NOT NULL DEFAULT '',
  sort       INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  deleted    INTEGER NOT NULL DEFAULT 0 CHECK (deleted IN (0, 1))
);

CREATE TABLE ledger_transactions (
  id            TEXT    PRIMARY KEY NOT NULL,
  type          TEXT    NOT NULL, -- expense, income, transfer, adjust
  date          TEXT    NOT NULL,
  amount        INTEGER NOT NULL, -- 환불은 음수 지출, adjust는 증감액
  account_id    TEXT,
  to_account_id TEXT,
  category_id   TEXT,
  payee         TEXT    NOT NULL DEFAULT '',
  memo          TEXT    NOT NULL DEFAULT '',
  tags          TEXT    NOT NULL DEFAULT '[]',
  installments  INTEGER NOT NULL DEFAULT 1,
  excluded      INTEGER NOT NULL DEFAULT 0, -- 통계와 예산에서 제외
  recurring_id  TEXT,
  statement     TEXT,    -- 카드 대금 납부일 때 그 청구서의 마감 월 'YYYY-MM'
  created_at    INTEGER NOT NULL,
  updated_at    INTEGER NOT NULL,
  deleted       INTEGER NOT NULL DEFAULT 0 CHECK (deleted IN (0, 1))
);
CREATE INDEX idx_ledger_transactions_date ON ledger_transactions (deleted, date DESC);

CREATE TABLE ledger_recurring (
  id             TEXT    PRIMARY KEY NOT NULL,
  type           TEXT    NOT NULL, -- expense, income, transfer
  amount         INTEGER NOT NULL,
  account_id     TEXT,
  to_account_id  TEXT,
  category_id    TEXT,
  payee          TEXT    NOT NULL DEFAULT '',
  memo           TEXT    NOT NULL DEFAULT '',
  freq           TEXT    NOT NULL, -- week, month, year
  every          INTEGER NOT NULL DEFAULT 1,
  start_date     TEXT    NOT NULL,
  end_date       TEXT,
  posted_through TEXT,    -- 이 날짜까지는 내역으로 만들었다
  active         INTEGER NOT NULL DEFAULT 1,
  created_at     INTEGER NOT NULL,
  updated_at     INTEGER NOT NULL,
  deleted        INTEGER NOT NULL DEFAULT 0 CHECK (deleted IN (0, 1))
);

-- 예산은 start_month부터 다음 변경 전까지 적용된다. category_id가 NULL이면 전체 예산, amount 0은 해제.
CREATE TABLE ledger_budgets (
  id          TEXT    PRIMARY KEY NOT NULL,
  category_id TEXT,
  start_month TEXT    NOT NULL,
  amount      INTEGER NOT NULL,
  created_at  INTEGER NOT NULL,
  updated_at  INTEGER NOT NULL,
  deleted     INTEGER NOT NULL DEFAULT 0 CHECK (deleted IN (0, 1))
);

-- 모든 기기에서 같은 분류가 되도록 id를 고정하고, 사용자가 고친 쪽이 항상 이기도록 수정 시각을 0으로 둔다.
INSERT INTO ledger_categories (id, kind, parent_id, name, icon, sort, created_at, updated_at) VALUES
  ('1ed6e000-0000-4000-8000-000000000001', 'expense', NULL, '식비', 'utensils', 0, 0, 0),
  ('1ed6e000-0000-4000-8000-000000000002', 'expense', '1ed6e000-0000-4000-8000-000000000001', '외식', 'utensils', 0, 0, 0),
  ('1ed6e000-0000-4000-8000-000000000003', 'expense', '1ed6e000-0000-4000-8000-000000000001', '배달', 'utensils', 1, 0, 0),
  ('1ed6e000-0000-4000-8000-000000000004', 'expense', '1ed6e000-0000-4000-8000-000000000001', '장보기', 'utensils', 2, 0, 0),
  ('1ed6e000-0000-4000-8000-000000000005', 'expense', NULL, '카페·간식', 'coffee', 1, 0, 0),
  ('1ed6e000-0000-4000-8000-000000000006', 'expense', NULL, '교통', 'bus', 2, 0, 0),
  ('1ed6e000-0000-4000-8000-000000000007', 'expense', '1ed6e000-0000-4000-8000-000000000006', '대중교통', 'bus', 0, 0, 0),
  ('1ed6e000-0000-4000-8000-000000000008', 'expense', '1ed6e000-0000-4000-8000-000000000006', '택시', 'bus', 1, 0, 0),
  ('1ed6e000-0000-4000-8000-000000000009', 'expense', '1ed6e000-0000-4000-8000-000000000006', '주유·주차', 'bus', 2, 0, 0),
  ('1ed6e000-0000-4000-8000-00000000000a', 'expense', NULL, '주거·관리비', 'house', 3, 0, 0),
  ('1ed6e000-0000-4000-8000-00000000000b', 'expense', NULL, '통신', 'smartphone', 4, 0, 0),
  ('1ed6e000-0000-4000-8000-00000000000c', 'expense', NULL, '구독', 'repeat', 5, 0, 0),
  ('1ed6e000-0000-4000-8000-00000000000d', 'expense', NULL, '쇼핑', 'shopping-bag', 6, 0, 0),
  ('1ed6e000-0000-4000-8000-00000000000e', 'expense', NULL, '생활용품', 'package', 7, 0, 0),
  ('1ed6e000-0000-4000-8000-00000000000f', 'expense', NULL, '건강·의료', 'heart-pulse', 8, 0, 0),
  ('1ed6e000-0000-4000-8000-000000000010', 'expense', NULL, '문화·여가', 'ticket', 9, 0, 0),
  ('1ed6e000-0000-4000-8000-000000000011', 'expense', NULL, '여행', 'plane', 10, 0, 0),
  ('1ed6e000-0000-4000-8000-000000000012', 'expense', NULL, '교육', 'graduation-cap', 11, 0, 0),
  ('1ed6e000-0000-4000-8000-000000000013', 'expense', NULL, '경조사·선물', 'gift', 12, 0, 0),
  ('1ed6e000-0000-4000-8000-000000000014', 'expense', NULL, '보험', 'shield', 13, 0, 0),
  ('1ed6e000-0000-4000-8000-000000000015', 'expense', NULL, '세금·수수료', 'receipt', 14, 0, 0),
  ('1ed6e000-0000-4000-8000-000000000016', 'expense', NULL, '기타 지출', 'ellipsis', 15, 0, 0),
  ('1ed6e000-0000-4000-8000-000000000017', 'income', NULL, '급여', 'briefcase', 0, 0, 0),
  ('1ed6e000-0000-4000-8000-000000000018', 'income', NULL, '부수입', 'hand-coins', 1, 0, 0),
  ('1ed6e000-0000-4000-8000-000000000019', 'income', NULL, '이자·배당', 'trending-up', 2, 0, 0),
  ('1ed6e000-0000-4000-8000-00000000001a', 'income', NULL, '환급', 'undo-2', 3, 0, 0),
  ('1ed6e000-0000-4000-8000-00000000001b', 'income', NULL, '기타 수입', 'ellipsis', 4, 0, 0);
