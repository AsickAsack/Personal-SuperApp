import type { Account, LedgerData, Tx } from "@/data/ledger";
import type { InboxAlert } from "@/data/inbox";
import { isCard, isCredit } from "./calc";
import { addDays, daysBetween } from "./dates";
import { isNotice, type ParsedSms, readPayment } from "./sms";

/** 결제 알림을 읽을 수 있는 것으로 확인했거나 널리 쓰는 앱. 고르는 목록의 위에 보여 준다. */
export const KNOWN_APPS: Record<string, string> = {
  "com.kbcard.cxh.appcard": "KB Pay",
  "com.hyundaicard.appcard": "현대카드",
  "kr.co.samsungcard.mpocket": "삼성카드",
  "com.shcard.smartpay": "신한 SOL페이",
  "com.lcacApp": "디지로카",
  "com.wooricard.smartapp": "우리WON카드",
  "com.hanaskcard.paycla": "하나Pay",
  "com.kbstar.kbbank": "KB스타뱅킹",
};
/** 카드사 알림을 대신 전하는 대화 앱. 카드사 앱과 같은 결제를 또 알릴 수 있다. */
const RELAYS = new Set(["com.kakao.talk", "com.samsung.android.messaging", "com.google.android.apps.messaging", "com.android.messaging"]);

const MINUTE = 60_000;
/** 한 결제의 카드 승인과 통장 출금이 따로 올 때 벌어지는 시간 */
const SAME_PAYMENT = 10 * MINUTE;
const CANCEL_WITHIN = 60 * 24 * 60 * MINUTE;

const ISSUERS: [string, RegExp][] = [
  ["국민", /KB|국민/i], ["현대", /현대/], ["삼성", /삼성/], ["신한", /신한/], ["롯데", /롯데|로카/], ["하나", /하나/], ["우리", /우리/],
  ["농협", /농협|NH/i], ["비씨", /비씨|BC/i], ["기업", /기업|IBK/i], ["카카오뱅크", /카카오\s*뱅크/], ["토스", /토스/],
];
export const issuerOf = (text: string) => ISSUERS.find(([, re]) => re.test(text))?.[0] ?? null;

export interface Reading extends ParsedSms {
  /** 어느 카드나 계좌인지 알아보는 글자. "KB국민체크(1234)", "현대 이마트"처럼 알림에 적힌 그대로 */
  label: string;
  issuer: string | null;
  check: boolean;
}

export type ItemState = "new" | "done" | "skipped" | "canceled" | "notice" | "unread";
/** 확인할 것 하나. 한 결제를 여러 앱이 알렸으면 알림이 둘 이상이다. */
export interface AlertItem {
  id: string;
  alerts: InboxAlert[];
  /** 금액을 읽지 못했으면 null */
  reading: Reading | null;
  state: ItemState;
  /** 취소 알림일 때 그 결제 */
  cancels?: AlertItem;
}

export function readAlert(alert: Pick<InboxAlert, "app" | "appName" | "title" | "text" | "postedAt">): Reading | null {
  const at = new Date(alert.postedAt);
  const posted = `${at.getFullYear()}-${String(at.getMonth() + 1).padStart(2, "0")}-${String(at.getDate()).padStart(2, "0")}`;
  // 제목은 앱 이름을 되풀이하는 일이 많다. 본문만으로 읽히지 않을 때만 쓴다.
  const parsed = readPayment(alert.text, posted);
  const both = `${alert.title}\n${alert.text}`;
  const sms = parsed ?? readPayment(both, posted);
  if (!sms) return null;
  const label =
    both.match(/[^\s,[\]]*(?:카드|체크)\s*\(?[\d*]{3,}\)?/)?.[0] ??
    both.match(/님\s*,\s*([^\n,]+?)\s*(?:승인|취소)/)?.[1] ??
    (sms.kind === "bank" ? both.match(/\d[\d-]*\*[\d*-]*/)?.[0] : undefined) ??
    both.match(/[가-힣A-Za-z]+카드/)?.[0] ??
    alert.appName;
  // 통장 출금의 내용에 적힌 다른 카드사 이름에 속지 않게, 알려 준 앱과 카드 이름부터 본다.
  const issuer = issuerOf(KNOWN_APPS[alert.app] ?? "") ?? issuerOf(label) ?? issuerOf(both);
  // 제목만으로 취소를 알리는 앱이 있다.
  const amount = sms.kind === "card" && sms.amount > 0 && /취소/.test(alert.title) ? -sms.amount : sms.amount;
  return { ...sms, amount, label: label.replace(/\s+/g, " "), issuer, check: /체크/.test(both) };
}

/** 나간 돈이 양수 */
const outflow = (r: Reading) => (r.type === "income" ? -r.amount : r.amount);

function samePayment(item: AlertItem, alert: InboxAlert, reading: Reading) {
  const seen = item.reading;
  if (!seen || item.alerts.some((a) => a.alone) || outflow(seen) !== outflow(reading)) return false;
  const apart = Math.abs(alert.postedAt - item.alerts[0].postedAt);
  // 같은 앱이 같은 글을 다시 올린 것
  if (apart < MINUTE && item.alerts.some((a) => a.app === alert.app && a.text === alert.text && a.title === alert.title)) return true;
  if (apart > SAME_PAYMENT || (seen.issuer && reading.issuer && seen.issuer !== reading.issuer)) return false;
  const kinds = item.alerts.map((a) => readAlert(a)!.kind);
  // 체크카드는 승인과 통장 출금을 따로 알린다. 신용카드 승인과 같은 금액의 출금은 다른 일이다.
  if (!kinds.includes(reading.kind)) return (reading.kind === "card" ? reading : seen).check;
  // 같은 카드라도 앱 하나가 두 번 알렸으면 두 번 산 것이다.
  return item.alerts.every((a) => a.app !== alert.app) && [alert, ...item.alerts].some((a) => RELAYS.has(a.app)) && (!seen.payee || !reading.payee || seen.payee === reading.payee);
}

const latest = (items: AlertItem[], fits: (item: AlertItem) => boolean | undefined) => [...items].reverse().find(fits);

/** 오래된 것부터 온 알림을 결제마다 하나로 묶고, 취소를 그 결제와 짝짓는다. */
export function collect(alerts: InboxAlert[]): AlertItem[] {
  const items: AlertItem[] = [];
  for (const alert of alerts) {
    const reading = readAlert(alert);
    const notice = isNotice(`${alert.title}\n${alert.text}`);
    if (reading && !notice && !alert.alone) {
      const same = latest(items, (item) => item.state !== "notice" && samePayment(item, alert, reading));
      if (same) {
        same.alerts.push(alert);
        // 가게 이름과 카드는 승인 알림이 더 정확하다.
        if (same.reading!.kind === "bank" && reading.kind === "card") same.reading = { ...reading, payee: reading.payee || same.reading!.payee };
        if (same.state === "new" && alert.state !== "new") same.state = alert.state;
        continue;
      }
    }
    const item: AlertItem = { id: alert.id, alerts: [alert], reading, state: alert.state !== "new" ? alert.state : notice ? "notice" : reading ? "new" : "unread" };
    if (reading && !notice && !alert.alone && reading.kind === "card" && reading.amount < 0) {
      const original = latest(items, 
        (o) =>
          o.reading?.kind === "card" && o.reading.amount === -reading.amount && o.reading.issuer === reading.issuer &&
          (o.state === "new" || o.state === "done") && !o.alerts.some((a) => a.alone) &&
          (o.reading.label === reading.label || !/\d/.test(reading.label + o.reading.label)) &&
          (!o.reading.payee || !reading.payee || o.reading.payee === reading.payee) &&
          alert.postedAt - o.alerts[0].postedAt < CANCEL_WITHIN &&
          !items.some((i) => i.cancels === o),
      );
      if (original) {
        item.cancels = original;
        // 아직 적지 않은 결제를 취소했으면 둘 다 적을 것이 없다.
        if (original.state === "new" && item.state === "new") original.state = item.state = "canceled";
      }
    }
    items.push(item);
  }
  return items;
}

/** 확인해야 하는 것. 최근 것이 위 */
export const waiting = (items: AlertItem[]) => items.filter((i) => i.state === "new").reverse();

const compact = (s: string) => s.replace(/\s/g, "");

/** 알림이나 문자에 적힌 카드나 통장을 가계부의 계좌에서 찾는다. 확실하지 않으면 비워 둔다. */
export function findAccount(accounts: Account[], r: { source: string; kind: ParsedSms["kind"]; check?: boolean; issuer?: string | null }): Account | undefined {
  const source = compact(r.source);
  const named = accounts
    .filter((a) => {
      const name = compact(a.name);
      return source.includes(name) || (isCard(a) && source.includes(name.replace(/카드$/, "")));
    })
    .sort((a, b) => b.name.length - a.name.length);
  const fits = (a: Account) => (r.kind === "bank" ? a.kind === "bank" || a.kind === "savings" : a.kind === (r.check ? "debit" : "credit"));
  const sure = named.find(fits);
  if (sure) return sure;
  const sameIssuer = accounts.filter((a) => fits(a) && r.issuer && issuerOf(a.name) === r.issuer);
  // 이름만 같고 종류가 다르면, 그 카드사의 것이 하나뿐일 때만 그것으로 본다.
  return sameIssuer.length === 1 ? sameIssuer[0] : sameIssuer.length === 0 && named.length === 1 ? named[0] : undefined;
}

/** 전에 저장한 알림에서 배운 것. 카드 글자마다 계좌, 가게마다 고쳐 적은 이름과 분류 */
export interface Learned {
  accounts: Map<string, string>;
  payees: Map<string, Tx>;
  /** 이미 다른 알림으로 저장한 내역 */
  linked: Set<string>;
}

export function learn(items: AlertItem[], transactions: Tx[]): Learned {
  const byId = new Map(transactions.map((t) => [t.id, t]));
  const learned: Learned = { accounts: new Map(), payees: new Map(), linked: new Set() };
  for (const { reading, alerts, state } of items) {
    const tx = state === "done" ? byId.get(alerts.find((a) => a.txId)?.txId ?? "") : undefined;
    if (!tx || !reading) continue;
    learned.linked.add(tx.id);
    if (tx.accountId) learned.accounts.set(reading.label, tx.accountId);
    if (reading.payee && tx.type === reading.type) learned.payees.set(reading.payee, tx);
  }
  return learned;
}

export interface Suggestion {
  draft: Pick<Tx, "type" | "date" | "amount" | "accountId" | "toAccountId" | "categoryId" | "payee" | "installments">;
  /** 이미 적어 둔 것으로 보이는 내역 */
  duplicate?: Tx;
}

export function suggest(item: AlertItem, data: LedgerData, learned: Learned): Suggestion {
  const r = item.reading!;
  const accounts = data.accounts.filter((a) => !a.archived);
  const open = (id: string | null | undefined) => accounts.find((a) => a.id === id);
  const original = data.transactions.find((t) => t.id === item.cancels?.alerts.find((a) => a.txId)?.txId);
  const account = open(original?.accountId) ?? open(learned.accounts.get(r.label)) ?? findAccount(accounts, r);

  // 통장에서 카드값이 빠져나간 것은 지출이 아니라 카드로 보낸 이체다.
  const billed = r.kind === "bank" && r.type === "expense" && !r.check ? accounts.filter((a) => isCredit(a) && /카드/.test(r.payee) && issuerOf(a.name) === issuerOf(r.payee)) : [];
  const past =
    original ??
    learned.payees.get(r.payee) ??
    data.transactions.filter((t) => r.payee && t.payee === r.payee && t.type === r.type && t.categoryId).sort((a, b) => b.date.localeCompare(a.date))[0];
  const type = billed.length === 1 ? "transfer" : r.type;
  const draft: Suggestion["draft"] = {
    type,
    date: r.date,
    amount: r.amount,
    accountId: account?.id ?? null,
    toAccountId: type === "transfer" ? billed[0].id : null,
    categoryId: type !== "transfer" && data.categories.some((c) => c.id === past?.categoryId) ? past!.categoryId : null,
    payee: past?.payee || r.payee,
    installments: isCredit(account) ? (original?.installments ?? r.installments) : 1,
  };
  const near = type === "transfer" ? 4 : 1;
  const duplicate = data.transactions.find(
    (t) =>
      !learned.linked.has(t.id) && t.type === type && t.amount === r.amount &&
      t.date >= addDays(r.date, -near) && Math.abs(daysBetween(t.date, r.date)) <= near &&
      (type === "transfer" ? t.toAccountId === draft.toAccountId : (t.accountId !== null && t.accountId === draft.accountId) || (t.payee !== "" && t.payee === draft.payee)),
  );
  return { draft, duplicate };
}

/** 문구를 알려 달라고 할 때 쓰는 글. 숫자와 이름을 가리고 모양만 남긴다. */
export const masked = (alert: InboxAlert) =>
  [alert.appName, alert.title, alert.text]
    .join("\n")
    .replace(/[가-힣]{2,4}(?=\s*님)/g, "홍*동")
    .replace(/\d/g, "0");
