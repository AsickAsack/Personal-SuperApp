import { createContext, use, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { useRepos } from "@/app/context";
import { PageHeader } from "@/app/PageHeader";
import type { Account, Category, LedgerData, LedgerRows, LedgerTable, Tx } from "@/data/ledger";
import { useRemembered } from "@/lib/useRemembered";
import { autopost } from "./autopost";
import { balancesAt, byId, needsConfirm } from "./calc";
import { monthOf, today } from "./dates";

export interface Filter {
  query: string;
  type: Tx["type"] | null;
  accountId: string | null;
  /** 상위 분류를 고르면 하위 분류도 포함한다. "none"은 미분류 */
  categoryId: string | null;
  allMonths: boolean;
}
export const NO_FILTER: Filter = { query: "", type: null, accountId: null, categoryId: null, allMonths: false };

/** 내역 입력 창에 미리 채울 값. id가 있으면 고치기 */
export type TxDraft = Partial<Tx>;

interface Ledger {
  data: LedgerData;
  accounts: Map<string, Account>;
  categories: Map<string, Category>;
  balances: Map<string, number>;
  /** 예상 금액으로 기록해 두어 실제 금액을 확인해야 하는 내역의 id */
  pending: Set<string>;
  now: string;
  month: string;
  setMonth: (month: string) => void;
  filter: Filter;
  setFilter: (filter: Filter) => void;
  save: <T extends LedgerTable>(table: T, ...rows: LedgerRows[T][]) => Promise<boolean>;
  remove: (table: LedgerTable, id: string) => Promise<boolean>;
  /** 자산 금액을 가려야 하는지. 비밀번호가 없으면 언제나 false */
  locked: boolean;
  setOpenedLock: (stored: string) => void;
  /** onSaved는 이 내용을 저장했을 때 한 번 부른다. */
  editTx: (draft: TxDraft, onSaved?: (tx: Tx) => void) => void;
  draft: TxDraft | null;
  savedTx: (tx: Tx) => void;
  /** 닫으면서 저장할 때 부를 것을 돌려준다. 이어 쓸 때 editTx에 다시 넘긴다. */
  closeTx: () => ((tx: Tx) => void) | undefined;
}

/** 이번에 앱을 켠 뒤로 푼 비밀번호. 다른 화면에 다녀와도 열려 있고, 앱을 끄면 메모리와 함께 사라져 다시 잠긴다. */
let openedLock = "";

const LedgerContext = createContext<Ledger | null>(null);

export function useLedger() {
  const value = use(LedgerContext);
  if (!value) throw new Error("LedgerProvider가 없습니다.");
  return value;
}

export function LedgerProvider({ children }: { children: ReactNode }) {
  const { ledger: repo, sync } = useRepos();
  const [data, setData] = useRemembered<LedgerData | undefined>(repo, "data", undefined);
  const [error, setError] = useState<unknown>();
  const [now, setNow] = useState(today);
  const [month, setMonth] = useState(() => monthOf(today()));
  const [filter, setFilter] = useState(NO_FILTER);
  const [draft, setDraft] = useState<TxDraft | null>(null);
  const onSaved = useRef<((tx: Tx) => void) | undefined>(undefined);

  const [opened, setOpened] = useState(openedLock);
  const setLock = useCallback((stored: string) => setOpened((openedLock = stored)), []);

  const reload = useCallback(
    async (date: string) => {
      const loaded = await repo.load();
      setData((await autopost(repo, loaded, date)) ? await repo.load() : loaded);
    },
    [repo],
  );
  useEffect(() => {
    reload(now).catch((e) => {
      console.error(e);
      setError(e);
    });
  }, [reload, now]);

  useEffect(
    () => sync.onRemoteChange((changes) => {
      if ([...changes.keys()].some((table) => table.startsWith("ledger_"))) void reload(today());
    }),
    [sync, reload],
  );

  // 앱을 켜 둔 채 날이 바뀌면 반복 내역을 다시 확인한다.
  useEffect(() => {
    const check = () => setNow(today());
    const timer = window.setInterval(check, 60_000);
    document.addEventListener("visibilitychange", check);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
    };
  }, []);

  const save = useCallback<Ledger["save"]>(
    async (table, ...rows) => {
      try {
        for (const row of rows) await repo.save(table, row);
        const ids = new Set(rows.map((r) => r.id));
        setData((d) => d && { ...d, [table]: [...d[table].filter((r) => !ids.has(r.id)), ...rows] });
        // 새 규칙이나 카드 설정에 따라 이미 지난 날짜의 내역이 생길 수 있다.
        if (table === "recurring" || table === "accounts") await reload(today());
        return true;
      } catch (e) {
        console.error(e);
        toast.error("저장하지 못했습니다.", { description: String(e) });
        return false;
      }
    },
    [repo, reload],
  );

  const remove = useCallback<Ledger["remove"]>(
    async (table, id) => {
      try {
        await repo.remove(table, id);
        setData((d) => d && { ...d, [table]: d[table].filter((r) => r.id !== id) });
        return true;
      } catch (e) {
        console.error(e);
        toast.error("삭제하지 못했습니다.", { description: String(e) });
        return false;
      }
    },
    [repo],
  );

  const value = useMemo<Ledger | null>(
    () =>
      data
        ? {
            data,
            accounts: byId(data.accounts),
            categories: byId(data.categories),
            balances: balancesAt(data, now),
            pending: pendingIds(data),
            locked: (data.lock[0]?.stored ?? "") !== "" && data.lock[0].stored !== opened,
            setOpenedLock: setLock,
            now, month, setMonth, filter, setFilter, save, remove, draft,
            editTx: (next, then) => {
              onSaved.current = then;
              setDraft(next);
            },
            savedTx: (tx) => {
              onSaved.current?.(tx);
              onSaved.current = undefined;
            },
            closeTx: () => {
              const then = onSaved.current;
              onSaved.current = undefined;
              setDraft(null);
              return then;
            },
          }
        : null,
    [data, now, month, filter, save, remove, draft, opened, setLock],
  );

  if (error) return <p className="p-6 text-sm">가계부를 불러오지 못했습니다. {String(error)}</p>;
  return value ? <LedgerContext value={value}>{children}</LedgerContext> : <PageHeader title="가계부" />;
}

function pendingIds(data: LedgerData) {
  const rules = byId(data.recurring);
  return new Set(data.transactions.filter((t) => t.recurringId && needsConfirm(t, rules.get(t.recurringId))).map((t) => t.id));
}

/** 정렬 순서대로, 숨기지 않은 계좌 */
export const visibleAccounts = (data: LedgerData) =>
  data.accounts.filter((a) => !a.archived).sort((a, b) => a.sort - b.sort || a.name.localeCompare(b.name));

export const sortedCategories = (data: LedgerData, kind: Category["kind"], parentId: string | null = null) =>
  data.categories.filter((c) => c.kind === kind && c.parentId === parentId).sort((a, b) => a.sort - b.sort || a.name.localeCompare(b.name));
