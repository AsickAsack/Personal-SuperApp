import type { ReactNode } from "react";
import type { Repositories } from "@/data";

export interface SearchResult {
  id: string;
  title: string;
  /** 찾은 부분의 앞뒤 글 */
  snippet?: string;
  /** 오른쪽에 작게 보이는 정보(날짜 등) */
  meta?: string;
  icon: ReactNode;
  open: () => void;
}

/** 기능마다 하나씩 만들어 features.tsx의 search에 넣으면 전체 검색(⌘/Ctrl+K)에 나온다. 빈 검색어면 최근 항목을 돌려준다. */
export type SearchProvider = (query: string, repos: Repositories) => Promise<SearchResult[]>;
