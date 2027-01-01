import { CreditCard, Ellipsis, Settings2 } from "lucide-react";
import { useMemo, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { useRepos } from "@/app/context";
import { PageHeader } from "@/app/PageHeader";
import { Collapse, Exit } from "@/components/motion";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { cardAlertSource } from "@/data/cardAlerts";
import type { Tx } from "@/data/ledger";
import { type AlertItem, learn, masked, suggest, type Suggestion, waiting } from "./alerts";
import { AlertSetup, AlertSetupDialog, HiddenAlert, isReady, useAlertStatus } from "./AlertSetup";
import { emptyTx, stableId } from "./autopost";
import { isCredit } from "./calc";
import { ConfirmAmounts } from "./ConfirmAmounts";
import { shortDate } from "./dates";
import { won } from "@/lib/money";
import { CategoryIcon, TxIcon } from "./icons";
import { AccountSelect, Body, Empty, Section, TxAmount } from "./parts";
import { useLedger } from "./store";
import { CategoryPicker } from "./TxDialog";
import { useAlertItems } from "./useAlertItems";

const ids = (item: AlertItem) => item.alerts.map((a) => a.id);
const timeOf = (item: AlertItem) => new Date(item.alerts[0].postedAt).toLocaleTimeString("ko-KR", { hour: "numeric", minute: "2-digit" });

/** 저장하기 전에 사람이 봐야 하는 것을 한곳에 모은다. */
export function ReviewView() {
  const { inbox } = useRepos();
  const { data, accounts, pending, save, remove, editTx } = useLedger();
  const items = useAlertItems();
  const [status, setStatus] = useAlertStatus(cardAlertSource);
  const [setup, setSetup] = useState(false);
  /** 저장하기 전에 이 화면에서 고친 것 */
  const [edits, setEdits] = useState<Record<string, Partial<Tx>>>({});

  const learned = useMemo(() => learn(items, data.transactions), [items, data.transactions]);
  const list = useMemo(
    () =>
      waiting(items).map((item) => {
        const suggestion = suggest(item, data, learned);
        const draft = { ...suggestion.draft, ...edits[item.id] };
        // 할부는 신용카드에만 있다. 계좌를 골라 주면 알림에 적힌 개월 수를 살린다.
        if (edits[item.id]?.accountId) draft.installments = isCredit(accounts.get(draft.accountId!)) ? item.reading!.installments : 1;
        return { item, ...suggestion, draft };
      }),
    [items, data, learned, edits, accounts],
  );
  const unread = items.filter((i) => i.state === "unread").reverse();
  const passed = items.filter((i) => i.state === "skipped" || i.state === "canceled" || i.state === "notice").reverse().slice(0, 30);

  const finish = (item: AlertItem, txId: string) => inbox.setState(ids(item), "done", txId);
  const record = async (chosen: { item: AlertItem; draft: Suggestion["draft"] }[]) => {
    // id를 알림에서 만들어, 두 번 누르거나 도중에 꺼져도 한 건만 남는다.
    const rows = await Promise.all(chosen.map(async ({ item, draft }): Promise<Tx> => ({ ...emptyTx(), ...draft, id: await stableId(`alert:${item.id}`) })));
    if (!(await save("transactions", ...rows))) return;
    await Promise.all(chosen.map(({ item }, i) => finish(item, rows[i].id)));
    toast.success(rows.length === 1 ? `${rows[0].payee || "내역"} ${won(Math.abs(rows[0].amount))}원을 기록했습니다.` : `${rows.length}건을 기록했습니다.`, {
      action: {
        label: "되돌리기",
        onClick: () => void Promise.all(chosen.map(async ({ item }, i) => (await remove("transactions", rows[i].id)) && inbox.setState(ids(item), "new"))),
      },
    });
  };
  const open = (item: AlertItem, draft: Partial<Tx>) => editTx(draft, (tx) => void finish(item, tx.id));
  const skip = async (item: AlertItem) => {
    await inbox.setState(ids(item), "skipped");
    toast("적지 않고 넘겼습니다.", { action: { label: "되돌리기", onClick: () => void inbox.setState(ids(item), "new") } });
  };
  const copy = (item: AlertItem) =>
    navigator.clipboard.writeText(item.alerts.map(masked).join("\n\n")).then(
      () => toast("숫자와 이름을 가리고 복사했습니다."),
      () => toast.error("복사하지 못했습니다."),
    );

  const sure = list.filter((l) => l.draft.accountId && l.draft.categoryId && !l.duplicate);
  return (
    <>
      <PageHeader
        title="확인할 내역"
        actions={
          <div className="flex gap-1.5">
            {cardAlertSource && status && isReady(status) && (
              <Button variant="ghost" size="sm" aria-label="카드 알림 설정" onClick={() => setSetup(true)}>
                <Settings2 /> <span className="@max-md/main:hidden">카드 알림 설정</span>
              </Button>
            )}
            {sure.length > 1 && (
              <Button size="sm" onClick={() => void record(sure)}>
                {sure.length}건 모두 저장
              </Button>
            )}
          </div>
        }
      />
      <Body className="flex max-w-2xl flex-col gap-8">
        {cardAlertSource && status && <HiddenAlert source={cardAlertSource} status={status} onChange={setStatus} />}
        <ConfirmAmounts />
        {cardAlertSource && status && !isReady(status) && (
          <Section title="카드 알림으로 자동 기록하기">
            <p className="mb-4 text-sm text-muted-foreground">카드를 쓰면 결제 알림이 여기에 쌓입니다. 분류만 확인하고 저장하세요. 고른 앱의 결제 알림만 읽고, 알림 원문은 이 폰 밖으로 나가지 않습니다.</p>
            <AlertSetup source={cardAlertSource} status={status} onChange={setStatus} />
          </Section>
        )}
        {list.length > 0 ? (
          <Section title="결제 알림" aside={<span className="tabular-nums">{list.length}건</span>}>
            <ul className="divide-y border-y">
              {list.map(({ item, draft, duplicate }) => (
                <Row
                  key={item.id}
                  item={item}
                  draft={draft}
                  duplicate={duplicate}
                  onChange={(patch) => setEdits((e) => ({ ...e, [item.id]: { ...e[item.id], ...patch } }))}
                  onSave={() => record([{ item, draft }])}
                  onLink={() => finish(item, duplicate!.id)}
                  onEdit={() => open(item, draft)}
                  onSkip={() => skip(item)}
                  onCopy={() => copy(item)}
                  onSeparate={() => inbox.separate(ids(item))}
                />
              ))}
            </ul>
          </Section>
        ) : (
          (cardAlertSource ? status && isReady(status) : pending.size === 0) && (
            <Empty>{cardAlertSource ? "확인할 결제가 없습니다. 카드를 쓰면 여기에 나타납니다." : "카드 결제 알림은 안드로이드 폰의 Dovle에서 읽습니다. 폰에서 저장한 내역은 동기화하면 여기에서도 보입니다."}</Empty>
          )
        )}
        {unread.length > 0 && (
          <Section title="읽지 못한 알림">
            <ul className="divide-y border-y">
              {unread.map((item) => (
                <Original key={item.id} item={item}>
                  <Button variant="outline" size="sm" onClick={() => open(item, {})}>직접 적기</Button>
                  <Button variant="ghost" size="sm" onClick={() => void skip(item)}>넘기기</Button>
                  <Button variant="ghost" size="sm" onClick={() => void copy(item)}>가려서 복사</Button>
                </Original>
              ))}
            </ul>
          </Section>
        )}
        {passed.length > 0 && <Passed items={passed} onEdit={(item) => open(item, item.reading ? suggest(item, data, learned).draft : {})} />}
      </Body>
      <Exit>{setup && cardAlertSource && status && <AlertSetupDialog source={cardAlertSource} status={status} onChange={setStatus} onClose={() => setSetup(false)} />}</Exit>
    </>
  );
}

function Row(props: {
  item: AlertItem;
  draft: Suggestion["draft"];
  duplicate?: Tx;
  onChange: (patch: Partial<Tx>) => void;
  onSave: () => void;
  onLink: () => void;
  onEdit: () => void;
  onSkip: () => void;
  onCopy: () => void;
  onSeparate: () => void;
}) {
  const { item, draft, duplicate } = props;
  const { categories, accounts } = useLedger();
  const [picking, setPicking] = useState(false);
  const [original, setOriginal] = useState(false);
  const category = categories.get(draft.categoryId ?? "");
  const kind = draft.type === "income" ? "income" : "expense";
  const shown: Tx = { ...emptyTx(), id: item.id, ...draft };
  return (
    <li className="py-3">
      <div className="flex items-start gap-3">
        {draft.type === "transfer" || category ? <TxIcon tx={draft} className="mt-0.5 text-muted-foreground" /> : <CreditCard className="mt-0.5 size-4 shrink-0 text-muted-foreground" />}
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium">{draft.payee || "내용 없음"}</p>
          <p className="text-xs text-muted-foreground">
            {[`${shortDate(draft.date)} ${timeOf(item)}`, draft.amount < 0 && "결제 취소", draft.type === "transfer" && `${accounts.get(draft.toAccountId!)?.name} 대금`, draft.installments > 1 && `${draft.installments}개월`, item.reading!.label]
              .filter(Boolean)
              .join(", ")}
          </p>
        </div>
        <TxAmount tx={shown} className="shrink-0 text-base font-semibold" />
      </div>
      {duplicate && (
        <p className="mt-2 flex flex-wrap items-center gap-x-2 text-sm text-muted-foreground">
          {shortDate(duplicate.date)}에 적은 {duplicate.payee || "내역"}과 같아 보입니다.
          <Button variant="outline" size="sm" onClick={props.onLink}>이미 적었음</Button>
        </p>
      )}
      <div className="mt-2 flex items-center gap-2">
        {draft.type !== "transfer" && (
          <Button variant="outline" size="sm" aria-expanded={picking} className="min-w-0 shrink" onClick={() => setPicking(!picking)}>
            {category && <CategoryIcon id={category.id} />}
            <span className="truncate">{category?.name ?? "분류 고르기"}</span>
          </Button>
        )}
        <AccountSelect
          value={draft.accountId}
          onChange={(accountId) => props.onChange({ accountId })}
          placeholder="계좌나 카드"
          className="w-auto min-w-0 flex-1 touch:min-h-9 @md/main:max-w-44"
        />
        <Button size="sm" className="ml-auto" disabled={!draft.accountId} onClick={props.onSave}>저장</Button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon-sm" aria-label="더 보기"><Ellipsis /></Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={props.onEdit}>자세히 고치기</DropdownMenuItem>
            <DropdownMenuItem onSelect={props.onSkip}>적지 않고 넘기기</DropdownMenuItem>
            {item.alerts.length > 1 && <DropdownMenuItem onSelect={props.onSeparate}>알림 {item.alerts.length}개를 따로 적기</DropdownMenuItem>}
            <DropdownMenuItem onSelect={() => setOriginal(!original)}>{original ? "알림 원문 닫기" : "알림 원문 보기"}</DropdownMenuItem>
            <DropdownMenuItem onSelect={props.onCopy}>숫자와 이름을 가려서 복사</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      <Collapse open={picking}>
        <div className="pt-3">
          <CategoryPicker kind={kind} value={draft.categoryId} onChange={(categoryId) => props.onChange({ categoryId })} />
        </div>
      </Collapse>
      <Collapse open={original}>
        <div className="flex flex-col gap-2 pt-3">{item.alerts.map((a) => <Text key={a.id} app={a.appName} text={a.text || a.title} />)}</div>
      </Collapse>
    </li>
  );
}

function Text({ app, text }: { app: string; text: string }) {
  const { locked } = useLedger();
  return (
    <p className="rounded-md bg-muted px-3 py-2 text-xs break-words whitespace-pre-wrap text-muted-foreground">
      <b className="font-medium text-foreground">{app}</b>
      {"\n"}
      {locked ? text.replace(/(잔액|잔고)[^\d\n]*[\d,]+/g, "$1 가림") : text}
    </p>
  );
}

function Original({ item, children }: { item: AlertItem; children: ReactNode }) {
  return (
    <li className="flex flex-col gap-2 py-3">
      {item.alerts.map((a) => (
        <Text key={a.id} app={`${a.appName}, ${shortDate(new Date(a.postedAt).toLocaleDateString("sv"))} ${timeOf(item)}`} text={[a.title !== a.appName && a.title, a.text].filter(Boolean).join("\n")} />
      ))}
      <div className="flex flex-wrap gap-2">{children}</div>
    </li>
  );
}

const WHY = { skipped: "넘김", canceled: "결제하고 취소함", notice: "결제가 아닌 안내" } as const;

/** 저절로 걸러 낸 것도 볼 수 있어야 잘못 거른 것을 되살린다. */
function Passed({ items, onEdit }: { items: AlertItem[]; onEdit: (item: AlertItem) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <Section title="적지 않은 알림" aside={<Button variant="ghost" size="sm" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? "접기" : `${items.length}건 보기`}</Button>}>
      <Collapse open={open}>
        <ul className="divide-y border-y">
          {items.map((item) => (
            <Original key={item.id} item={item}>
              <span className="self-center text-xs text-muted-foreground">{WHY[item.state as keyof typeof WHY]}</span>
              <Button variant="outline" size="sm" onClick={() => onEdit(item)}>내역으로 적기</Button>
            </Original>
          ))}
        </ul>
      </Collapse>
    </Section>
  );
}
