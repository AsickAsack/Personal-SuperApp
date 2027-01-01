import type { FoodData, Photo, Place, Visit, Way } from "@/data/food";
import type { Day } from "@/lib/dates";
import { hangulIncludes } from "@/lib/hangul";

export const KINDS = ["한식", "고기", "해산물", "분식", "중식", "일식", "양식", "아시안", "치킨", "피자", "버거", "카페", "디저트", "술집", "기타"];
export const WAYS: Record<Way, string> = { dine: "매장", delivery: "배달", takeout: "포장" };
/** 또 갈지를 묻고 보여 주는 말. 배달과 포장은 가는 것이 아니다. */
export const againLabel = (way: Way, yes: boolean) => (way === "dine" ? (yes ? "또 갈래요" : "안 갈래요") : yes ? "또 시킬래요" : "안 시킬래요");

/** 반 개 단위의 별점을 화면에 보이는 숫자로 */
export const score = (rating: number) => (rating / 2).toFixed(1);

/** 목록의 한 칸. 기록에서 계산한 것을 함께 담는다. */
export interface PlaceSummary {
  place: Place;
  /** 최근에 먹은 것부터 */
  visits: Visit[];
  /** 별점을 매긴 기록의 평균(반 개 단위) */
  rating: number | null;
  /** 가장 최근에 정한 "또 갈지" */
  again: boolean | null;
  ways: Way[];
  region: string;
  lastDate: Day | null;
  cover: Photo | undefined;
}

export function summarize({ places, visits }: FoodData): PlaceSummary[] {
  const byPlace = new Map<string, Visit[]>();
  for (const v of visits) {
    const list = byPlace.get(v.placeId);
    if (list) list.push(v);
    else byPlace.set(v.placeId, [v]);
  }
  return places.map((place) => {
    const mine = byPlace.get(place.id) ?? [];
    const rated = mine.flatMap((v) => v.rating ?? []);
    return {
      place,
      visits: mine,
      rating: rated.length ? rated.reduce((a, b) => a + b, 0) / rated.length : null,
      again: mine.find((v) => v.again !== null)?.again ?? null,
      ways: (Object.keys(WAYS) as Way[]).filter((w) => mine.some((v) => v.way === w)),
      region: regionOf(place.address),
      lastDate: mine[0]?.date ?? null,
      cover: mine.find((v) => v.photos.length)?.photos[0],
    };
  });
}

const PROVINCE = /^(서울|부산|대구|인천|광주|대전|울산|세종|경기|강원|충북|충남|전북|전남|경북|경남|제주)(특별시|광역시|특별자치시|특별자치도|도|시)?$/;
const LONG: Record<string, string> = { 충청북도: "충북", 충청남도: "충남", 전라북도: "전북", 전라남도: "전남", 경상북도: "경북", 경상남도: "경남" };
/** 주소의 시도와 시군구. "서울특별시 마포구 와우산로 1"이면 "서울 마포구". 알 수 없으면 빈 글 */
export function regionOf(address: string) {
  const words = address.trim().split(/\s+/);
  const province = LONG[words[0]] ?? words[0].match(PROVINCE)?.[1];
  const city = words[province ? 1 : 0];
  return [province, /^[가-힣]{1,4}(시|군|구)$/.test(city ?? "") ? city : undefined].filter(Boolean).join(" ");
}

export type Sort = "recent" | "rating" | "count";
export const SORTS: Record<Sort, string> = { recent: "최근순", rating: "별점순", count: "자주 먹은 순" };
export interface Filter {
  query: string;
  kind: string | null;
  region: string | null;
  way: Way | null;
  /** 또 갈 곳만 */
  again: boolean;
  sort: Sort;
}
export const NO_FILTER: Filter = { query: "", kind: null, region: null, way: null, again: false, sort: "recent" };
export const isFiltered = (f: Filter) => !!(f.query.trim() || f.kind || f.region || f.way || f.again);

export const matches = ({ place, visits }: PlaceSummary, query: string) => {
  const text = [place.name, place.kind, place.address, ...visits.flatMap((v) => [v.menu, v.comment])].join("\n");
  return query.trim().split(/\s+/).filter(Boolean).every((word) => hangulIncludes(text, word));
};

export function pick(all: PlaceSummary[], f: Filter) {
  const recent = (a: PlaceSummary, b: PlaceSummary) => (b.lastDate ?? "").localeCompare(a.lastDate ?? "") || b.place.createdAt - a.place.createdAt;
  const order: Record<Sort, (a: PlaceSummary, b: PlaceSummary) => number> = {
    recent,
    rating: (a, b) => (b.rating ?? 0) - (a.rating ?? 0) || recent(a, b),
    count: (a, b) => b.visits.length - a.visits.length || recent(a, b),
  };
  return all
    .filter((p) => (!f.kind || p.place.kind === f.kind) && (!f.region || p.region === f.region) && (!f.way || p.ways.includes(f.way)) && (!f.again || p.again === true) && matches(p, f.query))
    .sort(order[f.sort]);
}

/** 지도 앱이 공유하거나 복사해 준 글에서 읽은 가게 */
export interface SharedPlace {
  name: string;
  address: string;
  mapUrl: string;
}

const ADDRESS = /^(대한민국\s+)?(서울|부산|대구|인천|광주|대전|울산|세종|경기|강원|충북|충남|충청|전북|전남|전라|경북|경남|경상|제주)\S*\s+\S/;
/**
 * 네이버 지도는 "[네이버 지도]", 가게 이름, 주소, 링크를 한 줄씩 준다고 알려져 있다. 다른 지도 앱은 일부만 주기도 하고 순서도 달라서,
 * 줄의 모양으로 가려내고 모르는 것은 비워 둔다.
 */
export function parseShared(text: string): SharedPlace {
  const mapUrl = text.match(/https?:\/\/[^\s<>"]+/)?.[0] ?? "";
  const lines = text
    .normalize("NFC")
    .replace(/https?:\/\/[^\s<>"]+/g, "\n")
    .replace(/[[(]\s*(네이버\s*지도|NAVER\s*Maps?|카카오\s*맵|Google\s*(지도|Maps))\s*[\])]/gi, "\n")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
  const address = lines.find((line) => ADDRESS.test(line)) ?? "";
  return { name: (lines.find((line) => line !== address) ?? "").slice(0, 100), address: address.replace(/^대한민국\s+/, ""), mapUrl };
}

/** 저장한 링크를 여는 단추의 이름 */
export function linkLabel(url: string) {
  const host = url.match(/^https?:\/\/([^/?#:]+)/i)?.[1].toLowerCase() ?? "";
  if (/(^|\.)naver\.(me|com)$/.test(host)) return "네이버 지도";
  if (/(^|\.)(kakao\.com|kko\.to|kko\.kakao\.com)$/.test(host)) return "카카오맵";
  if (/(^|\.)(goo\.gl|google\.com|google\.co\.kr)$/.test(host)) return "구글 지도";
  return "링크";
}
export const isLink = (url: string) => /^https?:\/\/\S+\.\S+$/i.test(url);
/** 이름으로 네이버 지도를 찾는 주소 */
export const naverSearch = (name: string, region = "") => `https://map.naver.com/p/search/${encodeURIComponent(`${region} ${name}`.trim())}`;
