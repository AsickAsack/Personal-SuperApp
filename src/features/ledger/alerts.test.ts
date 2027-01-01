import { expect, test } from "vitest";
import type { InboxAlert } from "@/data/inbox";
import type { Account, LedgerData, Tx } from "@/data/ledger";
import { createInboxRepository } from "@/data/inbox";
import { openTestDb } from "@/data/testDb";
import { collect, learn, masked, readAlert, suggest, waiting } from "./alerts";
import { emptyTx } from "./autopost";

const KB = "com.kbcard.cxh.appcard";
const HYUNDAI = "com.hyundaicard.appcard";
const BANK = "com.kbstar.kbbank";
let n = 0;
/** 모양은 실제 알림, 값은 모두 지어낸 것 */
const alert = (app: string, text: string, minute = 0, rest: Partial<InboxAlert> = {}): InboxAlert => {
  const name = { [KB]: "KB Pay", [HYUNDAI]: "현대카드", [BANK]: "KB스타뱅킹" }[app] ?? "카카오톡";
  return { id: `a${n++}`, app, appName: name, title: name, text, postedAt: new Date(2027, 0, 5, 12, minute).getTime(), state: "new", alone: false, txId: null, ...rest };
};
const check = (shop: string, amount: string, minute = 0) => alert(KB, `KB국민체크(1111) 홍*동님 01/05 12:00 ${amount}원 ${shop} 사용`, minute);
const credit = (shop: string, amount: string, minute = 0) => alert(KB, `KB국민카드(2222) 홍*동님 01/05 12:00 ${amount}원 ${shop} 사용`, minute);
const withdraw = (shop: string, amount: string, minute = 0) => alert(BANK, `[KB]01/05 12:00 123456**7890 ${shop} 체크카드출금 ${amount} 잔액95,500`, minute);

const account = (id: string, name: string, kind: Account["kind"]): Account => ({
  id, name, kind, openingBalance: 0, openedOn: "2026-01-01", memo: "", sort: 0, archived: false, inTotal: true, payAccountId: null, closingDay: 14, payDay: 1, autoPay: false, creditLimit: null, monthlyTarget: null,
});
const data = (transactions: Tx[] = []): LedgerData => ({
  accounts: [account("bank", "국민은행", "bank"), account("kbc", "국민 체크", "debit"), account("kb", "국민카드", "credit"), account("hd", "현대카드", "credit")],
  categories: [{ id: "car", kind: "expense", parentId: null, name: "교통", icon: "", sort: 0 }],
  transactions, recurring: [], budgets: [], lock: [],
});
const tx = (patch: Partial<Tx>): Tx => ({ ...emptyTx(), id: "t", type: "expense", date: "2027-01-05", amount: 0, ...patch });
const nothing = learn([], []);

test("KB Pay와 현대카드의 알림 모양을 읽는다", () => {
  expect(readAlert(check("쏘카", "12,340"))).toMatchObject({ kind: "card", type: "expense", date: "2027-01-05", amount: 12_340, payee: "쏘카", label: "KB국민체크(1111)", issuer: "국민", check: true });
  const hyundai = alert(HYUNDAI, "홍길동 님, 현대 이마트 승인 23,000원 일시불, 01/05 12:00 어느몰수지점\n누적1,234,567원");
  expect(readAlert(hyundai)).toMatchObject({ kind: "card", amount: 23_000, payee: "어느몰수지점", label: "현대 이마트", issuer: "현대", check: false, installments: 1 });
  expect(readAlert(alert(HYUNDAI, "홍길동 님, 현대카드 M 승인 300,000원 3개월, 01/05 12:00\n어느가전\n누적1,234,567원"))).toMatchObject({ amount: 300_000, installments: 3, payee: "어느가전", label: "현대카드 M" });
});

test("체크카드의 승인과 통장 출금은 한 건, 카드가 다르거나 두 번 산 것은 따로", () => {
  const [item, ...rest] = collect([withdraw("쏘카", "4,500"), check("쏘카", "4,500", 1)]);
  expect(rest).toEqual([]);
  expect(item).toMatchObject({ state: "new", reading: { kind: "card", payee: "쏘카" } });
  expect(suggest(item, data(), nothing).draft.accountId).toBe("kbc");

  expect(collect([check("쏘카", "4,500"), credit("쏘카", "4,500")])).toHaveLength(2);
  expect(collect([check("카페", "4,500"), { ...check("카페", "4,500", 3) }])).toHaveLength(2);
  expect(collect([check("카페", "4,500"), check("카페", "4,500", 3), withdraw("카페", "4,500", 3), withdraw("카페", "4,500", 4)])).toHaveLength(2);
  expect(collect([credit("카페", "4,500"), withdraw("카페", "4,500")])).toHaveLength(2);
  expect(collect([check("카페", "4,500"), alert(HYUNDAI, "홍길동 님, 현대 이마트 승인 4,500원 일시불, 01/05 12:00 카페")])).toHaveLength(2);
  // 같은 알림을 다시 올린 것
  expect(collect([check("카페", "4,500"), check("카페", "4,500")])).toHaveLength(1);
});

test("저장한 뒤 늦게 온 출금 알림은 다시 묻지 않고, 따로 적기로 하면 나눈다", () => {
  const paid = { ...check("쏘카", "4,500"), state: "done" as const, txId: "t" };
  expect(waiting(collect([paid, withdraw("쏘카", "4,500", 2)]))).toEqual([]);
  expect(waiting(collect([paid, { ...withdraw("쏘카", "4,500", 2), alone: true }]))).toHaveLength(1);
});

test("적기 전에 취소하면 둘 다 사라지고, 적은 뒤 취소하면 환불로 권한다", () => {
  const cancel = alert(HYUNDAI, "홍길동 님, 현대 이마트 승인취소 23,000원 일시불, 01/05 12:30 어느몰", 30);
  const buy = alert(HYUNDAI, "홍길동 님, 현대 이마트 승인 23,000원 일시불, 01/05 12:00 어느몰");
  expect(collect([buy, cancel]).map((i) => i.state)).toEqual(["canceled", "canceled"]);
  const saved = tx({ amount: 23_000, accountId: "hd", categoryId: "car", payee: "몰" });
  const items = collect([{ ...buy, state: "done", txId: "t" }, cancel]);
  expect(items[1].state).toBe("new");
  expect(suggest(items[1], data([saved]), learn(items, [saved])).draft).toMatchObject({ amount: -23_000, accountId: "hd", categoryId: "car", payee: "몰" });
});

test("안내와 광고는 확인할 것에 넣지 않고, 읽지 못한 것은 따로 둔다", () => {
  const states = [
    alert(HYUNDAI, "1월 결제예정금액은 523,000원입니다."),
    alert(KB, "(광고) 5,000원 쿠폰이 도착했어요"),
    alert(HYUNDAI, "홍길동 님, 현대 이마트 승인거절 23,000원 한도초과"),
    alert(HYUNDAI, "홍길동 님, 현대 이마트 해외승인 USD 12.00"),
  ].map((a) => collect([a])[0].state);
  expect(states).toEqual(["notice", "notice", "notice", "unread"]);
});

test("전에 고쳐 적은 계좌와 이름, 분류를 다음에도 쓰고, 이미 있는 내역을 알려 준다", () => {
  const saved = tx({ amount: 4_500, accountId: "kb", categoryId: "car", payee: "쏘카 대여" });
  const items = collect([{ ...check("쏘카", "4,500"), state: "done", txId: "t" }, check("쏘카", "9,900", 30)]);
  const learned = learn(items, [saved]);
  expect(suggest(items[1], data([saved]), learned)).toMatchObject({ draft: { accountId: "kb", categoryId: "car", payee: "쏘카 대여" }, duplicate: undefined });
  const typed = tx({ id: "typed", amount: 9_900, accountId: "kb", payee: "택시" });
  expect(suggest(items[1], data([saved, typed]), learned).duplicate?.id).toBe("typed");
});

test("통장에서 나간 카드값은 그 카드로 보낸 이체다", () => {
  const [item] = collect([alert(BANK, "[KB]01/05 09:00 123456**7890 현대카드 출금 523,000 잔액1,000")]);
  expect(suggest(item, data(), nothing).draft).toMatchObject({ type: "transfer", accountId: "bank", toAccountId: "hd", categoryId: null });
});

test("문구를 복사할 때 숫자와 이름을 가린다", () => {
  expect(masked(alert(HYUNDAI, "홍길동 님, 승인 23,000원"))).toBe("현대카드\n현대카드\n홍*동 님, 승인 00,000원");
});

test("보관함은 같은 알림을 두 번 넣지 않고, 처리한 것만 오래되면 지운다", async () => {
  const day = 86_400_000;
  let now = new Date(2027, 0, 5).getTime();
  const inbox = createInboxRepository(await openTestDb(), () => now);
  const [a, b] = [check("가", "1,000"), check("나", "2,000", 1)];
  await inbox.add([a, b]);
  await inbox.setState([a.id], "done", "t");
  await inbox.add([a]);
  expect((await inbox.list()).map((r) => [r.id, r.state, r.txId, r.alone])).toEqual([[a.id, "done", "t", false], [b.id, "new", null, false]]);
  now += 120 * day;
  await inbox.add([]);
  expect((await inbox.list()).map((r) => r.id)).toEqual([b.id]);
});
