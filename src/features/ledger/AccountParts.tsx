import type { Account } from "@/data/ledger";
import { cn } from "@/lib/utils";
import { isDebt } from "./calc";
import { signed, won } from "@/lib/money";
import { ACCOUNT_KINDS } from "./icons";

/** 통장, 저축, 카드처럼 성격이 같은 계좌끼리 묶는다. 순서는 ACCOUNT_KINDS를 따른다. */
export const accountGroups = (accounts: Account[]) =>
  [...new Set(Object.values(ACCOUNT_KINDS).map((k) => k.group))]
    .map((group) => ({ group, accounts: accounts.filter((a) => ACCOUNT_KINDS[a.kind].group === group) }))
    .filter((g) => g.accounts.length > 0);

/** 카드와 대출의 금액은 가진 돈이 아니라 갚을 돈이라, 빼기 기호 대신 이 이름을 붙여 보여준다. */
export const owedLabel = (kind: Account["kind"]) => (kind === "credit" ? "낼 돈" : kind === "loan" ? "남은 빚" : null);

/** 계좌 잔액. 카드와 대출은 갚을 금액을 양수로 적고, 더 낸 돈이 있으면 +로 적는다. */
export function Balance({ account, value, label, className }: { account: Pick<Account, "kind">; value: number; label?: boolean; className?: string }) {
  const owed = isDebt(account as Account);
  return (
    <span className={cn("tabular-nums", className)}>
      {label && owed && <span className="mr-1.5 text-xs font-normal text-muted-foreground">{value > 0 ? "더 낸 돈" : owedLabel(account.kind)}</span>}
      {owed ? (value > 0 ? signed(value) : won(-value)) : won(value)}
    </span>
  );
}
