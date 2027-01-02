import { Pause, Play, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { PageHeader } from "@/app/PageHeader";
import { Field, ignoreComposingEnter, MoneyInput } from "@/components/form";
import { DatePicker } from "@/components/DatePicker";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Hint } from "@/components/ui/tooltip";
import type { Freq, Recurring } from "@/data/ledger";
import { cn } from "@/lib/utils";
import { confirmedAmounts, monthlyAmount, occurrences } from "./calc";
import { addDays, addMonths, dateIn, dayOf, daysBetween, fullDate, monthOf, shortDate, weekday, WEEKDAYS } from "./dates";
import { signed, won } from "@/lib/money";
import { TxIcon } from "./icons";
import { AccountSelect, Body, Empty, Section } from "./parts";
import { useLedger } from "./store";
import { CategoryPicker } from "./TxDialog";

const UNIT: Record<Freq, string> = { week: "주", month: "개월", year: "년" };

export function describeRule(r: Pick<Recurring, "freq" | "every" | "startDate">): string {
  const day = dayOf(r.startDate);
  const on = r.freq === "week" ? `${WEEKDAYS[weekday(r.startDate)]}요일` : r.freq === "year" ? shortDate(r.startDate) : day === 31 ? "말일" : `${day}일`;
  const often = r.every === 1 ? { week: "매주", month: "매월", year: "매년" }[r.freq] : `${r.every}${UNIT[r.freq]}마다`;
  return `${often} ${on}`;
}

const nextDate = (rule: Recurring, now: string) => occurrences(rule, now, dateIn(addMonths(monthOf(now), 12 * rule.every + 1), 31))[0];

export function RecurringPage() {
  const { data, accounts, now, save } = useLedger();
  const [editing, setEditing] = useState<Recurring | "new" | null>(null);
  const active = data.recurring.filter((r) => r.active && (!r.endDate || r.endDate > now));
  const sum = (type: Recurring["type"]) => active.filter((r) => r.type === type).reduce((s, r) => s + monthlyAmount(r), 0);
  const groups = [
    ["expense", "고정 지출"],
    ["income", "고정 수입"],
    ["transfer", "정기 이체"],
  ] as const;

  return (
    <>
      <PageHeader
        title="고정 내역"
        actions={
          <Button size="sm" onClick={() => setEditing("new")}>
            <Plus /> 고정 내역 추가
          </Button>
        }
      />
      <Body className="max-w-3xl">
        {data.recurring.length === 0 ? (
          <Empty>월세, 구독료, 보험료, 월급처럼 반복되는 돈을 적어 두면 날짜가 될 때 내역에 자동으로 기록합니다.</Empty>
        ) : (
          <div className="flex flex-col gap-8">
            {groups.map(([type, title]) => {
              const rules = data.recurring
                .filter((r) => r.type === type)
                .map((r) => ({ r, next: r.active ? nextDate(r, now) : undefined }))
                .sort((a, b) => (a.next ?? "9").localeCompare(b.next ?? "9") || a.r.payee.localeCompare(b.r.payee));
              if (rules.length === 0) return null;
              return (
                <Section key={type} title={title} aside={`한 달 평균 ${won(sum(type))}원`}>
                  <ul className="divide-y border-y">
                    {rules.map(({ r, next }) => (
                      <li key={r.id} className={cn("flex items-center gap-1", !next && "text-muted-foreground")}>
                        <button type="button" onClick={() => setEditing(r)} className="flex min-w-0 flex-1 items-center gap-3 rounded-md px-2 py-2.5 text-left text-sm outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring">
                          <TxIcon tx={r} className="text-muted-foreground" />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate font-medium">{r.payee || "이름 없음"}</span>
                            <span className="block truncate text-xs text-muted-foreground">
                              {next && <span className="@md/main:hidden">{shortDate(next)}, </span>}
                              {describeRule(r)}, {r.endDate === null ? "계속 반복" : `${fullDate(r.endDate, now)}까지`}, {accounts.get(r.accountId ?? "")?.name ?? "계좌 없음"}
                              {r.type === "transfer" && ` → ${accounts.get(r.toAccountId ?? "")?.name ?? "계좌 없음"}`}
                            </span>
                          </span>
                          <span className="shrink-0 text-xs text-muted-foreground tabular-nums @max-md/main:hidden">
                            {next ? `${shortDate(next)}, ${daysBetween(now, next)}일 뒤` : r.active ? "끝남" : "멈춤"}
                          </span>
                          <span className={cn("w-28 @max-md/main:w-auto shrink-0 text-right tabular-nums", type === "income" && next && "text-positive")}>{r.variesFrom && <span className="text-muted-foreground">약 </span>}{type === "income" ? signed(r.amount) : won(r.amount)}</span>
                        </button>
                        <Hint label={r.active ? "잠시 멈추기" : "다시 시작"}>
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            className="text-muted-foreground"
                            aria-label={r.active ? "잠시 멈추기" : "다시 시작"}
                            // 다시 시작할 때 멈춰 있던 동안의 내역을 한꺼번에 만들지 않는다.
                            onClick={() => save("recurring", { ...r, active: !r.active, postedThrough: r.active ? r.postedThrough : now })}
                          >
                            {r.active ? <Pause /> : <Play />}
                          </Button>
                        </Hint>
                      </li>
                    ))}
                  </ul>
                </Section>
              );
            })}
          </div>
        )}
      </Body>
      <Dialog open={editing !== null} onOpenChange={(open) => !open && setEditing(null)}>
        <DialogContent className="max-w-xl" aria-describedby={undefined} onInteractOutside={(e) => e.preventDefault()}>
          {editing && <RecurringForm rule={editing === "new" ? undefined : editing} onClose={() => setEditing(null)} />}
        </DialogContent>
      </Dialog>
    </>
  );
}

/** n번째로 기록하는 날 */
const nthDate = (rule: Recurring, n: number) => occurrences({ ...rule, endDate: null }, null, dateIn(addMonths(monthOf(rule.startDate), n * rule.every * (rule.freq === "year" ? 12 : 1)), 31))[n - 1];

function RecurringForm({ rule, onClose }: { rule?: Recurring; onClose: () => void }) {
  const { data, now, save, remove } = useLedger();
  const recent = rule ? confirmedAmounts(data.transactions, rule.id) : [];
  const average = recent.length ? Math.round(recent.reduce((s, n) => s + n, 0) / recent.length / 100) * 100 : null;
  const [row, setRow] = useState<Recurring>(
    () =>
      rule ?? {
        id: crypto.randomUUID(), type: "expense", amount: 0, accountId: null, toAccountId: null, categoryId: null, payee: "", memo: "",
        freq: "month", every: 1, startDate: now, endDate: null, postedThrough: null, active: true, variesFrom: null,
      },
  );
  const [tried, setTried] = useState(false);
  const set = (patch: Partial<Recurring>) => setRow((r) => ({ ...r, ...patch }));
  const problem = !row.payee.trim()
    ? "이름을 입력하세요."
    : row.amount <= 0
      ? "금액을 입력하세요."
      : !row.accountId || (row.type === "transfer" && !row.toAccountId)
        ? "계좌를 고르세요."
        : row.type === "transfer" && row.accountId === row.toAccountId
          ? "보내는 계좌와 받는 계좌가 같습니다."
          : null;
  const backlog = row.active ? occurrences(row, row.postedThrough, now).length : 0;

  const submit = async () => {
    setTried(true);
    if (problem) return;
    const clean = { ...row, variesFrom: row.variesFrom && (rule ? row.variesFrom : row.startDate), payee: row.payee.trim(), toAccountId: row.type === "transfer" ? row.toAccountId : null, categoryId: row.type === "transfer" ? null : row.categoryId };
    if (await save("recurring", clean)) onClose();
  };
  const del = async (rule: Recurring) => {
    if (!(await remove("recurring", rule.id))) return;
    onClose();
    toast("고정 내역을 삭제했습니다.", { action: { label: "되돌리기", onClick: () => void save("recurring", rule) } });
  };

  return (
    <form
      className="flex min-w-0 flex-col gap-4"
      onKeyDown={ignoreComposingEnter}
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <DialogTitle>{rule ? "고정 내역 고치기" : "고정 내역 추가"}</DialogTitle>
      <Tabs value={row.type} onValueChange={(v) => set({ type: v as Recurring["type"], categoryId: null })}>
        <TabsList className="w-full">
          <TabsTrigger value="expense" className="flex-1">지출</TabsTrigger>
          <TabsTrigger value="income" className="flex-1">수입</TabsTrigger>
          <TabsTrigger value="transfer" className="flex-1">이체</TabsTrigger>
        </TabsList>
      </Tabs>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="이름" htmlFor="rc-name">
          <Input id="rc-name" autoFocus autoComplete="off" value={row.payee} onChange={(e) => set({ payee: e.target.value })} placeholder="넷플릭스, 월세" />
        </Field>
        <Field label={row.variesFrom ? "예상 금액" : "금액"} htmlFor="rc-amount">
          <MoneyInput id="rc-amount" value={row.amount || null} onChange={(v) => set({ amount: v ?? 0 })} />
        </Field>
        <Field label={row.type === "transfer" ? "보내는 계좌" : row.type === "income" ? "받는 계좌" : "계좌나 카드"} htmlFor="rc-account">
          <AccountSelect id="rc-account" value={row.accountId} onChange={(accountId) => set({ accountId })} filter={row.type === "expense" ? undefined : (a) => a.kind !== "debit"} />
        </Field>
        {row.type === "transfer" && (
          <Field label="받는 계좌" htmlFor="rc-to">
            <AccountSelect id="rc-to" value={row.toAccountId} onChange={(toAccountId) => set({ toAccountId })} filter={(a) => a.kind !== "debit"} />
          </Field>
        )}
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Field label="간격" htmlFor="rc-every">
          <Input id="rc-every" type="number" min={1} max={60} value={row.every} onChange={(e) => set({ every: Math.max(1, Math.min(60, Math.trunc(Number(e.target.value)) || 1)) })} />
        </Field>
        <Field label="단위" htmlFor="rc-freq">
          <Select value={row.freq} onValueChange={(v) => set({ freq: v as Freq })}>
            <SelectTrigger id="rc-freq">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {(["week", "month", "year"] as const).map((f) => (
                <SelectItem key={f} value={f}>
                  {UNIT[f]}마다
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Field label="첫 날짜" htmlFor="rc-start" className="max-sm:col-span-2">
          <DatePicker
            className="touch:h-10"
            id="rc-start"
            label="첫 날짜"
            value={row.startDate}
            onChange={(startDate) => set({ startDate })}
            presets={[
              { label: "오늘", pick: () => set({ startDate: now }) },
              { label: "내일", pick: () => set({ startDate: addDays(now, 1) }) },
              { label: "다음 달 1일", pick: () => set({ startDate: dateIn(addMonths(monthOf(now), 1), 1) }) },
            ]}
          />
        </Field>
        <div className="col-span-2 flex flex-col gap-1.5 sm:col-span-3">
          <label className="flex w-fit items-center gap-2 text-sm">
            <Checkbox checked={row.endDate === null} onCheckedChange={(v) => set({ endDate: v === true ? null : (nthDate(row, 12) ?? addDays(row.startDate, 365)) })} /> 계속 반복
          </label>
          {row.endDate !== null && (
            <Field label="끝나는 날" htmlFor="rc-end" className="mt-1.5 sm:w-1/2">
              <DatePicker
                className="touch:h-10"
                id="rc-end"
                label="끝나는 날"
                min={row.startDate}
                value={row.endDate}
                onChange={(endDate) => set({ endDate })}
                presets={[3, 6, 12, 24].map((n) => ({ label: `${n}번`, pick: () => set({ endDate: nthDate(row, n) }) }))}
              />
            </Field>
          )}
        </div>
      </div>
      <p className="-mt-2 text-xs text-muted-foreground">
        {describeRule(row)}에 {row.endDate === null ? "계속" : `${fullDate(row.endDate, now)}까지 ${occurrences(row, null, row.endDate).length}번`} 기록합니다.
        {backlog > 0 && ` 저장하면 오늘까지의 ${backlog}건을 바로 기록합니다.`}
      </p>
      <div className="flex flex-col gap-1.5">
        <label className="flex w-fit items-center gap-2 text-sm">
          <Checkbox checked={row.variesFrom !== null} onCheckedChange={(v) => set({ variesFrom: v === true ? (rule?.variesFrom ?? (rule ? now : row.startDate)) : null })} /> 금액이 매번 달라요
        </label>
        {row.variesFrom !== null && (
          <p className="text-xs text-muted-foreground">
            가스비, 전기료처럼 날짜는 일정하고 금액만 바뀔 때 씁니다. 날짜가 되면 예상 금액으로 먼저 기록하고, 요약 화면에서 실제 금액을 물어봅니다. 미용비처럼 날짜도 들쭉날쭉하면 분류별 예산이 더 맞습니다.
          </p>
        )}
        {row.variesFrom !== null && average !== null && average !== row.amount && (
          <Button type="button" variant="outline" size="xs" className="self-start touch:h-9" onClick={() => set({ amount: average })}>
            최근 {recent.length}번 평균 {won(average)}원으로 바꾸기
          </Button>
        )}
      </div>
      {row.type !== "transfer" && (
        <Field label="분류">
          <CategoryPicker kind={row.type} value={row.categoryId} onChange={(categoryId) => set({ categoryId })} />
        </Field>
      )}
      <div className="flex items-center gap-2 border-t pt-4 max-md:sticky max-md:-bottom-5 max-md:z-10 max-md:-mx-5 max-md:-mb-5 max-md:bg-popover max-md:px-5 max-md:py-3">
        {rule && (
          <Button type="button" variant="ghost" size="sm" className="text-destructive" onClick={() => void del(rule)}>
            <Trash2 /> 삭제
          </Button>
        )}
        <p role="alert" className="flex-1 text-right text-sm text-destructive">
          {tried && problem}
        </p>
        <Button type="submit" size="sm">
          저장
        </Button>
      </div>
    </form>
  );
}
