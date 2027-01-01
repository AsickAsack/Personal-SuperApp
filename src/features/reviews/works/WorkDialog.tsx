import { useEffect, useRef, useState } from "react";
import { useRepos } from "@/app/context";
import { DatePicker } from "@/components/DatePicker";
import { Field, ignoreComposingEnter } from "@/components/form";
import { DraftImages, PickImages, useImageDrop } from "@/components/images";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import type { ReviewPhoto, Status, WorkInput } from "@/data/reviews";
import { addDays, today, type Day } from "@/lib/dates";
import { TOUCH } from "@/lib/screen";
import { cn } from "@/lib/utils";
import { Choice, chip, SavedPhotos, useSaveWithPhotos } from "../parts";
import { StarsInput } from "../Stars";
import { CoverField, useCoverDraft } from "./CoverField";
import { dropDraft, keepDraft } from "./drafts";
import { WORK_KINDS } from "./kinds";
import { cleaned, problemOf } from "./model";

export interface Editing {
  isNew: boolean;
  work: WorkInput;
  photos: ReviewPhoto[];
  /** 저장되어 있는 내용. 여기서 바뀌었으면 쓰던 글로 본다. */
  original: WorkInput;
  /** 앱이 꺼지기 전에 쓰던 글을 불러왔다. */
  recovered?: boolean;
}
interface Props {
  editing: Editing;
  /** 플랫폼과 장르에서 전에 직접 적은 것 */
  used: { source: string[]; category: string[] };
  /** 저장하지 않고 닫으면 쓰던 것을 돌려준다. 바뀐 것이 없으면 undefined */
  onClose: (unsaved: WorkInput | undefined) => void;
  onSaved: (id: string) => void;
}

export function WorkDialog(props: Props) {
  // 어떻게 닫든 그때까지 쓴 것을 돌려준다.
  const latest = useRef(props.editing.work);
  const changed = () => JSON.stringify(latest.current) !== JSON.stringify(props.editing.original);
  const close = () => {
    dropDraft();
    props.onClose(changed() ? latest.current : undefined);
  };
  return (
    <Dialog open onOpenChange={(open) => !open && close()}>
      {/* 바깥을 잘못 눌러 쓰던 글과 사진을 잃지 않게 한다. */}
      <DialogContent className="max-w-2xl" aria-describedby={undefined} onInteractOutside={(e) => e.preventDefault()}>
        <WorkForm
          {...props}
          onClose={close}
          onChange={(work) => {
            latest.current = work;
            if (changed()) keepDraft({ isNew: props.editing.isNew, work });
          }}
        />
      </DialogContent>
    </Dialog>
  );
}

function WorkForm({ editing, used, onClose, onSaved, onChange }: Omit<Props, "onClose"> & { onClose: () => void; onChange: (work: WorkInput) => void }) {
  const { reviews: repo } = useRepos();
  const [work, setWork] = useState(editing.work);
  const [resumed, setResumed] = useState(!!editing.recovered);
  const [gone, setGone] = useState<string[]>([]);
  const [tried, setTried] = useState(false);
  const { draft, saving, save } = useSaveWithPhotos();
  const patch = (next: Partial<WorkInput>) => setWork((w) => ({ ...w, ...next }));
  const kind = WORK_KINDS[work.kind];
  const coverDraft = useCoverDraft(kind.portrait ? 2 / 3 : 16 / 9, (cover) => patch({ cover }));
  const cover = work.cover && (work.cover.file || coverDraft.picked) ? work.cover : null;
  // 썸네일이 비어 있으면 붙여 넣은 첫 그림은 썸네일이 된다.
  const drop = useImageDrop((files) => {
    if (!cover) void coverDraft.take(files);
    void draft.add(cover ? files : files.slice(1));
  });
  useEffect(() => onChange(work), [work]);

  const problem = problemOf(work);
  const submit = async () => {
    setTried(true);
    if (problem || saving || coverDraft.loading) return;
    // 링크를 적어 두고 바로 저장을 눌러도 썸네일이 들어가게 한다.
    const linked = coverDraft.link.trim() ? await coverDraft.takeLink() : undefined;
    if (coverDraft.link.trim() && !linked) return;
    const picked = linked?.image ?? coverDraft.picked;
    const at = linked?.cover ?? cover;
    const store = (files: string[]) => {
      const [file, ...rest] = picked ? files : [at?.file, ...files];
      return repo.save({ work: { ...cleaned(work), cover: at && file ? { ...at, file } : null }, newPhotos: rest as string[], gonePhotos: gone });
    };
    if (!(await save(store, picked && [picked.file]))) return;
    dropDraft();
    onSaved(work.id);
  };
  return (
    <form
      className="flex min-w-0 flex-col gap-4"
      onKeyDown={ignoreComposingEnter}
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
      {...drop.handlers}
    >
      <DialogTitle className="truncate pr-8">{editing.isNew ? `${kind.name} 기록하기` : `${kind.name} 기록 고치기`}</DialogTitle>
      {resumed && (
        <p role="status" className="flex items-center justify-between gap-2 rounded-md bg-muted px-3 py-2 text-sm">
          저장하지 못하고 꺼진 글을 불러왔습니다.
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => {
              setWork(editing.original);
              setResumed(false);
              dropDraft();
            }}
          >
            버리기
          </Button>
        </p>
      )}
      <div className={cn("grid gap-3", kind.creator && "sm:grid-cols-[2fr_1fr]")}>
        <Field label={kind.titleLabel} htmlFor="work-title">
          <Input id="work-title" autoFocus={!work.title && !TOUCH} autoComplete="off" value={work.title} aria-invalid={(tried && !work.title.trim()) || undefined} onChange={(e) => patch({ title: e.target.value })} />
        </Field>
        {kind.creator && (
          <Field label={kind.creator} htmlFor="work-creator">
            <Input id="work-creator" autoComplete="off" value={work.creator} onChange={(e) => patch({ creator: e.target.value })} />
          </Field>
        )}
      </div>
      <CoverField portrait={kind.portrait} cover={cover} draft={coverDraft} onChange={(cover) => patch({ cover })} />
      {kind.source && <OpenChoice label={kind.source.label} options={kind.source.options} used={used.source} value={work.source} onChange={(source) => patch({ source })} />}
      <OpenChoice label={kind.category.label} options={kind.category.options} used={used.category} value={work.category} onChange={(category) => patch({ category })} />
      <Tabs value={work.status} onValueChange={(status) => patch({ status: status as Status, ...(status !== "doing" && !work.endedOn && { endedOn: today() }) })}>
        <TabsList className="w-full" aria-label="상태">
          {Object.entries(kind.statuses).map(([id, label]) => (
            <TabsTrigger key={id} value={id} className="flex-1">
              {label}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
      {(kind.dates.start || work.status !== "doing") && (
        <div className="flex flex-wrap gap-3 *:min-w-36 *:flex-1">
          {kind.dates.start && <OptionalDate id="work-start" label={kind.dates.start} value={work.startedOn} onChange={(startedOn) => patch({ startedOn })} />}
          {work.status !== "doing" && <OptionalDate id="work-end" label={work.status === "dropped" && kind.dates.start ? "그만둔 날" : kind.dates.end} value={work.endedOn} onChange={(endedOn) => patch({ endedOn })} />}
        </div>
      )}
      <Field label="별점">
        <StarsInput value={work.rating} onChange={(rating) => patch({ rating })} />
      </Field>
      {kind.texts.map(({ field, label, placeholder, long }) => (
        <Field key={field} label={label} htmlFor={`work-${field}`}>
          <Textarea id={`work-${field}`} placeholder={placeholder} value={work[field]} onChange={(e) => patch({ [field]: e.target.value })} className={cn("leading-relaxed", long ? "min-h-56" : "min-h-20")} />
        </Field>
      ))}
      <Field label="사진">
        <div className={cn("rounded-md border border-dashed border-input px-2 pb-1", drop.over && "border-primary bg-primary/5")}>
          <SavedPhotos photos={editing.photos.filter((p) => !gone.includes(p.id))} onRemove={(id) => setGone((ids) => [...ids, id])} />
          <DraftImages images={draft.images} onRemove={(image) => draft.clear([image])} />
          <div className="mt-1 flex items-center text-xs text-muted-foreground">
            <PickImages label="사진 넣기" onPick={(files) => void draft.add(files)} />
            <span>{kind.portrait ? "장면이나 책 속 사진" : "스크린샷"}</span>
          </div>
        </div>
      </Field>
      {tried && problem && (
        <p role="alert" className="text-sm text-negative">
          {problem}
        </p>
      )}
      <DialogFooter>
        <Button type="button" variant="ghost" onClick={onClose}>
          취소
        </Button>
        <Button type="submit" disabled={saving}>
          {saving ? "저장하는 중" : "저장"}
        </Button>
      </DialogFooter>
    </form>
  );
}

/** 자주 쓰는 것에서 고르거나 직접 적는다. 직접 적은 것은 다음부터 단추로 나온다. */
function OpenChoice({ label, options, used, value, onChange }: { label: string; options: string[]; used: string[]; value: string; onChange: (value: string) => void }) {
  const [known] = useState(() => [...new Set([...options, ...used])]);
  const [typing, setTyping] = useState(() => !!value && !known.includes(value));
  return (
    <Field label={label}>
      <Choice
        label={label}
        options={known.map((o) => ({ value: o, label: o }))}
        value={typing ? null : value || null}
        onChange={(next) => {
          setTyping(false);
          onChange(next ?? "");
        }}
      >
        <button
          type="button"
          aria-pressed={typing}
          className={chip}
          onClick={() => {
            setTyping(!typing);
            onChange("");
          }}
        >
          직접 적기
        </button>
      </Choice>
      {typing && <Input autoFocus aria-label={`${label} 직접 적기`} autoComplete="off" value={value} onChange={(e) => onChange(e.target.value)} />}
    </Field>
  );
}

function OptionalDate({ id, label, value, onChange }: { id: string; label: string; value: Day | null; onChange: (day: Day | null) => void }) {
  return (
    <Field label={label} htmlFor={id}>
      <DatePicker
        id={id}
        label={label}
        value={value}
        onChange={onChange}
        icon
        className="h-9 w-full touch:h-10"
        presets={[
          { label: "어제", pick: () => onChange(addDays(today(), -1)) },
          { label: "오늘", pick: () => onChange(today()) },
          { label: "비우기", pick: () => onChange(null) },
        ]}
      />
    </Field>
  );
}
