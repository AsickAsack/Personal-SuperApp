import { ExternalLink, MapPin, X } from "lucide-react";
import { useEffect, useMemo, useState, type ClipboardEvent } from "react";
import { toast } from "sonner";
import { useRepos } from "@/app/context";
import { DateStepper } from "@/components/DatePicker";
import { Field, ignoreComposingEnter, MoneyInput } from "@/components/form";
import { DraftImages, PickImages, useDraftImages, useImageDrop, useSaveImages } from "@/components/images";
import { Collapse } from "@/components/motion";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import type { Photo, PlaceInput, VisitInput, Way } from "@/data/food";
import { today } from "@/lib/dates";
import { hangulIncludes } from "@/lib/hangul";
import { openExternal } from "@/lib/openExternal";
import { TOUCH } from "@/lib/screen";
import { cn } from "@/lib/utils";
import { againLabel, isLink, KINDS, naverSearch, parseShared, regionOf, type PlaceSummary, type SharedPlace, WAYS } from "./model";
import { Choice, Cover, FoodMap } from "./parts";
import { clearWaitingPlace, useWaitingPlace } from "./shared";
import { StarsInput } from "./Stars";

/** 창에서 고치는 것. place가 있으면 가게 칸이, visit이 있으면 먹은 기록 칸이 보인다. */
export interface Editing {
  title: string;
  place?: PlaceInput;
  visit?: VisitInput & { photos: Photo[] };
}
const LAST_WAY = "food-last-way";
const emptyVisit = (placeId: string, way = (localStorage.getItem(LAST_WAY) as Way | null) ?? "dine") => ({ id: crypto.randomUUID(), placeId, date: today(), way, menu: "", rating: null, comment: "", amount: null, again: null, photos: [] });

export function newEntry(from: Partial<SharedPlace> = {}): Editing {
  const id = crypto.randomUUID();
  return { title: "맛집 기록하기", place: { id, name: "", kind: "", address: "", lat: null, lng: null, mapUrl: "", ...from }, visit: emptyVisit(id) };
}
/** 이미 있는 가게에 기록을 더한다. 지난번에 먹은 방식으로 시작한다. */
export const newVisit = ({ place, visits }: PlaceSummary): Editing => ({ title: `${place.name}, 먹은 기록`, visit: emptyVisit(place.id, visits[0]?.way) });

export function EntryDialog({ editing, places, onClose, onSaved }: { editing: Editing; places: PlaceSummary[]; onClose: () => void; onSaved: (placeId: string) => void }) {
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      {/* 바깥을 잘못 눌러 쓰던 글과 사진을 잃지 않게 한다. */}
      <DialogContent className="max-w-xl" aria-describedby={undefined} onInteractOutside={(e) => e.preventDefault()}>
        <EntryForm editing={editing} places={places} onClose={onClose} onSaved={onSaved} />
      </DialogContent>
    </Dialog>
  );
}

function EntryForm({ editing, places, onClose, onSaved }: Parameters<typeof EntryDialog>[0]) {
  const { food: repo } = useRepos();
  const [title, setTitle] = useState(editing.title);
  const [place, setPlace] = useState(editing.place);
  const [visit, setVisit] = useState(editing.visit);
  const [gone, setGone] = useState<string[]>([]);
  const [tried, setTried] = useState(false);
  const [saving, setSaving] = useState(false);
  const draft = useDraftImages();
  const saveImages = useSaveImages();
  const drop = useImageDrop((files) => visit && void draft.add(files));
  const patch = (next: Partial<PlaceInput>) => setPlace((p) => p && { ...p, ...next });
  const patchVisit = (next: Partial<VisitInput>) => setVisit((v) => v && { ...v, ...next });

  // 폼을 열어 둔 채 지도 앱에 가서 공유해 온 가게를 여기에 채운다.
  const waiting = useWaitingPlace();
  useEffect(() => {
    if (!waiting || !place) return;
    patch(filled(place, waiting));
    clearWaitingPlace();
  }, [waiting, place]);

  const same = useMemo(() => {
    const name = place?.name.trim();
    if (!name || !visit || places.some((p) => p.place.id === place?.id)) return [];
    return places.filter((p) => hangulIncludes(p.place.name, name)).slice(0, 3);
  }, [place?.name, place?.id, !!visit, places]);

  const problem = place && !place.name.trim() ? "가게 이름을 적어 주세요." : place?.mapUrl.trim() && !isLink(place.mapUrl.trim()) ? "링크는 https://로 시작해야 합니다." : null;
  const submit = async () => {
    setTried(true);
    if (problem || saving) return;
    setSaving(true);
    const clean = (text: string) => text.trim().normalize("NFC");
    const change = {
      place: place && { ...place, name: clean(place.name), address: clean(place.address), mapUrl: place.mapUrl.trim() },
      visit: visit && { ...visit, menu: clean(visit.menu), comment: clean(visit.comment) },
      gonePhotos: gone,
    };
    const save = (newPhotos: string[]) => repo.save({ ...change, newPhotos });
    // 저장하지 못하면 쓰던 글과 사진을 그대로 둔다.
    const saved = draft.images.length
      ? await saveImages(draft.images.map((i) => i.file), save)
      : await save([]).then(() => true, () => void toast.error("저장하지 못했습니다. 다시 시도해 주세요."));
    setSaving(false);
    if (!saved) return;
    if (visit) localStorage.setItem(LAST_WAY, visit.way);
    onSaved((place?.id ?? visit?.placeId)!);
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
      <DialogTitle className="truncate pr-8">{title}</DialogTitle>
      {place && (
        <>
          <Field label="가게 이름" htmlFor="food-name">
            <Input id="food-name" autoFocus={!place.name && !TOUCH} autoComplete="off" value={place.name} aria-invalid={(tried && !place.name.trim()) || undefined} onChange={(e) => patch({ name: e.target.value })} />
            {same.map((p) => (
              <button
                key={p.place.id}
                type="button"
                className="flex items-center gap-2 rounded-md bg-muted p-1.5 text-left text-sm outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring"
                onClick={() => {
                  setTitle(newVisit(p).title);
                  patchVisit({ placeId: p.place.id });
                  setPlace(undefined);
                }}
              >
                <Cover file={p.cover?.file} className="size-9 rounded" />
                <span className="min-w-0 flex-1 truncate">{p.place.name}</span>
                <span className="shrink-0 pr-1 text-xs text-primary">이 가게에 기록 추가</span>
              </button>
            ))}
          </Field>
          <Field label="종류">
            <Choice label="종류" options={KINDS.map((k) => ({ value: k, label: k }))} value={place.kind || null} onChange={(kind) => patch({ kind: kind ?? "" })} />
          </Field>
        </>
      )}
      {visit && (
        <>
          <Tabs value={visit.way} onValueChange={(way) => patchVisit({ way: way as Way })}>
            <TabsList className="w-full" aria-label="먹은 방식">
              {Object.entries(WAYS).map(([id, label]) => (
                <TabsTrigger key={id} value={id} className="flex-1">
                  {label}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
          <Field label="별점">
            <StarsInput value={visit.rating} onChange={(rating) => patchVisit({ rating })} />
          </Field>
          <Choice
            label="또 갈지"
            options={[true, false].map((yes) => ({ value: yes ? "yes" : "no", label: againLabel(visit.way, yes) }))}
            value={visit.again === null ? null : visit.again ? "yes" : "no"}
            onChange={(v) => patchVisit({ again: v === null ? null : v === "yes" })}
          />
          <div className="grid gap-3 sm:grid-cols-[2fr_1fr]">
            <Field label="메뉴" htmlFor="food-menu">
              <Input id="food-menu" autoComplete="off" value={visit.menu} onChange={(e) => patchVisit({ menu: e.target.value })} />
            </Field>
            <Field label="금액" htmlFor="food-amount">
              <MoneyInput id="food-amount" inputMode={TOUCH ? "numeric" : "text"} value={visit.amount} onChange={(amount) => patchVisit({ amount })} />
            </Field>
          </div>
          <Field label="코멘트" htmlFor="food-comment">
            <div className={cn("rounded-md border border-input focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/25", drop.over && "border-primary bg-primary/5")}>
              <Textarea id="food-comment" value={visit.comment} onChange={(e) => patchVisit({ comment: e.target.value })} className="min-h-20 border-0 bg-transparent focus-visible:ring-0 dark:bg-transparent" />
              <div className="px-2 pb-2">
                <SavedPhotos photos={visit.photos.filter((p) => !gone.includes(p.id))} onRemove={(id) => setGone((ids) => [...ids, id])} />
                <DraftImages images={draft.images} onRemove={(image) => draft.clear([image])} />
                <div className="mt-1 -ml-1 flex items-center text-xs text-muted-foreground">
                  <PickImages label="음식 사진 넣기" onPick={(files) => void draft.add(files)} />
                  <span>사진</span>
                </div>
              </div>
            </div>
          </Field>
          <Field label="날짜" htmlFor="food-date">
            <DateStepper id="food-date" label="날짜" value={visit.date} onChange={(date) => patchVisit({ date })} />
          </Field>
        </>
      )}
      {place && <Location place={place} onChange={patch} />}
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

/** 공유받은 것으로 채울 칸. 이미 적은 이름은 바꾸지 않는다. */
const filled = (place: PlaceInput, { name, address, mapUrl }: SharedPlace): Partial<PlaceInput> => ({
  ...(!place.name.trim() && name && { name }),
  ...(address && { address }),
  ...(mapUrl && { mapUrl }),
});

function Location({ place, onChange }: { place: PlaceInput; onChange: (next: Partial<PlaceInput>) => void }) {
  const at = place.lat !== null && place.lng !== null ? { lat: place.lat, lng: place.lng } : null;
  const [open, setOpen] = useState(false);
  const pins = useMemo(() => (at ? [{ id: "here", name: place.name.trim() || "찍은 곳", text: "", ...at }] : []), [at?.lat, at?.lng, place.name]);
  /** 지도에서 복사한 글을 통째로 붙여 넣으면 이름과 주소까지 나눠 넣는다. */
  const paste = (e: ClipboardEvent) => {
    const text = e.clipboardData.getData("text/plain");
    if (!/https?:\/\//.test(text) || !/\s/.test(text.trim())) return;
    e.preventDefault();
    onChange(filled(place, parseShared(text)));
  };
  return (
    <div className="flex flex-col gap-3 border-t pt-4">
      <div className="flex min-h-8 flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-medium">
          위치 <span className="font-normal text-muted-foreground">선택</span>
        </p>
        {place.name.trim() && (
          <Button type="button" variant="ghost" size="sm" onClick={() => void openExternal(naverSearch(place.name.trim(), regionOf(place.address)))}>
            <ExternalLink /> 네이버 지도에서 찾기
          </Button>
        )}
      </div>
      <Field label="지도 링크" htmlFor="food-link" hint={TOUCH ? "지도 앱의 공유에서 Dovle을 고르면 저절로 채워집니다." : "지도에서 공유로 복사한 글을 붙여 넣으면 됩니다."}>
        <Input id="food-link" type="text" inputMode="url" autoComplete="off" value={place.mapUrl} onPaste={paste} onChange={(e) => onChange({ mapUrl: e.target.value })} />
      </Field>
      <Field label="주소" htmlFor="food-address">
        <Input id="food-address" autoComplete="off" placeholder="서울 마포구" value={place.address} onChange={(e) => onChange({ address: e.target.value })} />
      </Field>
      <div className="flex gap-2">
        <Button type="button" variant="outline" size="sm" aria-expanded={open} onClick={() => setOpen(!open)}>
          <MapPin /> {open ? "지도 접기" : at ? "핀 옮기기" : "지도에 핀 찍기"}
        </Button>
        {at && (
          <Button type="button" variant="ghost" size="sm" className="text-muted-foreground" onClick={() => onChange({ lat: null, lng: null })}>
            <X /> 핀 지우기
          </Button>
        )}
      </div>
      <Collapse open={open}>
        <FoodMap label="핀 찍을 지도" pins={pins} onPick={(next) => onChange(next)} className="h-72 rounded-md border" />
        <p className="mt-1.5 text-xs text-muted-foreground">{at ? "핀을 끌거나 다른 곳을 눌러 옮깁니다." : "가게가 있는 곳을 누르세요."}</p>
      </Collapse>
    </div>
  );
}

function SavedPhotos({ photos, onRemove }: { photos: Photo[]; onRemove: (id: string) => void }) {
  if (!photos.length) return null;
  return (
    <ul aria-label="저장한 사진" className="mt-2 grid grid-cols-[repeat(auto-fill,minmax(5.5rem,1fr))] gap-2">
      {photos.map((photo, i) => (
        <li key={photo.id} className="relative aspect-square">
          <Cover file={photo.file} className="size-full rounded-md border" />
          <Button type="button" size="icon-xs" variant="secondary" aria-label={`저장한 사진 ${i + 1} 빼기`} className="absolute top-1 right-1 rounded-full shadow-sm" onClick={() => onRemove(photo.id)}>
            <X />
          </Button>
        </li>
      ))}
    </ul>
  );
}
