import { ChevronRight, MoreHorizontal, Plus, Send, Trash2, X } from "lucide-react";
import { Fragment, useCallback, useEffect, useRef, useState, type ComponentProps, type ReactNode } from "react";
import { toast } from "sonner";
import { useRepos } from "@/app/context";
import { useLeaving } from "@/components/motion";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import type { ItemUpdate, ProjectImage, ProjectItem } from "@/data/projects";
import { NoteIcon } from "@/features/notes/NoteIcon";
import type { NoteTree } from "@/features/notes/tree";
import { tagSolid } from "@/lib/tagColors";
import { cn } from "@/lib/utils";
import { DraftImages, ImageList, PickImages, useDraftImages, useImageDrop, useSaveImages } from "@/components/images";
import { CustomCell, PriorityCell, RangeCell, TextCell } from "./cells";
import { isOverdue } from "./model";
import { LinkNote } from "./NoteLinks";
import { AddItem, StatusCell } from "./TableView";
import type { ProjectViewProps } from "./view";

/** 작업 하나를 자세히 보고 고치는 오른쪽 패널 */
export function ItemPanel(props: ProjectViewProps & { item: ProjectItem; tree: NoteTree | undefined; onOpenDoc: (noteId: string) => void; onClose: () => void }) {
  const { item, data, index, actions, tree } = props;
  const leaving = useLeaving();
  const above = index.ancestors(item);
  const parent = above.at(-1);
  const links = data.notes.filter((n) => n.itemId === item.id);
  const { projects: repo } = useRepos();
  const images = useLoaded<ProjectImage[]>(() => repo.images(item.id), item.id) ?? [];
  const saveImages = useSaveImages();
  const addImages = (files: File[]) => void saveImages(files, (saved) => repo.addImages(data.project.id, item.id, saved));
  const drop = useImageDrop(addImages);
  const cellClass = "h-8 touch:h-10 justify-start rounded-md px-2 text-left hover:bg-accent/60";

  return (
    <aside
      aria-label="작업 상세"
      inert={leaving}
      onKeyDown={(e) => e.key === "Escape" && !e.defaultPrevented && props.onClose()}
      {...drop.handlers}
      className={cn(
        "flex w-105 shrink-0 flex-col border-l bg-background max-lg:absolute max-lg:inset-y-0 max-lg:right-0 max-lg:z-40 max-lg:shadow-xl max-md:w-full",
        leaving ? "animate-panel-out" : "animate-panel-in",
      )}
    >
      <header className="flex h-11 shrink-0 items-center gap-1 pr-2 pl-5 text-xs text-muted-foreground">
        {parent ? (
          <nav aria-label="상위 작업" className="flex min-w-0 items-center">
            {above.map((a, i) => (
              <Fragment key={a.id}>
                {i > 0 && <ChevronRight aria-hidden className="size-3 shrink-0" />}
                <button type="button" title={a.title} className="min-w-4 truncate rounded px-1 py-1 outline-none first:-ml-1 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring touch:py-2" onClick={() => props.onOpen(a.id)}>
                  {a.title || "제목 없음"}
                </button>
              </Fragment>
            ))}
            <ChevronRight aria-hidden className="size-3 shrink-0" />
          </nav>
        ) : (
          <Select value={item.groupId} onValueChange={(groupId) => actions.moveItem(item.id, null, { groupId })}>
            <SelectTrigger aria-label="묶음" className="-ml-2 h-7 w-auto max-w-52 border-none px-2 text-xs shadow-none">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {data.groups.map((g) => (
                <SelectItem key={g.id} value={g.id}>
                  <span className="flex items-center gap-1.5">
                    <span className="size-2 rounded-full" style={{ backgroundColor: tagSolid(g.color) }} />
                    {g.name}
                  </span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
        <span className="flex-1" />
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon-sm" aria-label="작업 메뉴">
              <MoreHorizontal />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem
              variant="destructive"
              onSelect={() => {
                actions.remove("item", item.id);
                if (parent) props.onOpen(parent.id);
                else props.onClose();
              }}
            >
              <Trash2 /> 작업 삭제
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <Button variant="ghost" size="icon-sm" aria-label="닫기" data-back onClick={props.onClose}>
          <X />
        </Button>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-8">
        <TitleArea key={item.id} value={item.title} onSave={(title) => actions.patch("item", item.id, { title })} />

        <dl className="mt-3 grid grid-cols-[6rem_1fr] items-center gap-y-0.5 text-sm">
          <Prop label="상태">
            <StatusCell {...props} item={item} className={cellClass} />
          </Prop>
          <Prop label="우선순위">
            <PriorityCell value={item.priority} onChange={(priority) => actions.patch("item", item.id, { priority })} empty="없음" className={cellClass} />
          </Prop>
          <Prop label="기간">
            <RangeCell item={item} overdue={isOverdue(item, index.isDone(item))} onChange={(v) => actions.patch("item", item.id, v)} empty={<span className="text-muted-foreground/60">없음</span>} className={cellClass} />
          </Prop>
          {data.columns.map((c) => (
            <Prop key={c.id} label={c.name}>
              <CustomCell
                column={c}
                value={data.values[`${item.id}:${c.id}`] ?? ""}
                onChange={(v) => actions.setValue(item.id, c.id, v)}
                onEditOptions={() => props.onEditLabels(c.id)}
                className={cellClass}
              />
            </Prop>
          ))}
        </dl>

        <Section title="설명">
          <WritingBox over={drop.over} images={<ImageList images={images} onRemove={repo.removeImage} onRestore={repo.restoreImage} />} tools={<PickImages label="설명에 사진 넣기" onPick={addImages} />}>
            <DescriptionArea key={item.id} value={item.description} onSave={(description) => actions.patch("item", item.id, { description })} />
          </WritingBox>
        </Section>

        <SubItems key={`subs:${item.id}`} {...props} />

        <Section
          title="연결한 메모"
          action={
            <LinkNote exclude={links.map((l) => l.noteId)} onPick={(id) => void actions.linkNote(item.id, id)}>
              {(open) => (
                <Button variant="ghost" size="icon-xs" aria-label="메모 연결" onClick={open}>
                  <Plus />
                </Button>
              )}
            </LinkNote>
          }
        >
          {links.length ? (
            links.map((l) => {
              const note = tree?.byId.get(l.noteId);
              return (
                <div key={l.id} className="group/note flex h-8 touch:h-10 items-center rounded-md hover:bg-accent/60">
                  <button type="button" onClick={() => props.onOpenDoc(l.noteId)} className="flex h-full min-w-0 flex-1 items-center gap-2 rounded-md px-1.5 text-left text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring">
                    <NoteIcon icon={note?.icon} />
                    <span className="truncate">{note?.title || "제목 없음"}</span>
                  </button>
                  <Button variant="ghost" size="icon-xs" aria-label="연결 끊기" title="연결 끊기" className="mr-1 text-muted-foreground opacity-0 group-hover/note:opacity-100 touch:opacity-100 focus-visible:opacity-100" onClick={() => actions.unlinkNote(l.id)}>
                    <X />
                  </Button>
                </div>
              );
            })
          ) : (
            <p className="px-1.5 text-sm text-muted-foreground">회의록이나 기획 메모를 이 작업에 붙여 둘 수 있습니다.</p>
          )}
        </Section>

        <Updates key={`updates:${item.id}`} projectId={data.project.id} itemId={item.id} />
      </div>
    </aside>
  );
}

/** 모든 단계의 하위 작업. 어느 줄에서든 그 아래에 더 넣을 수 있다. */
function SubItems({ item, data, index, actions, onOpen }: ProjectViewProps & { item: ProjectItem }) {
  /** 아래에 추가 칸을 연 하위 작업 */
  const [adding, setAdding] = useState<string>();
  const kids = index.children(item.id);
  const doneStatus = data.statuses.find((s) => s.isDone);
  const openStatus = data.statuses.find((s) => !s.isDone);
  const addTo = (parentId: string) => (title: string) => actions.addItem({ title, groupId: item.groupId, parentId });

  const rows = (parentId: string, level: number): ReactNode =>
    index.children(parentId).map((k) => (
      <Fragment key={k.id}>
        <div data-sub={k.id} className="group/kid flex h-8 touch:h-10 items-center gap-1 rounded-md hover:bg-accent/60">
          <Checkbox
            aria-label={`${k.title} 완료`}
            className="ml-1.5"
            checked={index.isDone(k)}
            onCheckedChange={(on) => actions.patch("item", k.id, { statusId: (on ? doneStatus : openStatus)?.id ?? null })}
          />
          <TextCell
            label="하위 작업 이름"
            value={k.title}
            onSave={(title) => actions.patch("item", k.id, { title: title.trim() })}
            className={cn("flex-1", index.isDone(k) && "text-muted-foreground line-through")}
          />
          <Button variant="ghost" size="icon-xs" aria-label={`${k.title || "제목 없음"}에 하위 작업 추가`} title="하위 작업 추가" className="text-muted-foreground opacity-0 group-hover/kid:opacity-100 touch:opacity-100 focus-visible:opacity-100" onClick={() => setAdding(k.id)}>
            <Plus />
          </Button>
          <Button variant="ghost" size="xs" className="mr-1 text-muted-foreground opacity-0 group-hover/kid:opacity-100 touch:opacity-100 focus-visible:opacity-100" onClick={() => onOpen(k.id)}>
            열기
          </Button>
        </div>
        {(index.children(k.id).length > 0 || adding === k.id) && (
          // 깊은 단계에서도 이름이 보이도록 다섯 단계부터는 더 들이지 않는다.
          <div className={cn("border-l-[1.5px]", level < 5 ? "ml-3.5 pl-2" : "ml-0")}>
            {rows(k.id, level + 1)}
            {adding === k.id && (
              <div className="h-8 touch:h-10" onBlur={() => setAdding(undefined)}>
                <AddItem label={`${k.title || "제목 없음"}의 하위 작업`} autoFocus onAdd={addTo(k.id)} />
              </div>
            )}
          </div>
        )}
      </Fragment>
    ));

  return (
    <Section title={`하위 작업${kids.length ? ` ${kids.filter(index.isDone).length}/${kids.length}` : ""}`}>
      {rows(item.id, 0)}
      <div className="h-8 touch:h-10">
        <AddItem label="하위 작업 추가" onAdd={addTo(item.id)} />
      </div>
    </Section>
  );
}

const Prop = ({ label, children }: { label: string; children: ReactNode }) => (
  <>
    <dt className="truncate text-muted-foreground">{label}</dt>
    <dd className="min-w-0">{children}</dd>
  </>
);

function Section({ title, action, children, ...props }: Omit<ComponentProps<"section">, "title"> & { title: string; action?: ReactNode }) {
  return (
    <section className="mt-6" {...props}>
      <div className="mb-1 flex h-6 items-center justify-between">
        <h3 className="text-sm font-semibold">{title}</h3>
        {action}
      </div>
      {children}
    </section>
  );
}

/** 바깥을 누르거나 패널을 닫을 때 저장하는 여러 줄 입력 */
function useDraft(value: string, onSave: (value: string) => void) {
  const [draft, setDraft] = useState(value);
  const [state] = useState({ draft: value, saved: value, shown: value, onSave });
  state.onSave = onSave;
  // 표에서 고친 값을 따라간다. 여기서 고치던 중이면 쓰던 글을 지킨다.
  if (state.shown !== value) {
    state.shown = value;
    if (state.draft === state.saved) {
      state.draft = state.saved = value;
      setDraft(value);
    }
  }
  const commit = useCallback(() => {
    if (state.draft === state.saved) return;
    state.saved = state.draft;
    state.onSave(state.draft.normalize("NFC"));
  }, [state]);
  useEffect(() => commit, [commit]);
  return {
    value: draft,
    onChange: (e: { target: { value: string } }) => {
      state.draft = e.target.value;
      setDraft(e.target.value);
    },
    onBlur: commit,
  };
}

function TitleArea(props: { value: string; onSave: (value: string) => void }) {
  const draft = useDraft(props.value, (v) => props.onSave(v.replace(/\s+/g, " ").trim()));
  return (
    <textarea
      {...draft}
      rows={1}
      aria-label="작업 이름"
      placeholder="제목 없음"
      onKeyDown={(e) => {
        if (e.key === "Enter" && !e.nativeEvent.isComposing) {
          e.preventDefault();
          e.currentTarget.blur();
        }
      }}
      className="field-sizing-content w-full resize-none bg-transparent text-xl font-semibold outline-none placeholder:text-muted-foreground/60"
    />
  );
}

/** 글과 사진을 함께 넣는 칸. over는 끌어온 사진이 이 칸에 들어갈 때 참이다. */
function WritingBox({ over, images, tools, children }: { over: boolean; images: ReactNode; tools: ReactNode; children: ReactNode }) {
  return (
    <div className={cn("rounded-md border border-input bg-background focus-within:border-ring dark:bg-input/20", over && "border-ring ring-[3px] ring-ring/25")}>
      {children}
      <div className="px-2.5 empty:hidden">{images}</div>
      <div className="flex justify-end p-1">{tools}</div>
    </div>
  );
}
const WRITING = "resize-none border-none bg-transparent shadow-none focus-visible:ring-0 dark:bg-transparent";

/** 작업에 딸린 것을 읽고, 이 기기나 다른 기기에서 바뀔 때마다 다시 읽는다. 작업(itemId)이 바뀌면 새로 읽을 때까지 undefined. */
function useLoaded<T>(read: () => Promise<T>, itemId: string): T | undefined {
  const { projects: repo } = useRepos();
  const [loaded, setLoaded] = useState<{ itemId: string; value: T }>();
  const reader = useRef(read);
  reader.current = read;
  useEffect(() => {
    let live = true;
    let latest = 0;
    const load = () => {
      const turn = ++latest;
      void reader.current().then((value) => live && turn === latest && setLoaded({ itemId, value }));
    };
    load();
    const stop = repo.subscribe(load);
    return () => {
      live = false;
      stop();
    };
  }, [repo, itemId]);
  return loaded?.itemId === itemId ? loaded.value : undefined;
}

function DescriptionArea(props: { value: string; onSave: (value: string) => void }) {
  const draft = useDraft(props.value, props.onSave);
  return <Textarea {...draft} aria-label="설명" placeholder="무엇을, 왜 하는지 적어 두세요. 사진도 붙여 넣을 수 있습니다." className={cn(WRITING, "min-h-14")} />;
}

const updateTime = new Intl.DateTimeFormat("ko-KR", { month: "long", day: "numeric", hour: "numeric", minute: "2-digit" });

function Updates({ projectId, itemId }: { projectId: string; itemId: string }) {
  const { projects: repo } = useRepos();
  const list = useLoaded<ItemUpdate[]>(() => repo.updates(itemId), itemId) ?? [];
  const [body, setBody] = useState("");
  const draft = useDraftImages();
  const drop = useImageDrop(draft.add);
  const saveImages = useSaveImages();
  const [sending, setSending] = useState(false);
  const empty = !body.trim() && !draft.images.length;
  const send = async () => {
    if (empty || sending) return;
    setSending(true);
    const text = body.trim().normalize("NFC");
    const sent = draft.images;
    const save = (files: string[]) => repo.addUpdate(projectId, itemId, text, files);
    // 저장하지 못하면 쓰던 글과 사진을 그대로 둔다.
    const saved = sent.length
      ? await saveImages(sent.map((i) => i.file), save)
      : await save([]).then(() => true, () => void toast.error("저장하지 못했습니다. 다시 시도해 주세요."));
    setSending(false);
    if (!saved) return;
    setBody((now) => (now === body ? "" : now));
    draft.clear(sent);
  };
  return (
    <Section title="기록" {...drop.handlers}>
      <WritingBox
        over={drop.over}
        images={<DraftImages images={draft.images} onRemove={(image) => draft.clear([image])} />}
        tools={
          <>
            <PickImages label="기록에 사진 넣기" onPick={draft.add} />
            <Button size="icon-sm" variant="ghost" aria-label="기록 저장" disabled={empty || sending} onClick={() => void send()}>
              <Send />
            </Button>
          </>
        }
      >
        <Textarea
          value={body}
          onChange={(e) => setBody(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.metaKey || e.ctrlKey) && !e.nativeEvent.isComposing) void send();
          }}
          aria-label="기록 남기기"
          placeholder="진행 상황이나 결정을 남기세요."
          className={cn(WRITING, "min-h-10")}
        />
      </WritingBox>
      <ol className="mt-3 flex flex-col gap-3">
        {list.map((u) => (
          <li key={u.id} className="group/update text-sm">
            <div className="flex h-5 items-center justify-between text-xs text-muted-foreground tabular-nums">
              {updateTime.format(u.createdAt)}
              <Button variant="ghost" size="icon-xs" aria-label="기록 삭제" className="opacity-0 group-hover/update:opacity-100 touch:opacity-100 focus-visible:opacity-100" onClick={() => void repo.removeUpdate(u.id)}>
                <X />
              </Button>
            </div>
            {u.body && <p className="whitespace-pre-wrap">{u.body}</p>}
            <ImageList images={u.images} onRemove={repo.removeImage} onRestore={repo.restoreImage} />
          </li>
        ))}
      </ol>
    </Section>
  );
}
