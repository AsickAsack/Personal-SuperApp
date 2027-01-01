import { addDays } from "./dates";

export interface ParsedSms {
  type: "expense" | "income";
  date: string;
  /** 취소 문자는 음수 */
  amount: number;
  payee: string;
  installments: number;
  source: string;
}

const NOISE = /^(\[?web발신\]?|\[?국외발신\]?|일시불|승인|취소|체크|신용|출금|입금)$/i;

/** 카드 승인, 입출금 문자를 여러 건 붙여넣어도 나눠 읽는다. 금액이 없는 덩어리는 버린다. */
export function parseSms(text: string, now: string): ParsedSms[] {
  return text
    .split(/\n\s*\n|(?=\[Web발신\])/i)
    .map((chunk) => parseOne(chunk.trim(), now))
    .filter((r) => r !== null);
}

function parseOne(source: string, now: string): ParsedSms | null {
  const body = source
    .replace(/\[(web|국외)발신\]/gi, "")
    .replace(/(누적|잔액|잔고|한도)[^\d\n]*[\d,]+\s*원?/g, "\n")
    .trim();
  const money = body.match(/(\d{1,3}(?:,\d{3})+|\d+)\s*원/);
  const value = money && Number(money[1].replaceAll(",", ""));
  if (!money || !value) return null;

  // 앞뒤가 숫자나 붙임표로 이어지면 계좌번호다.
  const when = body.match(/(?:^|[^\d*-])(?:(\d{4})[-/.])?(\d{1,2})[/.-](\d{1,2})(?![\d*-])(?:\s*\(?[일월화수목금토]?\)?\s*\d{1,2}:\d{2}(?::\d{2})?)?/);
  let date = now;
  if (when && Number(when[2]) >= 1 && Number(when[2]) <= 12 && Number(when[3]) >= 1 && Number(when[3]) <= 31) {
    const md = `${when[2].padStart(2, "0")}-${when[3].padStart(2, "0")}`;
    date = `${when[1] ?? now.slice(0, 4)}-${md}`;
    // 연도가 없는 문자를 해가 바뀐 뒤 붙여넣은 경우
    if (!when[1] && date > addDays(now, 1)) date = `${Number(now.slice(0, 4)) - 1}-${md}`;
  }

  const installments = Number(body.match(/(\d{1,2})\s*개월/)?.[1] ?? 1);
  const income = /입금/.test(body) && !/출금|승인/.test(body);
  return {
    type: income ? "income" : "expense",
    date,
    amount: !income && /취소/.test(body) ? -value : value,
    payee: findPayee(body, money[0], when?.[0]),
    installments: Math.max(1, installments),
    source,
  };
}

function findPayee(body: string, money: string, when?: string): string {
  const clean = (s: string) =>
    s
      .replace(money, " ")
      .replace(/\(?(일시불|\d{1,2}\s*개월(\s*할부)?)\)?/g, " ")
      .replace(/^[\s,/|·:]+|[\s,/|·:]+$/g, "")
      .replace(/\s+/g, " ");
  const usable = (s: string) => s.length > 0 && !NOISE.test(s) && !/^[가-힣]\*+[가-힣]?님?$/.test(s);
  // 가맹점은 거의 항상 승인 시각 뒤에 온다.
  const tail = when ? body.slice(body.indexOf(when) + when.length) : body.slice(body.indexOf(money) + money.length);
  for (const line of tail.split("\n").map(clean)) {
    if (usable(line)) return line.replace(/^(입금|출금)\s+|\s*(사용|승인|입금|출금)$/g, "");
  }
  return "";
}
