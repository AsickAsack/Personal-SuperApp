import { CalendarDays, KanbanSquare, NotebookPen, Star, WalletCards, type LucideIcon } from "lucide-react";
import { lazy, type ComponentType } from "react";
import { searchEvents } from "@/features/calendar/search";
import { LedgerBadge } from "@/features/ledger/LedgerBadge";
import { searchLedger } from "@/features/ledger/search";
import { searchNotes } from "@/features/notes/search";
import { searchProjects } from "@/features/projects/search";
import { searchReviews } from "@/features/reviews/search";
import type { FeatureId } from "./router";
import type { SearchProvider } from "./search";

export interface Feature {
  id: FeatureId;
  label: string;
  icon: LucideIcon;
  /** 본문 화면. 기능 안의 메뉴는 화면에서 <SidebarPanel>로 넣는다. */
  Page: ComponentType;
  /** 전체 검색에 결과를 넣는다. */
  search?: SearchProvider;
  /** 공간과 상관없이 하나뿐인 기능. 검색 결과는 기본 공간이나 그 기능을 보고 있을 때만 나온다. */
  shared?: boolean;
  /** 주 메뉴의 아이콘에 얹는 표시 */
  Badge?: ComponentType;
}

const NotesPage = lazy(() => import("@/features/notes/NotesPage").then((m) => ({ default: m.NotesPage })));
const CalendarPage = lazy(() => import("@/features/calendar/CalendarPage").then((m) => ({ default: m.CalendarPage })));
const ProjectsPage = lazy(() => import("@/features/projects/ProjectsPage").then((m) => ({ default: m.ProjectsPage })));
const LedgerPage = lazy(() => import("@/features/ledger/LedgerPage").then((m) => ({ default: m.LedgerPage })));
const ReviewsPage = lazy(() => import("@/features/reviews/ReviewsPage").then((m) => ({ default: m.ReviewsPage })));

export const FEATURES: Feature[] = [
  { id: "notes", label: "메모", icon: NotebookPen, Page: NotesPage, search: searchNotes },
  { id: "calendar", label: "캘린더", icon: CalendarDays, Page: CalendarPage, search: searchEvents },
  { id: "projects", label: "프로젝트", icon: KanbanSquare, Page: ProjectsPage, search: searchProjects },
  { id: "ledger", label: "가계부", icon: WalletCards, Page: LedgerPage, search: searchLedger, shared: true, Badge: LedgerBadge },
  { id: "reviews", label: "리뷰", icon: Star, Page: ReviewsPage, search: searchReviews, shared: true },
];
