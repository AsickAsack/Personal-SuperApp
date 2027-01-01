import { createContext, use } from "react";
import type { Repositories } from "@/data";

export interface AppContextValue {
  repos: Repositories;
  theme: "light" | "dark";
  sidebarOpen: boolean;
  toggleSidebar: () => void;
  /** 사이드바에서 기능별 메뉴가 들어갈 자리 (SidebarPanel이 쓴다) */
  panelSlot: HTMLElement | null;
}

export const AppContext = createContext<AppContextValue | null>(null);

export function useApp() {
  const value = use(AppContext);
  if (!value) throw new Error("AppContext가 없습니다.");
  return value;
}

export const useRepos = () => useApp().repos;
