import { WalletCards } from "lucide-react";
import { navigate } from "@/app/router";
import type { SearchProvider } from "@/app/search";
import { shortDate } from "./dates";
import { won } from "@/lib/money";

export const searchLedger: SearchProvider = async (query, { ledger }) =>
  (await ledger.searchTransactions(query, 20)).map((t) => ({
    id: t.id,
    title: `${t.payee || "내용 없음"} ${t.type === "income" ? "+" : ""}${won(t.amount)}원`,
    snippet: t.memo,
    meta: `${t.date.slice(0, 4)}년 ${shortDate(t.date)}`,
    icon: <WalletCards />,
    open: () => navigate("ledger", "tx", t.id),
  }));
