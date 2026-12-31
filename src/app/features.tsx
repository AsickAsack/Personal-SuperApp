import { CalendarDays, KanbanSquare, NotebookPen, WalletCards, type LucideIcon } from "lucide-react";
import { lazy, type ComponentType } from "react";
import type { FeatureId } from "./router";
import { ComingSoon } from "./ComingSoon";

export interface Feature {
  id: FeatureId;
  label: string;
  icon: LucideIcon;
  /** 본문 화면. 기능 안의 메뉴는 화면에서 <SidebarPanel>로 넣는다. */
  Page: ComponentType;
}

const NotesPage = lazy(() => import("@/features/notes/NotesPage").then((m) => ({ default: m.NotesPage })));
const CalendarPage = lazy(() => import("@/features/calendar/CalendarPage").then((m) => ({ default: m.CalendarPage })));
const ProjectsPage = lazy(() => import("@/features/projects/ProjectsPage").then((m) => ({ default: m.ProjectsPage })));

export const FEATURES: Feature[] = [
  { id: "notes", label: "메모", icon: NotebookPen, Page: NotesPage },
  { id: "calendar", label: "캘린더", icon: CalendarDays, Page: CalendarPage },
  { id: "projects", label: "프로젝트", icon: KanbanSquare, Page: ProjectsPage },
  { id: "ledger", label: "가계부", icon: WalletCards, Page: () => <ComingSoon title="가계부" /> },
];
