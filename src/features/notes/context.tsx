import { createContext, use } from "react";
import type { NoteTree } from "./tree";

/** 편집기 안의 블록(하위 페이지, 페이지 링크)도 최신 제목과 아이콘을 읽을 수 있게 한다. */
export const NoteTreeContext = createContext<NoteTree | undefined>(undefined);
export const useTreeContext = () => use(NoteTreeContext);
