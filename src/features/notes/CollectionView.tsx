import { useVirtualizer } from "@tanstack/react-virtual";
import { FilePlus2, FolderPlus, ImageIcon, Lock, LockOpen, MoreHorizontal, SmilePlus } from "lucide-react";
import { useEffect, useRef, useState, type RefObject } from "react";
import { useRepos } from "@/app/context";
import { PageHeader } from "@/app/PageHeader";
import { openNote } from "@/app/router";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import type { NoteSummary } from "@/data/notes";
import { formatWhen } from "@/lib/formatWhen";
import { Breadcrumbs } from "./Breadcrumbs";
import { useTreeContext } from "./context";
import { BookCover, CoverPicker } from "./Cover";
import { EmojiPicker } from "./EmojiPicker";
import { NoteIcon } from "./NoteIcon";
import { NoteMenuItems } from "./NoteMenu";
import { TrashBanner } from "./TrashBanner";
import { noteTitle } from "./tree";
import { useAutosave } from "./useAutosave";
import { useNoteActions } from "./useNoteActions";

const ROW = 44;

/** 그룹이나 폴더를 열었을 때: 표지와 이름, 안에 든 폴더와 페이지 */
export function CollectionView({ note, autoFocus, embedded }: { note: NoteSummary; autoFocus: boolean; embedded: boolean }) {
  const { notes } = useRepos();
  const tree = useTreeContext();
  const { createNote, actionsFor, askPassword } = useNoteActions();
  const scroller = useRef<HTMLDivElement>(null);
  const isGroup = note.kind === "group";
  const inside = tree?.children.get(note.id) ?? [];
  const folders = inside.filter((n) => n.kind === "folder");
  const pages = inside.filter((n) => n.kind === "page").sort((a, b) => b.createdAt - a.createdAt);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <PageHeader
        sidebarButton={!embedded}
        actions={
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon-sm" aria-label={isGroup ? "그룹 메뉴" : "폴더 메뉴"} className="text-muted-foreground">
                <MoreHorizontal />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <NoteMenuItems actions={actionsFor(note)} />
            </DropdownMenuContent>
          </DropdownMenu>
        }
      >
        <Breadcrumbs tree={tree} note={note} />
      </PageHeader>
      <TrashBanner tree={tree} note={note} />
      <div ref={scroller} key={note.id} className="min-h-0 flex-1 animate-page overflow-y-auto">
        <div className="mx-auto w-full max-w-4xl px-6 @max-md/main:px-5 pt-6 pb-20">
          <div className="flex items-end gap-6 @max-md/main:gap-4">
            {isGroup && (
              <CoverPicker cover={note.cover} clearable={false} onChange={(cover) => void notes.update(note.id, { cover })}>
                <button type="button" aria-label="표지 바꾸기" className="group/cover relative rounded-l-sm rounded-r-lg outline-none focus-visible:ring-2 focus-visible:ring-ring">
                  <BookCover cover={note.cover} icon={note.icon} className="w-36 @max-md/main:w-26" />
                  <span className="absolute inset-x-2 bottom-2 flex items-center justify-center gap-1 rounded-md bg-background/90 py-1 text-xs opacity-0 transition-opacity group-hover/cover:opacity-100 touch:opacity-100 group-focus-visible/cover:opacity-100">
                    <ImageIcon className="size-3.5" /> 표지 바꾸기
                  </span>
                </button>
              </CoverPicker>
            )}
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1">
                <EmojiPicker onPick={(icon) => void notes.update(note.id, { icon })} onClear={note.icon ? () => void notes.update(note.id, { icon: "" }) : undefined}>
                  <Button variant="ghost" size="icon" aria-label="아이콘 바꾸기" className="-ml-2 text-muted-foreground">
                    {note.icon ? <NoteIcon icon={note.icon} className="size-6 text-xl" /> : isGroup ? <SmilePlus /> : <NoteIcon kind="folder" className="size-5" />}
                  </Button>
                </EmojiPicker>
                <TitleInput key={note.id} note={note} autoFocus={autoFocus} />
              </div>
              <p className="mt-1 text-sm text-muted-foreground">
                {folders.length > 0 && `폴더 ${folders.length}개 · `}페이지 {pages.length.toLocaleString()}개
              </p>
              <div className="mt-4 flex flex-wrap gap-1.5">
                <Button size="sm" onClick={() => void createNote(note.id)}>
                  <FilePlus2 /> 새 페이지
                </Button>
                <Button variant="outline" size="sm" onClick={() => void createNote(note.id, "folder")}>
                  <FolderPlus /> 새 폴더
                </Button>
                {isGroup &&
                  (note.hasLock ? (
                    <Button variant="outline" size="sm" onClick={() => notes.lock(note.id)}>
                      <Lock /> 잠그기
                    </Button>
                  ) : (
                    <Button variant="ghost" size="sm" className="text-muted-foreground" onClick={() => askPassword(note)}>
                      <LockOpen /> 비밀번호 걸기
                    </Button>
                  ))}
              </div>
            </div>
          </div>

          {folders.length > 0 && (
            <section aria-label="폴더" className="stagger mt-8 grid grid-cols-[repeat(auto-fill,minmax(12rem,1fr))] gap-2">
              {folders.map((f) => (
                <button key={f.id} type="button" onClick={() => openNote(f.id)} className="flex h-12 items-center gap-2.5 rounded-lg border bg-card px-3 text-left text-sm transition-colors outline-none hover:bg-accent/60 focus-visible:ring-2 focus-visible:ring-ring">
                  <NoteIcon icon={f.icon} kind="folder" />
                  <span className="min-w-0 flex-1 truncate font-medium">{noteTitle(f)}</span>
                  <span className="text-xs text-muted-foreground tabular-nums">{tree?.children.get(f.id)?.length ?? 0}</span>
                </button>
              ))}
            </section>
          )}
          <PageRows pages={pages} scroller={scroller} />
          {inside.length === 0 && <p className="mt-8 border-t py-10 text-center text-sm text-muted-foreground">아직 비어 있습니다. 사이드바에서 페이지를 끌어다 넣을 수도 있습니다.</p>}
        </div>
      </div>
    </div>
  );
}

/** 최근에 만든 것부터. 일기처럼 많이 쌓여도 보이는 줄만 그린다. */
function PageRows({ pages, scroller }: { pages: NoteSummary[]; scroller: RefObject<HTMLDivElement | null> }) {
  const list = useRef<HTMLUListElement>(null);
  const [offset, setOffset] = useState(0);
  // 위쪽 높이(폴더 수, 창 폭)가 달라지면 목록이 시작하는 자리도 달라진다.
  useEffect(() => {
    const box = list.current?.parentElement;
    if (!box) return;
    const observer = new ResizeObserver(() => setOffset(list.current?.offsetTop ?? 0));
    observer.observe(box);
    return () => observer.disconnect();
  }, []);
  const rows = useVirtualizer({ count: pages.length, getScrollElement: () => scroller.current, estimateSize: () => ROW, scrollMargin: offset, getItemKey: (i) => pages[i].id, overscan: 8 });
  return (
    <ul ref={list} aria-label="페이지 목록" className="relative mt-8" style={{ height: rows.getTotalSize() }}>
      {rows.getVirtualItems().map(({ index, start, key }) => {
        const n = pages[index];
        return (
          <li key={key} className="absolute inset-x-0 top-0 border-t" style={{ height: ROW, transform: `translateY(${start - offset}px)` }}>
            <button type="button" onClick={() => openNote(n.id)} className="flex size-full items-center gap-2.5 px-2 text-left text-sm outline-none hover:bg-accent/60 focus-visible:bg-accent">
              <NoteIcon icon={n.icon} />
              <span className="min-w-0 flex-1 truncate">{noteTitle(n)}</span>
              <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{formatWhen(n.createdAt)}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

function TitleInput({ note, autoFocus }: { note: NoteSummary; autoFocus: boolean }) {
  const { notes } = useRepos();
  const [title, setTitle] = useState(note.title);
  const latest = useRef(title);
  const { touch } = useAutosave(() => notes.update(note.id, { title: latest.current }));
  return (
    <input
      value={title}
      autoFocus={autoFocus}
      aria-label="이름"
      placeholder="제목 없음"
      onChange={(e) => {
        latest.current = e.target.value;
        setTitle(e.target.value);
        touch();
      }}
      onKeyDown={(e) => e.key === "Enter" && !e.nativeEvent.isComposing && e.currentTarget.blur()}
      className="min-w-0 flex-1 bg-transparent text-2xl font-bold outline-none placeholder:text-muted-foreground/40"
    />
  );
}
