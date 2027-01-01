import { createContext, use } from "react";
import type { Repositories } from "@/data";
import type { Space } from "@/data/spaces";
import type { Appearance } from "./theme/useAppearance";

export interface AppContextValue {
  /** 지금 공간의 저장소 */
  repos: Repositories;
  spaces: Space[];
  /** 지금 공간 */
  space: Space;
  /** 지금 화면의 밝기 */
  theme: "light" | "dark";
  /** 밝기와 캐릭터 테마의 설정 */
  appearance: Appearance;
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
