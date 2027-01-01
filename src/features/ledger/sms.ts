import { addDays } from "./dates";

export interface ParsedSms {
  /** card: 카드 승인, bank: 통장 입출금 */
  kind: "card" | "bank";
  type: "expense" | "income";
  date: string;
  /** 취소 문자는 음수 */
  amount: number;
  payee: string;
  installments: number;
  source: string;
}

/** 줄에서 떼어 내면 가게 이름만 남는 것들: 시각, 가린 번호와 이름, 할부, 거래 종류 */
const PARTS = [
  /\d{1,2}:\d{2}(?::\d{2})?/g,
  /[^\s()]*\d[^\s()]*\*[^\s()]*|[^\s()]*\*[^\s()]*\d[^\s()]*/g,
  /(?<![가-힣])[가-힣]\*+[가-힣]*(?:\s*님)?/g,
  /\(?(?:일시불|\d{1,2}\s*개월(?:\s*할부)?)\)?/g,
  /(?<=^|[\s\])])(?:승인취소|취소승인|매출취소|체크카드(?:출금|입금|취소)|일시불|승인|취소|결제|사용|이용|체크|신용|출금|입금)(?=$|[\s,.])/g,
];
/** 카드 이름만 적힌 줄. "현대백화점"이나 "하나로마트"는 가게다. */
const ISSUER = /^[[(]?\s*(?:KB\s*)?(?:국민|현대|삼성|신한|롯데|하나|우리|비씨|BC|농협|NH|KB)\s*(?:카드|체크|은행|페이|pay)/i;
const SENTENCE = /(?:습니다|어요|세요|드려요|입니다)[.!]?$/;
/** 금액이 있어도 돈이 오간 알림이 아닌 것 */
const NOT_PAYMENT = /\(광고\)|승인\s*거절|결제\s*실패|거절되|한도\s*초과|잔액\s*부족|(?:결제|출금|이체|청구|납부)\s*(?:예정|금액\s*안내|안내)|명세서|쿠폰|이벤트|혜택/;

/** 카드 승인, 입출금 문자를 여러 건 붙여넣어도 나눠 읽는다. 금액이 없는 덩어리는 버린다. */
export function parseSms(text: string, now: string): ParsedSms[] {
  return text
    .split(/\n\s*\n|(?=\[Web발신\])/i)
    .map((chunk) => readPayment(chunk.trim(), now))
    .filter((r) => r !== null);
}

/** 금액은 있지만 기록할 결제가 아닌 안내인지 */
export const isNotice = (text: string) => NOT_PAYMENT.test(text);

/** 문자나 알림 하나를 읽는다. 금액을 찾지 못하면 null. */
export function readPayment(source: string, now: string): ParsedSms | null {
  const body = source
    .replace(/\[(web|국외)발신\]/gi, "")
    .replace(/(누적|잔액|잔고|한도)[^\d\n]*[\d,]+\s*원?/g, "\n")
    .trim();
  // 은행 알림은 "출금 4,500"처럼 "원"을 빼기도 한다.
  const money = body.match(/(\d{1,3}(?:,\d{3})+|\d+)\s*원/) ?? body.match(/(?:출금|입금)\s*(\d{1,3}(?:,\d{3})+|\d+)(?![\d,]*[*/:.-])/) ?? body.match(/^[ \t]*(\d{1,3}(?:,\d{3})+)[ \t]*$/m);
  const value = money && Number(money[1].replaceAll(",", ""));
  if (!money || !value) return null;

  // 앞뒤가 숫자나 붙임표로 이어지면 계좌번호다.
  const when = body.match(/(?:^|[^\d*-])(?:(\d{4})[-/.])?(\d{1,2})[/.-](\d{1,2})(?![\d*-])(?:\s*\(?[일월화수목금토]?\)?\s*\d{1,2}:\d{2}(?::\d{2})?)?/) ?? body.match(/()(\d{1,2})월\s*(\d{1,2})일/);
  let date = now;
  if (when && Number(when[2]) >= 1 && Number(when[2]) <= 12 && Number(when[3]) >= 1 && Number(when[3]) <= 31) {
    const md = `${when[2].padStart(2, "0")}-${when[3].padStart(2, "0")}`;
    date = `${when[1] || now.slice(0, 4)}-${md}`;
    // 연도가 없는 문자를 해가 바뀐 뒤 붙여넣은 경우
    if (!when[1] && date > addDays(now, 1)) date = `${Number(now.slice(0, 4)) - 1}-${md}`;
  }

  const installments = Number(body.match(/(\d{1,2})\s*개월/)?.[1] ?? 1);
  const bank = /출금|입금|이체/.test(body) && !/승인/.test(body);
  const income = /입금/.test(body) && !/출금|승인/.test(body);
  return {
    kind: bank ? "bank" : "card",
    type: income ? "income" : "expense",
    date,
    amount: !income && /취소/.test(body) ? -value : value,
    payee: findPayee(body, money[0], when?.[0], bank),
    installments: Math.max(1, installments),
    source,
  };
}

function findPayee(body: string, money: string, when: string | undefined, bank: boolean): string {
  const clean = (line: string) =>
    PARTS.reduce((s, part) => s.replace(part, " "), line.replace(money, " ").replace(when ?? money, " "))
      .replace(/^[\s,/|·:()[\]-]+|[\s,/|·:([-]+$/g, "")
      .replace(/\s+/g, " ");
  const find = (part: string) =>
    part
      .split("\n")
      .filter((line) => (bank || !ISSUER.test(line.trim())) && !SENTENCE.test(line.trim()))
      .map(clean)
      .find((line) => /[\p{L}]/u.test(line));
  const sentence = body.match(/(?:^|[\s,])([^\s,][^\n,]*?)에서(?=\s)/)?.[1];
  // 가맹점은 거의 항상 승인 시각 뒤에 온다. 없으면 금액의 뒤와 앞을 차례로 본다.
  const after = (mark: string) => body.slice(body.indexOf(mark) + mark.length);
  return (when && find(after(when))) || (sentence && clean(sentence)) || find(after(money)) || find(body.slice(0, body.indexOf(money)).replace(/^\[[^\]\n]*\]/gm, "")) || "";
}
