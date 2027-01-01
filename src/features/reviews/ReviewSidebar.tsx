import { SidebarHeading, SidebarItem, SidebarPanel } from "@/app/Sidebar";
import { openSection, SECTIONS, type SectionId } from "./sections";

/** 왼쪽의 종류 목록과, 지금 종류 안의 분류별 개수 */
export function ReviewSidebar({ section, label, counts, selected, onSelect }: { section: SectionId; label: string; counts: [name: string, count: number][]; selected: string | null; onSelect: (name: string) => void }) {
  return (
    <SidebarPanel>
      <div className="flex min-h-0 flex-1 flex-col gap-px overflow-y-auto">
        {SECTIONS.map(({ id, label, icon: Icon }) => (
          <SidebarItem key={id} active={section === id} onClick={() => openSection(id)}>
            <Icon className="text-muted-foreground" />
            {label}
          </SidebarItem>
        ))}
        {counts.length > 0 && (
          <div role="group" aria-label={label} className="mt-4 flex flex-col gap-px">
            <SidebarHeading>{label}</SidebarHeading>
            {counts.map(([name, count]) => (
              <SidebarItem key={name} active={selected === name} onClick={() => onSelect(name)}>
                <span className="min-w-0 flex-1 truncate">{name}</span>
                <span className="text-xs text-muted-foreground tabular-nums">{count}</span>
              </SidebarItem>
            ))}
          </div>
        )}
      </div>
    </SidebarPanel>
  );
}
