import type { ProjectData } from "@/data/projects";
import type { Filter, ProjectIndex } from "./model";
import type { ProjectActions } from "./useProject";

export interface ProjectViewProps {
  data: ProjectData;
  index: ProjectIndex;
  actions: ProjectActions;
  filter: Filter;
  openId?: string;
  onOpen: (itemId: string) => void;
  /** 라벨 편집 창을 연다. "status" 또는 열 id */
  onEditLabels: (target: string) => void;
}
