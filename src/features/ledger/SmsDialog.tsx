import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import type { Tx } from "@/data/ledger";
import { cn } from "@/lib/utils";
import { emptyTx } from "./autopost";
import { isCard, isCredit } from "./calc";
import { shortDate } from "./dates";
import { signed, won } from "./format";
import { AccountSelect, Field } from "./parts";
import { parseSms } from "./sms";
import { useLedger, visibleAccounts } from "./store";

const EXAMPLE = "신한카드(1234)승인 김*우 12,000원(일시불)12/30 13:05 스타벅스강남";

export function SmsDialog({ onClose }: { onClose: () => void }) {
  const { data, categories, now, save } = useLedger();
  const [text, setText] = useState("");
  const [fallback, setFallback] = useState<string | null>(null);
  const [skipped, setSkipped] = useState(new Set<number>());

  const rows = useMemo(() => {
    const accounts = visibleAccounts(data);
    return parseSms(text, now).map((sms) => {
      // 문자에 카드나 계좌 이름이 있으면 연결한다. "신한카드"와 "신한 카드"를 같게 본다.
      const source = sms.source.replace(/\s/g, "");
      const named = accounts
        .filter((a) => {
          const name = a.name.replace(/\s/g, "");
          return source.includes(name) || (isCard(a) && source.includes(name.replace(/카드$/, "")));
        })
        .sort((a, b) => b.name.length - a.name.length)[0];
      const past = data.transactions
        .filter((t) => t.payee === sms.payee && t.type === sms.type && t.categoryId && categories.has(t.categoryId))
        .sort((a, b) => b.date.localeCompare(a.date))[0];
      const accountId = named?.id ?? fallback;
      const duplicate = data.transactions.some((t) => t.date === sms.date && t.amount === sms.amount && t.payee === sms.payee);
      return { sms, account: accounts.find((a) => a.id === accountId), categoryId: past?.categoryId ?? null, duplicate };
    });
  }, [text, now, data, categories, fallback]);

  // 이미 있는 내역은 처음부터 꺼 두고, 누르면 뒤집는다.
  const chosen = rows.filter((r, i) => r.duplicate === skipped.has(i));
  const missing = chosen.filter((r) => !r.account).length;

  const submit = async () => {
    const txs = chosen.map(
      ({ sms, account, categoryId }): Tx => ({
        ...emptyTx(),
        id: crypto.randomUUID(),
        type: sms.type,
        date: sms.date,
        amount: sms.amount,
        payee: sms.payee,
        installments: isCredit(account) ? sms.installments : 1,
        accountId: account!.id,
        categoryId,
      }),
    );
    if (!(await save("transactions", ...txs))) return;
    toast.success(`${txs.length}건을 기록했습니다.`);
    onClose();
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-xl">
        <DialogTitle>문자 붙여넣기</DialogTitle>
        <DialogDescription>카드 승인 문자나 입출금 문자를 여러 건 한 번에 붙여넣으세요.</DialogDescription>
        <Textarea
          autoFocus
          aria-label="문자 내용"
          rows={6}
          placeholder={EXAMPLE}
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setSkipped(new Set());
          }}
        />
        {text.trim() && rows.length === 0 && <p className="text-sm text-muted-foreground">금액을 찾지 못했습니다. "12,000원"처럼 금액이 있는 문자를 붙여넣어 주세요.</p>}
        {rows.length > 0 && (
          <ul className="divide-y rounded-lg border">
            {rows.map((r, i) => {
              const on = r.duplicate === skipped.has(i);
              return (
                <li key={i}>
                  <label className={cn("flex items-center gap-3 px-3 py-2 text-sm", !on && "text-muted-foreground")}>
                    <Checkbox
                      checked={on}
                      onCheckedChange={() =>
                        setSkipped((s) => {
                          const next = new Set(s);
                          if (!next.delete(i)) next.add(i);
                          return next;
                        })
                      }
                    />
                    <span className="w-16 shrink-0 tabular-nums">{shortDate(r.sms.date)}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate">{r.sms.payee || "내용 없음"}</span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {[r.account?.name ?? "계좌 없음", r.categoryId ? categories.get(r.categoryId)?.name : "미분류", r.sms.installments > 1 && `${r.sms.installments}개월`, r.duplicate && "이미 있는 내역"]
                          .filter(Boolean)
                          .join(", ")}
                      </span>
                    </span>
                    <span className={cn("shrink-0 tabular-nums", (r.sms.type === "income" || r.sms.amount < 0) && "text-positive")}>
                      {r.sms.type === "income" ? signed(r.sms.amount) : r.sms.amount < 0 ? signed(-r.sms.amount) : won(r.sms.amount)}
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
        )}
        {(missing > 0 || fallback) && (
          <Field label="이름을 찾지 못한 문자의 계좌나 카드" htmlFor="sms-account">
            <AccountSelect id="sms-account" value={fallback} onChange={setFallback} />
          </Field>
        )}
        <Button size="sm" className="justify-self-end" disabled={chosen.length === 0 || missing > 0} onClick={submit}>
          {chosen.length > 0 ? `${chosen.length}건 기록` : "기록"}
        </Button>
      </DialogContent>
    </Dialog>
  );
}
