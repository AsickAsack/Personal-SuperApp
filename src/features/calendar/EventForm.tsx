import { AlignLeft, Bell, CalendarDays, Clock, MapPin, Repeat, Trash2, X } from "lucide-react";
import { useRef, useState, type ReactNode } from "react";
import { DatePicker } from "@/components/DatePicker";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { anchorDay, type Calendar, type EventInput } from "@/data/events";
import { addDays, diffDays, fromWall, inputToMinutes, localTz, minutesToInput, parts, toWall, WEEKDAYS, weekday, type Day } from "@/lib/dates";
import { toLunar } from "@/lib/lunar";
import { tagSolid } from "@/lib/tagColors";
import { cn } from "@/lib/utils";
import { describe, shiftRule, type Recurrence } from "@/lib/recurrence";

const TIMED_REMINDERS = [
  [0, "시작할 때"], [5, "5분 전"], [10, "10분 전"], [30, "30분 전"], [60, "1시간 전"], [1440, "하루 전"], [10080, "일주일 전"],
] as const;
const ALL_DAY_REMINDERS = [
  [-540, "당일 오전 9시"], [900, "하루 전 오전 9시"], [2340, "이틀 전 오전 9시"], [9540, "일주일 전 오전 9시"],
] as const;
export const defaultReminders = (allDay: boolean) => (allDay ? [] : [10]);

export function EventForm(props: {
  value: EventInput;
  isNew: boolean;
  calendars: Calendar[];
  onChange: (value: EventInput) => void;
  onSave: () => void;
  onDelete: () => void;
  onClose: () => void;
}) {
  const { value: v, onChange } = props;
  const lastTimed = useRef({ minutes: 540, length: 60 });
  const set = (patch: Partial<EventInput>) => onChange({ ...v, ...patch } as EventInput);

  // 시간 일정은 이 기기의 시간대로 보여 준다. 시각을 고치지 않으면 원래 시간대가 유지된다.
  const start = v.allDay ? { day: v.startDate, minutes: 0 } : toWall(v.startAt);
  const end = v.allDay ? { day: v.endDate, minutes: 0 } : toWall(v.endAt);

  const setStart = (day: Day, minutes: number) => {
    const shift = diffDays(start.day, day);
    const recurrence = v.recurrence && shiftRule(v.recurrence, shift);
    if (v.allDay) return set({ startDate: day, endDate: addDays(v.endDate, shift), recurrence });
    const startAt = fromWall(day, minutes);
    set({ startAt, endAt: startAt + (v.endAt - v.startAt), recurrence });
  };
  const setEnd = (day: Day, minutes: number) => {
    if (v.allDay) return set({ endDate: day < v.startDate ? v.startDate : day });
    let endAt = fromWall(day, minutes);
    // 시작보다 이른 시각을 고르면 다음 날로 본다.
    if (endAt <= v.startAt) endAt = fromWall(addDays(start.day, minutes <= start.minutes ? 1 : 0), minutes);
    set({ endAt });
  };
  const toggleAllDay = (allDay: boolean) => {
    const { calendarId, title, location, memo, recurrence } = v;
    const common = { calendarId, title, location, memo, recurrence, reminders: defaultReminders(allDay) };
    if (!v.allDay) {
      lastTimed.current = { minutes: start.minutes, length: (v.endAt - v.startAt) / 60_000 };
      onChange({ ...common, allDay: true, startDate: start.day, endDate: toWall(v.endAt - 1).day });
    } else {
      const startAt = fromWall(v.startDate, lastTimed.current.minutes);
      const endAt = startAt + lastTimed.current.length * 60_000;
      onChange({ ...common, allDay: false, startAt, endAt, tz: localTz() });
    }
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        props.onSave();
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter" && (e.metaKey || e.ctrlKey) && !e.nativeEvent.isComposing) props.onSave();
      }}
      className="@container/form flex min-h-0 flex-col"
    >
      <div className="flex items-start gap-1 px-4 pt-3">
        <input
          autoFocus={props.isNew}
          value={v.title}
          onChange={(e) => set({ title: e.target.value })}
          placeholder="일정 제목"
          aria-label="제목"
          className="min-w-0 flex-1 bg-transparent py-1 text-lg font-semibold outline-none placeholder:text-muted-foreground/60"
        />
        <Button type="button" variant="ghost" size="icon-sm" aria-label="닫기" className="-mr-1.5 text-muted-foreground" onClick={props.onClose}>
          <X />
        </Button>
      </div>

      <div className="flex min-h-0 flex-col gap-2.5 overflow-y-auto px-4 pt-2 pb-3">
        <Line icon={<Clock />}>
          <div className="flex flex-1 flex-col gap-1.5">
            <div className="flex items-center gap-1.5">
              <DatePicker label="시작 날짜" value={start.day} onChange={(day) => setStart(day, start.minutes)} className="flex-1" />
              {!v.allDay && <TimeInput label="시작 시각" value={start.minutes} onChange={(m) => setStart(start.day, m)} />}
            </div>
            <div className="flex items-center gap-1.5">
              <DatePicker label="종료 날짜" value={end.day} onChange={(day) => setEnd(day, end.minutes)} className="flex-1" />
              {!v.allDay && <TimeInput label="종료 시각" value={end.minutes} onChange={(m) => setEnd(end.day, m)} />}
            </div>
            <label className="flex w-fit items-center gap-2 py-0.5 text-sm">
              <Switch checked={v.allDay} onCheckedChange={toggleAllDay} /> 종일
            </label>
            {!v.allDay && v.tz !== localTz() && (
              <p className="text-xs text-muted-foreground">{v.tz} 시간대 일정을 이 기기 시각으로 보여 줍니다.</p>
            )}
          </div>
        </Line>
        <Line icon={<Repeat />}>
          <RecurrenceField value={v.recurrence} start={v.allDay ? v.startDate : anchorDay(v)} onChange={(recurrence) => set({ recurrence })} />
        </Line>
        <Line icon={<Bell />}>
          <Reminders value={v.reminders} allDay={v.allDay} onChange={(reminders) => set({ reminders })} />
        </Line>
        <Line icon={<CalendarDays />}>
          <Select value={v.calendarId} onValueChange={(calendarId) => set({ calendarId })}>
            <SelectTrigger aria-label="캘린더" className="h-8 flex-1">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {props.calendars.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  <span className="flex items-center gap-2">
                    <span className="size-2.5 rounded-full" style={{ backgroundColor: tagSolid(c.color) }} />
                    {c.name}
                  </span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Line>
        <Line icon={<MapPin />}>
          <Input value={v.location} onChange={(e) => set({ location: e.target.value })} placeholder="장소" aria-label="장소" className="h-8 flex-1" />
        </Line>
        <Line icon={<AlignLeft />}>
          <Textarea value={v.memo} onChange={(e) => set({ memo: e.target.value })} placeholder="메모" aria-label="메모" rows={2} className="max-h-40 min-h-14 flex-1 py-1.5" />
        </Line>
      </div>

      <div className="flex items-center gap-2 border-t px-4 py-2.5">
        {!props.isNew && (
          <Button type="button" variant="ghost" size="sm" className="-ml-2 text-destructive hover:text-destructive" onClick={props.onDelete}>
            <Trash2 /> 삭제
          </Button>
        )}
        <span className="flex-1" />
        <Button type="submit" size="sm">
          저장
        </Button>
      </div>
    </form>
  );
}

function Line({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <div className="flex items-start gap-2.5 [&>span>svg]:size-4">
      <span className="flex h-8 touch:h-10 shrink-0 items-center text-muted-foreground">{icon}</span>
      {children}
    </div>
  );
}

function TimeInput(props: { label: string; value: number; onChange: (minutes: number) => void }) {
  return (
    <input
      type="time"
      step={300}
      aria-label={props.label}
      value={minutesToInput(props.value)}
      onChange={(e) => e.target.value && props.onChange(inputToMinutes(e.target.value))}
      className="h-8 w-32 @max-xs/form:w-29 shrink-0 rounded-md touch:min-h-10 border border-input bg-transparent px-2 text-sm tabular-nums outline-none focus-visible:ring-2 focus-visible:ring-ring"
    />
  );
}

function Reminders(props: { value: number[]; allDay: boolean; onChange: (value: number[]) => void }) {
  const options: readonly (readonly [number, string])[] = props.allDay ? ALL_DAY_REMINDERS : TIMED_REMINDERS;
  const left = options.filter(([m]) => !props.value.includes(m));
  return (
    <div className="flex min-h-8 flex-1 flex-wrap items-center gap-1.5">
      {props.value.map((m) => {
        const label = options.find(([x]) => x === m)?.[1] ?? `${m}분 전`;
        return (
          <span key={m} className="flex h-7 items-center gap-1 rounded-md bg-secondary pr-1 pl-2 text-sm">
            {label}
            <button
              type="button"
              aria-label={`${label} 알림 빼기`}
              onClick={() => props.onChange(props.value.filter((x) => x !== m))}
              className="rounded-sm p-0.5 text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
            >
              <X className="size-3" />
            </button>
          </span>
        );
      })}
      {left.length > 0 && (
        <Select value="" onValueChange={(m) => props.onChange([...props.value, Number(m)].sort((a, b) => a - b))}>
          <SelectTrigger aria-label="알림 추가" className="h-7 w-auto border-none px-2 text-muted-foreground shadow-none">
            <SelectValue placeholder={props.value.length ? "추가" : "알림 추가"} />
          </SelectTrigger>
          <SelectContent>
            {left.map(([m, label]) => (
              <SelectItem key={m} value={String(m)}>
                {label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}
    </div>
  );
}

const UNITS = { daily: "일", weekly: "주", monthly: "개월", yearly: "년", lunar: "년" } as const;

function RecurrenceField(props: { value: Recurrence | null; start: Day; onChange: (value: Recurrence | null) => void }) {
  const { value, start, onChange } = props;
  const { d } = parts(start);
  const lunar = toLunar(start);
  const presets: [string, string, Recurrence | null][] = [
    ["none", "반복 안 함", null],
    ["daily", "매일", { freq: "daily", interval: 1 }],
    ["weekday", "평일마다", { freq: "weekly", interval: 1, byDay: [1, 2, 3, 4, 5] }],
    ["weekly", `매주 ${WEEKDAYS[weekday(start)]}요일`, { freq: "weekly", interval: 1, byDay: [weekday(start)] }],
    ["monthly", `매월 ${d}일`, { freq: "monthly", interval: 1 }],
    ["nth", describe({ freq: "monthly", interval: 1, byWeekday: true }, start), { freq: "monthly", interval: 1, byWeekday: true }],
    ["yearly", describe({ freq: "yearly", interval: 1 }, start), { freq: "yearly", interval: 1 }],
    ["lunar", `매년 음력 ${lunar.month}월 ${lunar.day}일`, { freq: "lunar", interval: 1 }],
  ];
  const [custom, setCustom] = useState(() => !!value && !presets.some(([, , r]) => same(r, value)));
  const current = custom ? "custom" : (presets.find(([, , r]) => same(r, value))?.[0] ?? "custom");
  const patch = (p: Partial<Recurrence>) => value && onChange({ ...value, ...p });
  const ends = value?.count ? "count" : value?.until ? "until" : "never";

  return (
    <div className="flex flex-1 flex-col gap-1.5">
      <Select
        value={current}
        onValueChange={(id) => {
          setCustom(id === "custom");
          if (id !== "custom") onChange(presets.find(([x]) => x === id)![2]);
          else if (!value) onChange({ freq: "weekly", interval: 1, byDay: [weekday(start)] });
        }}
      >
        <SelectTrigger aria-label="반복" className="h-8 w-full">
          <SelectValue>{current === "custom" && value ? describe(value, start) : undefined}</SelectValue>
        </SelectTrigger>
        <SelectContent>
          {presets.map(([id, label]) => (
            <SelectItem key={id} value={id}>
              {label}
            </SelectItem>
          ))}
          <SelectItem value="custom">직접 설정</SelectItem>
        </SelectContent>
      </Select>
      {current === "custom" && value && (
        <div className="flex flex-col gap-2 rounded-md bg-muted/60 p-2.5 text-sm">
          <div className="flex items-center gap-1.5">
            <Input
              type="number"
              min={1}
              max={99}
              value={value.interval}
              aria-label="반복 간격"
              onChange={(e) => patch({ interval: Math.min(99, Math.max(1, Math.floor(Number(e.target.value)) || 1)) })}
              className="h-8 w-16"
            />
            <Select
              value={value.freq}
              onValueChange={(freq) =>
                onChange({
                  freq: freq as Recurrence["freq"],
                  interval: value.interval,
                  ...(freq === "weekly" && { byDay: [weekday(start)] }),
                  ...(value.until && { until: value.until }),
                  ...(value.count && { count: value.count }),
                })
              }
            >
              <SelectTrigger aria-label="반복 단위" className="h-8 w-32">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {(Object.keys(UNITS) as (keyof typeof UNITS)[]).map((f) => (
                  <SelectItem key={f} value={f}>
                    {UNITS[f]}마다{f === "lunar" ? " (음력)" : ""}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {value.freq === "weekly" && (
            <div className="flex gap-1">
              {WEEKDAYS.map((label, i) => {
                const days = value.byDay ?? [weekday(start)];
                const on = days.includes(i);
                return (
                  <button
                    key={label}
                    type="button"
                    aria-pressed={on}
                    aria-label={`${label}요일`}
                    onClick={() => {
                      const next = on ? days.filter((x) => x !== i) : [...days, i].sort();
                      if (next.length) patch({ byDay: next });
                    }}
                    className={cn(
                      "size-7 rounded-full text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      on ? "bg-primary text-primary-foreground" : "bg-background hover:bg-accent",
                    )}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          )}
          <div className="flex items-center gap-1.5">
            <Select
              value={ends}
              onValueChange={(kind) => {
                const { until: _u, count: _c, ...rest } = value;
                onChange(kind === "until" ? { ...rest, until: addDays(start, 90) } : kind === "count" ? { ...rest, count: 10 } : rest);
              }}
            >
              <SelectTrigger aria-label="반복 끝" className="h-8 w-32">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="never">계속 반복</SelectItem>
                <SelectItem value="until">날짜까지</SelectItem>
                <SelectItem value="count">횟수만큼</SelectItem>
              </SelectContent>
            </Select>
            {value.until && <DatePicker label="마지막 날" value={value.until} onChange={(until) => patch({ until: until < start ? start : until })} />}
            {value.count && (
              <>
                <Input
                  type="number"
                  min={1}
                  max={999}
                  value={value.count}
                  aria-label="반복 횟수"
                  onChange={(e) => patch({ count: Math.min(999, Math.max(1, Math.floor(Number(e.target.value)) || 1)) })}
                  className="h-8 w-18"
                />
                회
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

const same = (a: Recurrence | null, b: Recurrence | null) =>
  a === b ||
  (!!a && !!b && a.freq === b.freq && a.interval === b.interval && !!a.byWeekday === !!b.byWeekday &&
    (a.byDay ?? []).join() === (b.byDay ?? []).join() && !b.until && !b.count);
