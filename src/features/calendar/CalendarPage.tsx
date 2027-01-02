import { toast } from "sonner";
import { ChevronLeft, ChevronRight, Plus, Search, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { PageHeader, secondRow } from "@/app/PageHeader";
import { SidebarPanel } from "@/app/Sidebar";
import { useRepos } from "@/app/context";
import { MoveToSpace, useCanMoveSpace } from "@/app/MoveToSpace";
import { replaceRoute, useRoute } from "@/app/router";
import { MonthGrid } from "@/components/MonthGrid";
import { Exit, Slide } from "@/components/motion";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Popover, PopoverAnchor, PopoverContent } from "@/components/ui/popover";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { anchorDay, toOccurrence, type Calendar, type EditScope, type EventInput, type EventTime, type Occurrence } from "@/data/events";
import { addDays, addMonths, diffDays, formatDay, fromWall, localTz, parts, startOfWeek, today, toWall, type Day } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { AgendaView } from "./AgendaView";
import { CalendarList } from "./CalendarList";
import { defaultReminders, EventForm } from "./EventForm";
import { MonthView, monthRange } from "./MonthView";
import { shiftRule } from "@/lib/recurrence";
import { useRemembered } from "@/lib/useRemembered";
import { useResume } from "@/lib/useUnsaved";
import { useLayout } from "@/lib/screen";
import { TimeGrid } from "./TimeGrid";
import type { ViewProps } from "./views";

const VIEWS = { month: "월", week: "주", day: "일", agenda: "목록" } as const;
type View = keyof typeof VIEWS;
const AGENDA_DAYS = 90;
const NEW = "new";
/** 폰과 펼친 폴드에서는 일정 옆에 폼이 다 들어가지 않을 수 있어 화면 위 가운데에 띄운다. */
const TOP = { getBoundingClientRect: () => new DOMRect(window.innerWidth / 2, 8, 0, 0) };

interface Editing {
  value: EventInput;
  /** 열었을 때의 내용. 여기서 바뀌었으면 쓰던 일정으로 본다. */
  original: EventInput;
  /** 고치는 일정. 없으면 새 일정 */
  target?: Occurrence;
  anchor: { getBoundingClientRect(): DOMRect };
}

const isUnsaved = (e?: Editing) => !!e && JSON.stringify(e.value) !== JSON.stringify(e.original);

export function CalendarPage() {
  const { events: repo } = useRepos();
  const { params } = useRoute();
  const view: View = params[0] in VIEWS ? (params[0] as View) : "month";
  const cursor: Day = /^\d{4}-\d{2}-\d{2}$/.test(params[1] ?? "") ? params[1] : today();
  const go = (nextView: View, day: Day) => replaceRoute("calendar", nextView, day);

  const [calendars, setCalendars] = useRemembered<Calendar[]>(repo, "calendars", []);
  const [hidden, setHidden] = useStoredSet("calendar-hidden");
  const [showLunar, setShowLunar] = useState(() => localStorage.getItem("calendar-lunar") === "1");
  const [occurrences, setOccurrences] = useRemembered<Occurrence[]>(repo, "occurrences", []);
  const [editing, setEditing] = useState<Editing>();
  const [asking, setAsking] = useState<{ action: "update" | "remove"; run: (scope: EditScope) => void; /** 고르지 않고 닫으면 돌아갈, 쓰던 일정 */ back?: Editing }>();
  const [deleting, setDeleting] = useState<Calendar>();
  const canMoveSpace = useCanMoveSpace();
  const [moving, setMoving] = useState<Calendar>();
  const [query, setQuery] = useState<string>();
  const offerResume = useResume();
  const centered = useLayout() !== "desktop";

  const [from, to] = useMemo((): [Day, Day] => {
    if (view === "month") return monthRange(cursor);
    if (view === "week") return [startOfWeek(cursor), addDays(startOfWeek(cursor), 6)];
    return [cursor, view === "day" ? cursor : addDays(cursor, AGENDA_DAYS)];
  }, [view, cursor]);

  const turn = useRef(0);
  const load = useCallback(async () => {
    const mine = ++turn.current;
    const [cals, list] = await Promise.all([
      repo.calendars(),
      query?.trim() ? repo.search(query) : repo.between(from, to),
    ]);
    if (mine !== turn.current) return;
    setCalendars(cals);
    setOccurrences(list);
  }, [repo, from, to, query, setCalendars, setOccurrences]);
  useEffect(() => {
    void load();
    return repo.subscribe(() => void load());
  }, [load, repo]);

  const colorOf = useCallback((id: string) => calendars.find((c) => c.id === id)?.color ?? "gray", [calendars]);
  const draft = editing && !editing.target ? toOccurrence({ ...editing.value, id: NEW }, anchorDay(editing.value)) : undefined;
  const visible = occurrences.filter((o) => !hidden.has(o.event.calendarId));

  const open = (target: Occurrence, anchor: Element) => {
    if (target.event.id === NEW || isUnsaved(editing)) return;
    // 일정이 다시 그려져도 창이 제자리에 있도록 위치를 고정해 둔다.
    const rect = anchor.getBoundingClientRect();
    const value = { ...target.event, ...target.time } as EventInput;
    setEditing({ target, value, original: value, anchor: { getBoundingClientRect: () => rect } });
  };
  const create = async (time: EventTime, rect: DOMRect) => {
    // 쓰던 일정이 있으면 그대로 둔다. 바깥을 잘못 눌러도 사라지지 않는다.
    if (isUnsaved(editing)) return;
    const last = localStorage.getItem("calendar-last");
    // 화면이 뜨자마자 누르면 목록을 아직 읽는 중이다.
    const all = calendars.length ? calendars : await repo.calendars();
    const shown = all.filter((c) => !hidden.has(c.id));
    const calendarId = (shown.find((c) => c.id === last) ?? shown[0] ?? all[0]).id;
    const value: EventInput = { calendarId, title: "", location: "", memo: "", recurrence: null, reminders: defaultReminders(time.allDay), ...time };
    setEditing({
      value,
      original: value,
      anchor: { getBoundingClientRect: () => rect },
    });
  };
  const createNow = (button?: HTMLElement) => {
    const now = toWall(Date.now());
    const day = view === "month" && cursor.slice(0, 7) !== now.day.slice(0, 7) ? cursor : view === "month" ? now.day : cursor;
    const startAt = fromWall(day, Math.min(23, Math.floor(now.minutes / 60) + 1) * 60);
    const rect = button?.getBoundingClientRect() ?? new DOMRect(innerWidth / 2, 80, 0, 0);
    void create({ allDay: false, startAt, endAt: startAt + 3_600_000, tz: localTz() }, rect);
  };

  /** 반복 일정이면 범위를 물어본 뒤 고친다. */
  const update = (target: Occurrence, input: EventInput, back?: Editing) => {
    const run = (scope: EditScope) => void repo.update(target, input, scope);
    if (target.event.recurrence) setAsking({ action: "update", run, back });
    else run("all");
  };
  const save = async () => {
    if (!editing) return;
    const { target, value } = editing;
    setEditing(undefined);
    localStorage.setItem("calendar-last", value.calendarId);
    const input = { ...value, title: value.title.trim() } as EventInput;
    if (target) {
      if (JSON.stringify(input) !== JSON.stringify({ ...target.event, ...target.time })) update(target, input, editing);
    } else await repo.create(input);
  };
  const remove = () => {
    const target = editing?.target;
    if (!target) return;
    setEditing(undefined);
    const run = async (scope: EditScope) => {
      const undo = await repo.remove(target, scope);
      toast("일정을 삭제했습니다.", { action: { label: "되돌리기", onClick: () => void undo() } });
    };
    if (target.event.recurrence) setAsking({ action: "remove", run: (scope) => void run(scope), back: isUnsaved(editing) ? editing : undefined });
    else void run("all");
  };
  const close = () => {
    setEditing(undefined);
    if (isUnsaved(editing)) offerResume(() => setEditing(editing));
  };

  const step = (n: number) =>
    go(view, view === "month" ? addMonths(`${cursor.slice(0, 7)}-01`, n) : addDays(cursor, n * (view === "week" ? 7 : view === "day" ? 1 : 30)));

  // 글자 입력 중이 아닐 때만 듣는 한 글자 단축키. 한글 자판에서도 되도록 자판 위치로 비교한다.
  const keys = useRef<Record<string, () => void>>({});
  useEffect(() => {
    keys.current = {
      ArrowLeft: () => step(-1), ArrowRight: () => step(1), KeyT: () => go(view, today()),
      KeyM: () => go("month", cursor), KeyW: () => go("week", cursor), KeyD: () => go("day", cursor), KeyA: () => go("agenda", cursor),
      KeyN: () => createNow(),
    };
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (e.metaKey || e.ctrlKey || e.altKey || el.closest("input, textarea, select, [contenteditable], [role=dialog], [role=menu], [role=tablist]")) return;
      const run = keys.current[e.code];
      if (run) {
        e.preventDefault();
        run();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const viewProps: ViewProps = {
    occurrences: draft ? [...visible, draft] : visible,
    selectedKey: editing ? (editing.target?.key ?? draft?.key) : undefined,
    colorOf,
    onOpen: open,
    onCreate: (time, rect) => void create(time, rect),
    onMove: (o, time) => {
      if (isUnsaved(editing)) return;
      const shift = diffDays(o.date, anchorDay(time));
      update(o, { ...o.event, ...time, recurrence: o.event.recurrence && shiftRule(o.event.recurrence, shift) } as EventInput);
    },
    onPickDay: (day) => go("day", day),
  };
  const searching = !!query?.trim();

  return (
    <>
      <SidebarPanel>
        <MonthGrid
          value={cursor}
          range={view === "week" ? [from, to] : undefined}
          onSelect={(day) => go(view, day)}
          className="mx-auto mb-4 shrink-0"
        />
        <CalendarList
          calendars={calendars}
          hidden={hidden}
          onToggle={(id) => setHidden(hidden.has(id) ? [...hidden].filter((x) => x !== id) : [...hidden, id])}
          onSave={(c) => void repo.saveCalendar(c)}
          onDelete={setDeleting}
          onMove={canMoveSpace ? setMoving : undefined}
        />
        <label className="mt-3 flex h-7.5 shrink-0 items-center justify-between px-2 text-sm">
          음력 표시
          <Switch
            checked={showLunar}
            onCheckedChange={(on) => {
              setShowLunar(on);
              localStorage.setItem("calendar-lunar", on ? "1" : "0");
            }}
          />
        </label>
      </SidebarPanel>

      <PageHeader
        title={searching ? "일정 검색" : titleOf(view, cursor, from, to)}
        className="border-b"
        twoRows
        actions={
          <>
            {query === undefined ? (
              <Button variant="ghost" size="icon-sm" aria-label="일정 검색" className="text-muted-foreground" onClick={() => setQuery("")}>
                <Search />
              </Button>
            ) : (
              <div className={cn("relative mr-1 @max-2xl/main:mr-0 @max-2xl/main:w-full", secondRow)}>
                <Input
                  autoFocus
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  onKeyDown={(e) => e.key === "Escape" && setQuery(undefined)}
                  placeholder="제목, 장소, 메모"
                  aria-label="일정 검색"
                  className="h-8 w-56 pr-8 @max-2xl/main:w-full"
                />
                <Button variant="ghost" size="icon-xs" aria-label="검색 닫기" className="absolute inset-y-0 right-1 my-auto" onClick={() => setQuery(undefined)}>
                  <X />
                </Button>
              </div>
            )}
            <Tabs value={view} onValueChange={(v) => go(v as View, cursor)} className={secondRow}>
              <TabsList>
                {(Object.keys(VIEWS) as View[]).map((v) => (
                  <TabsTrigger key={v} value={v}>
                    {VIEWS[v]}
                  </TabsTrigger>
                ))}
              </TabsList>
            </Tabs>
            <Button size="sm" className="ml-2" aria-label="새 일정" onClick={(e) => createNow(e.currentTarget)}>
              <Plus /> <span className="@max-md/main:hidden">새 일정</span>
            </Button>
          </>
        }
      >
        {!searching && (
          <>
            <Button variant="ghost" size="icon-sm" aria-label="이전" onClick={() => step(-1)}>
              <ChevronLeft />
            </Button>
            <Button variant="ghost" size="icon-sm" aria-label="다음" onClick={() => step(1)}>
              <ChevronRight />
            </Button>
            <Button variant="outline" size="sm" className="ml-1" onClick={() => go(view, today())}>
              오늘
            </Button>
          </>
        )}
      </PageHeader>

      <Slide swipe={searching ? undefined : step} value={searching ? "" : cursor} scope={searching ? "search" : view} className="flex min-h-0 min-w-0 flex-1 flex-col">
        {searching ? (
          <AgendaView {...viewProps} from="0000-01-01" empty="찾은 일정이 없습니다." />
        ) : view === "month" ? (
          <MonthView {...viewProps} cursor={cursor} showLunar={showLunar} />
        ) : view === "agenda" ? (
          <AgendaView {...viewProps} from={from} empty="앞으로 석 달 동안 일정이 없습니다. 위의 새 일정 버튼으로 추가하세요." />
        ) : (
          <TimeGrid key={view} {...viewProps} from={from} days={view === "week" ? 7 : 1} />
        )}
      </Slide>

      <Exit>
        {editing && (
          <Popover open onOpenChange={(next) => !next && close()}>
            <PopoverAnchor virtualRef={{ current: centered ? TOP : editing.anchor }} />
            <PopoverContent
              // 다른 일정을 열면 폼을 새로 시작한다.
              key={editing.target?.key ?? NEW}
              side={centered ? "bottom" : "right"}
              align={centered ? "center" : "start"}
              collisionPadding={12}
              className="flex max-h-(--radix-popover-content-available-height) w-96 max-w-[calc(100vw-1.5rem)] flex-col p-0"
              onOpenAutoFocus={(e) => editing.target && e.preventDefault()}
              onInteractOutside={(e) => isUnsaved(editing) && e.preventDefault()}
            >
              <EventForm
                value={editing.value}
                isNew={!editing.target}
                calendars={calendars}
                // 닫히는 중인 폼이 뒤늦게 값을 알려도 다시 열지 않는다.
                onChange={(value) => setEditing((now) => now && { ...now, value })}
                onSave={() => void save()}
                onDelete={remove}
                onClose={close}
              />
            </PopoverContent>
          </Popover>
        )}
      </Exit>

      <Dialog open={!!asking} onOpenChange={(next) => {
        if (next) return;
        setAsking(undefined);
        if (asking?.back) setEditing(asking.back);
      }}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>{asking?.action === "remove" ? "반복 일정 삭제" : "반복 일정 수정"}</DialogTitle>
            <DialogDescription>어디까지 적용할까요?</DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-2">
            {([["one", "이 일정만"], ["following", "이 일정과 이후 일정"], ["all", "모든 반복 일정"]] as const).map(([scope, label]) => (
              <Button
                key={scope}
                variant="outline"
                className="justify-start"
                onClick={() => {
                  asking?.run(scope);
                  setAsking(undefined);
                }}
              >
                {label}
              </Button>
            ))}
          </div>
        </DialogContent>
      </Dialog>

      <MoveToSpace
        name={moving?.name}
        description="이 캘린더에 적은 일정도 모두 함께 옮깁니다."
        onMove={async (spaceId) => {
          if (moving) await repo.moveCalendar(moving.id, spaceId);
        }}
        onClose={() => setMoving(undefined)}
      />
      <Dialog open={!!deleting} onOpenChange={(next) => !next && setDeleting(undefined)}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>{deleting?.name} 캘린더를 삭제할까요?</DialogTitle>
            <DialogDescription>이 캘린더에 적은 일정도 모두 삭제됩니다.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleting(undefined)}>
              취소
            </Button>
            <Button
              variant="destructive"
              onClick={() => {
                void repo.removeCalendar(deleting!.id);
                setDeleting(undefined);
              }}
            >
              삭제
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

function titleOf(view: View, cursor: Day, from: Day, to: Day) {
  const a = parts(from);
  const b = parts(to);
  if (view === "month") return `${parts(cursor).y}년 ${parts(cursor).m}월`;
  if (view === "day") return formatDay(cursor, true);
  if (view === "agenda") return `${formatDay(from, true)}부터`;
  return `${a.y}년 ${a.m}월 ${a.d}일 – ${a.y === b.y ? "" : `${b.y}년 `}${a.m === b.m ? "" : `${b.m}월 `}${b.d}일`;
}

function useStoredSet(key: string) {
  const [set, setSet] = useState<ReadonlySet<string>>(() => new Set(JSON.parse(localStorage.getItem(key) ?? "[]")));
  const store = (values: string[]) => {
    localStorage.setItem(key, JSON.stringify(values));
    setSet(new Set(values));
  };
  return [set, store] as const;
}
