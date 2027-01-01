import initSqlJs from "sql.js";
import { beforeEach, describe, expect, test } from "vitest";
import { migrate, wrap } from "@/data/browserDb";
import type { SqlDb } from "@/data/db";
import { createLock, opensLock } from "@/data/lock";
import { type Account, createLedgerRepository, type LedgerRepository, type Recurring, type Tx } from "@/data/ledger";
import { autopost, emptyTx } from "./autopost";
import {
  balancesAt, budgetsFor, byId, cardUsage, carryChoices, closingMonth, confirmedAmounts, cumulativeExpense, dueDate, installmentPlans, needsConfirm, netWorth, netWorthTrend, occurrences, splitInstallments, statements, sumByCategory, totals, type CreditCard, upcoming,
} from "./calc";
import { ticks } from "./charts";
import { addDays, addMonths, dateIn } from "./dates";
import { compact, evalAmount, won } from "@/lib/money";
import { parseSms } from "./sms";

let db: SqlDb;
let repo: LedgerRepository;
let clock = 1000;

beforeEach(async () => {
  const SQL = await initSqlJs();
  const raw = new SQL.Database();
  migrate(raw);
  db = wrap(raw, async () => {});
  repo = createLedgerRepository(db, () => ++clock);
});

const account = (over: Partial<Account> & Pick<Account, "id" | "kind">): Account => ({
  name: over.id, openingBalance: 0, openedOn: "2026-01-01", memo: "", sort: 0, archived: false, inTotal: true,
  payAccountId: null, closingDay: null, payDay: null, autoPay: false, creditLimit: null, monthlyTarget: null, ...over,
});
const tx = (over: Partial<Tx> & Pick<Tx, "id" | "type" | "date" | "amount">): Tx => ({ ...emptyTx(), createdAt: 1, ...over });
const bank = account({ id: "bank", kind: "bank", openingBalance: 1_000_000 });
const card = account({
  id: "card", kind: "credit", payAccountId: "bank", closingDay: 31, payDay: 14, autoPay: true,
}) as CreditCard;
const rent: Recurring = {
  id: "rent", type: "expense", amount: 500_000, accountId: "bank", toAccountId: null, categoryId: null, payee: "월세",
  memo: "", freq: "month", every: 1, startDate: "2026-01-31", endDate: null, postedThrough: null, active: true, variesFrom: null,
};

describe("저장", () => {
  test("저장한 값을 그대로 돌려주고, 다시 저장하면 고친다", async () => {
    const row = tx({ id: "t", type: "expense", date: "2026-03-01", amount: 12_000, payee: "O'시장 🍲", tags: ["가족", "주말"], excluded: true });
    await repo.save("transactions", row);
    await repo.save("transactions", { ...row, amount: 13_000 });
    expect((await repo.load()).transactions).toEqual([{ ...row, amount: 13_000 }]);
    await repo.save("accounts", card);
    expect((await repo.load()).accounts).toEqual([{ ...card }]);
  });

  test("삭제는 표시만 하고, 자동 생성은 지운 내역을 되살리지 않는다", async () => {
    const row = tx({ id: "t", type: "expense", date: "2026-03-01", amount: 1 });
    await repo.save("transactions", row);
    await repo.remove("transactions", "t");
    await repo.insertIfAbsent("transactions", row);
    expect((await repo.load()).transactions).toEqual([]);
    expect(await db.select("SELECT deleted FROM ledger_transactions")).toEqual([{ deleted: 1 }]);
  });

  test("두 글자 한글로도 찾고, 지운 내역은 찾지 않는다", async () => {
    await repo.save("transactions", tx({ id: "a", type: "expense", date: "2026-03-01", amount: 1, payee: "팀 회의비" }));
    await repo.save("transactions", tx({ id: "b", type: "expense", date: "2026-03-02", amount: 1, memo: "회의 간식 100%" }));
    await repo.save("transactions", tx({ id: "c", type: "expense", date: "2026-03-03", amount: 1, payee: "회의" }));
    await repo.remove("transactions", "c");
    expect((await repo.searchTransactions("회의", 10)).map((t) => t.id)).toEqual(["b", "a"]);
    expect((await repo.searchTransactions("0%", 10)).map((t) => t.id)).toEqual(["b"]);
    expect(await repo.searchTransactions(" ", 10)).toEqual([]);
  });

  test("기본 분류가 들어 있고 상위 분류가 모두 존재한다", async () => {
    const { categories } = await repo.load();
    const ids = byId(categories);
    expect(ids.size).toBe(categories.length);
    expect(categories.filter((c) => c.parentId && !ids.has(c.parentId))).toEqual([]);
    expect(categories.map((c) => c.name)).toEqual(expect.arrayContaining(["식비", "배달", "급여"]));
  });
});

test("날짜 계산은 말일과 해 넘김을 지킨다", () => {
  expect(addMonths("2026-12", 1)).toBe("2027-01");
  expect(addMonths("2026-01", -13)).toBe("2024-12");
  expect(dateIn("2028-02", 31)).toBe("2028-02-29");
  expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
});

describe("잔액", () => {
  test("수입, 지출, 이체, 보정, 체크카드, 미래 내역, 기준일 전 내역", async () => {
    const debit = account({ id: "debit", kind: "debit", payAccountId: "bank" });
    const cash = account({ id: "cash", kind: "cash" });
    const data = {
      accounts: [bank, card, debit, cash], categories: [], recurring: [], budgets: [], lock: [],
      transactions: [
        tx({ id: "1", type: "income", date: "2026-01-02", amount: 500, accountId: "bank" }),
        tx({ id: "2", type: "expense", date: "2026-01-02", amount: 100, accountId: "debit" }),
        tx({ id: "3", type: "transfer", date: "2026-01-02", amount: 1000, accountId: "bank", toAccountId: "cash" }),
        tx({ id: "4", type: "adjust", date: "2026-01-02", amount: -50, accountId: "cash" }),
        tx({ id: "5", type: "expense", date: "2026-01-02", amount: 300, accountId: "card" }),
        tx({ id: "6", type: "expense", date: "2026-02-02", amount: 9999, accountId: "bank" }),
        tx({ id: "7", type: "expense", date: "2025-12-31", amount: 9999, accountId: "bank" }),
      ],
    };
    const balances = balancesAt(data, "2026-01-31");
    expect(Object.fromEntries(balances)).toEqual({ bank: 999_400, card: -300, debit: 0, cash: 950 });
    expect(netWorth(data, balances)).toEqual({ assets: 1_000_350, debts: 300, net: 1_000_050 });
  });
});

describe("신용카드", () => {
  test("마감일과 결제일로 청구 월을 정한다", () => {
    expect(dueDate(card, closingMonth(card, "2026-02-28"))).toBe("2026-03-14");
    const mid = { ...card, closingDay: 12, payDay: 25 };
    expect(dueDate(mid, closingMonth(mid, "2026-03-12"))).toBe("2026-03-25");
    expect(dueDate(mid, closingMonth(mid, "2026-03-13"))).toBe("2026-04-25");
    const early = { ...card, closingDay: 17, payDay: 1 };
    expect(dueDate(early, closingMonth(early, "2026-12-18"))).toBe("2027-02-01");
  });

  test("할부는 회차로 나누고 환불은 뺀다", () => {
    expect(splitInstallments(100_000, 3)).toEqual([33_334, 33_333, 33_333]);
    const s = statements(card, [
      tx({ id: "1", type: "expense", date: "2026-01-10", amount: 100_000, accountId: "card", installments: 3 }),
      tx({ id: "2", type: "expense", date: "2026-02-10", amount: -10_000, accountId: "card" }),
      tx({ id: "3", type: "transfer", date: "2026-02-14", amount: 33_334, accountId: "bank", toAccountId: "card" }),
    ]);
    expect([...s.values()].map((x) => [x.closing, x.from, x.to, x.total, x.paid]).sort()).toEqual([
      ["2026-01", "2026-01-01", "2026-01-31", 33_334, 33_334],
      ["2026-02", "2026-02-01", "2026-02-28", 23_333, 0],
      ["2026-03", "2026-03-01", "2026-03-31", 33_333, 0],
    ]);
  });

  test("청구서의 남은 금액을 모두 더하면 카드 빚과 같다", () => {
    const used = { ...card, openingBalance: -70_000 };
    const transactions = [
      tx({ id: "1", type: "expense", date: "2026-01-10", amount: 100_000, accountId: "card", installments: 7 }),
      tx({ id: "2", type: "adjust", date: "2026-02-10", amount: -1_234, accountId: "card" }),
      tx({ id: "3", type: "income", date: "2026-02-11", amount: 500, accountId: "card" }),
      tx({ id: "4", type: "transfer", date: "2026-02-14", amount: 20_000, accountId: "bank", toAccountId: "card" }),
      tx({ id: "5", type: "expense", date: "2025-12-10", amount: 9_999, accountId: "card" }),
    ];
    const data = { accounts: [bank, used], categories: [], recurring: [], budgets: [], lock: [], transactions };
    const left = [...statements(used, transactions).values()].reduce((s, x) => s + x.total - x.paid, 0);
    expect(left).toBe(-balancesAt(data, "2026-12-31").get("card")!);
    expect(left).toBe(150_734);
  });

  test("미리 낸 돈이 있으면 나머지만 자동 납부한다", async () => {
    await repo.save("accounts", bank);
    await repo.save("accounts", card);
    await repo.save("transactions", tx({ id: "1", type: "expense", date: "2026-01-10", amount: 30_000, accountId: "card" }));
    await repo.save("transactions", tx({ id: "2", type: "transfer", date: "2026-02-03", amount: 10_000, accountId: "bank", toAccountId: "card", statement: "2026-01" }));
    await autopost(repo, await repo.load(), "2026-02-14");
    const payments = (await repo.load()).transactions.filter((t) => t.type === "transfer").map((t) => t.amount);
    expect(payments.sort()).toEqual([10_000, 20_000]);
  });

  test("등록 전 사용액은 첫 청구서에 들어간다", () => {
    const s = statements({ ...card, openingBalance: -70_000, openedOn: "2026-05-20" }, []);
    expect([...s.values()].map((x) => [x.due, x.total])).toEqual([["2026-06-14", 70_000]]);
  });
});

describe("쓰던 할부", () => {
  const carried = (over: Partial<Tx> = {}) =>
    tx({ id: "c", type: "expense", date: "2026-01-01", amount: 300_000, accountId: "card", installments: 3, installmentsPaid: 9, excluded: true, ...over });
  const data = (transactions: Tx[], accounts = [bank, card]) => ({ accounts, categories: [], recurring: [], budgets: [], lock: [], transactions });

  test("빚과 청구서에는 들어가고 지출과 실적에는 들어가지 않는다", () => {
    const d = data([carried()]);
    expect(totals(d.transactions).expense).toBe(0);
    expect(cardUsage(card, d.transactions, "2026-01")).toBe(0);
    expect(balancesAt(d, "2026-01-05").get("card")).toBe(-300_000);
    expect([...statements(card, d.transactions).values()].map((s) => [s.due, s.total])).toEqual([
      ["2026-02-14", 100_000], ["2026-03-14", 100_000], ["2026-04-14", 100_000],
    ]);
  });

  test("이 열을 모르는 이전 버전 앱도 같은 청구서와 지출을 계산한다", () => {
    const old = [carried({ installmentsPaid: null })];
    expect(totals(old)).toEqual(totals([carried()]));
    expect([...statements(card, old).values()].map((s) => s.total)).toEqual([100_000, 100_000, 100_000]);
  });

  test("몇 번 냈고 얼마가 남았는지 센다", () => {
    const d = data([carried(), tx({ id: "n", type: "expense", date: "2026-01-20", amount: 20_000, accountId: "card", installments: 2 }), tx({ id: "o", type: "expense", date: "2026-01-20", amount: 5, accountId: "card" })]);
    expect(installmentPlans(d, "2026-02-14").map((p) => [p.tx.id, p.paid, p.total, p.left, p.end])).toEqual([
      ["n", 1, 2, 10_000, "2026-03-14"], ["c", 10, 12, 200_000, "2026-04-14"],
    ]);
  });

  test("첫 결제는 카드에 적은 사용액이나 이미 낸 청구서와 겹치지 않는다", () => {
    const late = { ...card, closingDay: 15, payDay: 1, openedOn: "2026-05-20" };
    // 4월 16일부터 5월 15일까지 쓴 돈은 6월 1일에 낸다
    expect(carryChoices(late, [], "2026-05-25")).toEqual(["2026-05", "2026-06"]);
    expect(carryChoices({ ...late, openingBalance: -50_000 }, [], "2026-05-25")).toEqual(["2026-06"]);
    const paid = [
      tx({ id: "1", type: "expense", date: "2026-01-10", amount: 1_000, accountId: "card" }),
      tx({ id: "2", type: "transfer", date: "2026-02-14", amount: 1_000, accountId: "bank", toAccountId: "card" }),
    ];
    expect(carryChoices(card, paid, "2026-02-14")).toEqual(["2026-02"]);
  });
});

describe("금액이 매번 다른 고정 내역", () => {
  test("정한 날부터 기록한 것만 확인을 기다리고, 확인한 금액은 다른 기기가 만든 것에 덮이지 않는다", async () => {
    await repo.save("accounts", bank);
    const gas = { ...rent, id: "gas", variesFrom: "2026-02-01" };
    await repo.save("recurring", gas);
    await autopost(repo, await repo.load(), "2026-02-28");
    const posted = (await repo.load()).transactions.sort((a, b) => a.date.localeCompare(b.date));
    expect(posted.map((t) => [t.date, needsConfirm(t, gas)])).toEqual([["2026-01-31", false], ["2026-02-28", true]]);
    await repo.save("transactions", { ...posted[1], amount: 48_200, confirmed: true });
    await repo.insertIfAbsent("transactions", posted[1]);
    const after = (await repo.load()).transactions;
    expect(after.find((t) => t.id === posted[1].id)).toMatchObject({ amount: 48_200, confirmed: true });
    expect(confirmedAmounts(after, "gas")).toEqual([48_200]);
  });
});

test("순자산 흐름은 처음 두 달은 하루씩, 그 뒤로는 달마다 보여준다", () => {
  const d = {
    accounts: [{ ...bank, openedOn: "2026-01-01" }], categories: [], recurring: [], budgets: [], lock: [],
    transactions: [tx({ id: "1", type: "expense", date: "2026-01-02", amount: 400_000, accountId: "bank" })],
  };
  expect(netWorthTrend(d, "2026-01-03")).toEqual({
    daily: true,
    points: [{ at: "2026-01-01", net: 1_000_000 }, { at: "2026-01-02", net: 600_000 }, { at: "2026-01-03", net: 600_000 }],
  });
  expect(netWorthTrend(d, "2026-03-05").points.map((p) => p.at)).toEqual(["2026-01", "2026-02", "2026-03"]);
});

test("눈금은 이름표가 겹치지 않는 간격으로 값의 범위를 덮는다", () => {
  expect(ticks(0, 0).length).toBeGreaterThan(1);
  for (const [min, max] of [[300_000_000, 300_100_000], [980_000, 1_020_000], [-5_000, 3_000], [0, 0], [-700_000, -650_000]]) {
    const t = ticks(min, max, true);
    expect(t[0]).toBeLessThanOrEqual(min);
    expect(t[t.length - 1]).toBeGreaterThanOrEqual(max);
    expect(new Set(t.map(compact)).size).toBe(t.length);
    expect(t.length).toBeLessThan(8);
  }
});

test("자산 비밀번호는 해시로 남고 없앨 수 있다", async () => {
  const { stored, recoveryCode } = await createLock("비밀1234", "");
  await repo.save("lock", { id: "lock", stored });
  expect((await repo.load()).lock).toEqual([{ id: "lock", stored }]);
  expect(stored).not.toContain("1234");
  expect([await opensLock(stored, "비밀1234"), await opensLock(stored, recoveryCode), await opensLock(stored, "틀림")]).toEqual([true, true, false]);
  await repo.save("lock", { id: "lock", stored: "" });
  expect((await repo.load()).lock[0].stored).toBe("");
});

describe("자동 기록", () => {
  test("반복은 말일을 지키고 종료일에서 멈춘다", () => {
    expect(occurrences(rent, null, "2026-04-30")).toEqual(["2026-01-31", "2026-02-28", "2026-03-31", "2026-04-30"]);
    expect(occurrences({ ...rent, endDate: "2026-02-28" }, "2026-01-31", "2026-12-31")).toEqual(["2026-02-28"]);
    expect(occurrences({ ...rent, freq: "week", every: 2, startDate: "2026-01-01" }, null, "2026-01-31")).toEqual([
      "2026-01-01", "2026-01-15", "2026-01-29",
    ]);
  });

  test("여러 번 실행해도 한 번만 기록하고, 카드 대금까지 납부한다", async () => {
    await repo.save("accounts", bank);
    await repo.save("accounts", card);
    await repo.save("recurring", { ...rent, accountId: "card", amount: 10_000 });
    expect(await autopost(repo, await repo.load(), "2026-02-20")).toBe(true);
    expect(await autopost(repo, await repo.load(), "2026-02-20")).toBe(false);
    // 다른 기기가 아직 아무것도 만들지 않은 상태에서 만든 것과 겹쳐도 같은 id여야 한다
    await repo.save("recurring", { ...rent, accountId: "card", amount: 10_000 });
    await autopost(repo, await repo.load(), "2026-02-20");
    const data = await repo.load();
    expect(data.transactions.map((t) => [t.type, t.date, t.amount]).sort()).toEqual([
      ["expense", "2026-01-31", 10_000],
      ["transfer", "2026-02-14", 10_000],
    ]);
    expect(upcoming(data, "2026-02-20", "2026-03-20").map((u) => [u.kind, u.date])).toEqual([["recurring", "2026-02-28"]]);
  });
});

describe("통계", () => {
  test("이체와 제외 항목은 빼고 상위 분류로 묶는다", async () => {
    const { categories } = await repo.load();
    const id = (name: string) => categories.find((c) => c.name === name)!.id;
    const txs = [
      tx({ id: "1", type: "expense", date: "2026-01-01", amount: 10, categoryId: id("배달") }),
      tx({ id: "2", type: "expense", date: "2026-01-03", amount: 5, categoryId: id("식비") }),
      tx({ id: "3", type: "expense", date: "2026-01-03", amount: 7, categoryId: "지워진 분류" }),
      tx({ id: "4", type: "expense", date: "2026-01-03", amount: 100, excluded: true }),
      tx({ id: "5", type: "transfer", date: "2026-01-03", amount: 100 }),
      tx({ id: "6", type: "income", date: "2026-01-03", amount: 50 }),
    ];
    expect(totals(txs)).toEqual({ income: 50, expense: 22, net: 28 });
    expect(cumulativeExpense(txs, "2026-01", 4)).toEqual([10, 10, 22, 22]);
    expect(sumByCategory(txs, "expense", byId(categories))).toEqual([
      { id: id("식비"), amount: 15, count: 2, children: new Map([[id("배달"), 10]]) },
      { id: null, amount: 7, count: 1, children: new Map() },
    ]);
  });

  test("예산은 바꾼 달부터 적용되고 0은 해제다", () => {
    const data = {
      accounts: [], categories: [], transactions: [], recurring: [], lock: [],
      budgets: [
        { id: "a", categoryId: null, startMonth: "2026-01", amount: 100 },
        { id: "b", categoryId: null, startMonth: "2026-03", amount: 200 },
        { id: "c", categoryId: null, startMonth: "2026-05", amount: 0 },
      ],
    };
    expect(["2025-12", "2026-02", "2026-04", "2026-06"].map((m) => budgetsFor(data, m).get(null))).toEqual([
      undefined, 100, 200, undefined,
    ]);
  });
});

test("금액 칸은 계산식과 만 단위를 받는다", () => {
  expect(["12,000", "12000+3500*2", "3만", "1.5만 + 500원", "3만5000", "1.5만500+1만", "10000-2000", "", "abc", "1/0", "3+"].map(evalAmount)).toEqual([
    12_000, 19_000, 30_000, 15_500, 35_000, 25_500, 8_000, null, null, null, null,
  ]);
  expect([won(-0), won(-1234567), compact(1_234_567_890), compact(52_300), compact(-9_800)]).toEqual(["0", "-1,234,567", "12.3억", "5.2만", "-9,800"]);
});

test("카드와 은행 문자를 읽는다", () => {
  const text = `[Web발신]
신한카드(1234)승인 김*우 12,000원(일시불)12/30 13:05 스타벅스강남 누적1,234,000원
[Web발신]
[현대카드] 승인
김*우
350,000원 3개월
12/29 19:20
이마트 성수
누적 1,200,000원

삼성1234취소 김*우
8,900원 일시불
01/02 12:11 맘스터치

[Web발신]
[카카오뱅크] 12/25 09:00 입금 3,200,000원 급여 잔액 5,000,000원

안녕하세요`;
  expect(parseSms(text, "2027-01-02").map(({ source: _, kind: __, ...r }) => r)).toEqual([
    { type: "expense", date: "2026-12-30", amount: 12_000, payee: "스타벅스강남", installments: 1 },
    { type: "expense", date: "2026-12-29", amount: 350_000, payee: "이마트 성수", installments: 3 },
    { type: "expense", date: "2027-01-02", amount: -8_900, payee: "맘스터치", installments: 1 },
    { type: "income", date: "2026-12-25", amount: 3_200_000, payee: "급여", installments: 1 },
  ]);
});

test("날짜보다 먼저 나오는 계좌번호를 날짜로 읽지 않는다", () => {
  const [sms] = parseSms("[Web발신]\n농협 302-11-12-3456 출금 5,000원 01/01 10:20 편의점", "2027-01-02");
  expect(sms).toMatchObject({ date: "2027-01-01", amount: 5_000, payee: "편의점" });
});
