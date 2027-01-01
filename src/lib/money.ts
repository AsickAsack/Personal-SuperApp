const number = new Intl.NumberFormat("ko-KR");

/** 0을 더해 -0이 "-0"으로 나오지 않게 한다. */
export const won = (n: number) => number.format(n + 0);
export const signed = (n: number) => (n > 0 ? "+" : "") + won(n);

/** 차트와 달력처럼 좁은 곳에 쓰는 짧은 금액 */
export function compact(n: number): string {
  const abs = Math.abs(n);
  const cut = (unit: number) => (n / unit).toFixed(abs / unit >= 100 ? 0 : 1).replace(/\.0$/, "");
  if (abs >= 100_000_000) return `${cut(100_000_000)}억`;
  if (abs >= 10_000) return `${number.format(Number(cut(10_000)))}만`;
  return won(n);
}

/** "12,000", "12000+3500", "3만", "3만5000"을 원 단위 정수로 읽는다. 읽을 수 없으면 null. */
export function evalAmount(text: string): number | null {
  const source = text
    .replace(/[,\s원]/g, "")
    .replace(/×/g, "*")
    .replace(/÷/g, "/")
    .replace(/(\d+(?:\.\d+)?)만(\d*)/g, (_, n: string, rest: string) => String(Math.round(Number(n) * 10_000) + Number(rest)));
  if (!/^-?\d+(\.\d+)?([+\-*/]\d+(\.\d+)?)*$/.test(source)) return null;
  const tokens = source.match(/(^-)?\d+(\.\d+)?|[+\-*/]/g)!;
  let sum = 0;
  let term = Number(tokens[0]);
  for (let i = 1; i < tokens.length; i += 2) {
    const value = Number(tokens[i + 1]);
    if (tokens[i] === "*") term *= value;
    else if (tokens[i] === "/") term /= value;
    else {
      sum += term;
      term = tokens[i] === "-" ? -value : value;
    }
  }
  const result = Math.round(sum + term);
  return Number.isSafeInteger(result) ? result : null;
}
