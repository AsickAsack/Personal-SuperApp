import { CalendarDays, KanbanSquare, NotebookPen, WalletCards, type LucideIcon } from "lucide-react";
import { lazy, type ComponentType } from "react";
import { searchLedger } from "@/features/ledger/search";
import { searchNotes } from "@/features/notes/search";
import type { FeatureId } from "./router";
import type { SearchProvider } from "./search";
import { ComingSoon } from "./ComingSoon";

export interface Feature {
  id: FeatureId;
  label: string;
  icon: LucideIcon;
  /** 본문 화면. 기능 안의 메뉴는 화면에서 <SidebarPanel>로 넣는다. */
  Page: ComponentType;
  /** 전체 검색에 결과를 넣는다. */
  search?: SearchProvider;
}

const NotesPage = lazy(() => import("@/features/notes/NotesPage").then((m) => ({ default: m.NotesPage })));
const LedgerPage = lazy(() => import("@/features/ledger/LedgerPage").then((m) => ({ default: m.LedgerPage })));

export const FEATURES: Feature[] = [
  { id: "notes", label: "메모", icon: NotebookPen, Page: NotesPage, search: searchNotes },
  { id: "calendar", label: "캘린더", icon: CalendarDays, Page: () => <ComingSoon title="캘린더" /> },
  { id: "projects", label: "프로젝트", icon: KanbanSquare, Page: () => <ComingSoon title="프로젝트" /> },
  { id: "ledger", label: "가계부", icon: WalletCards, Page: LedgerPage, search: searchLedger },
];
