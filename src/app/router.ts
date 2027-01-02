import { useSyncExternalStore } from "react";
import { DEFAULT_SPACE } from "@/data/spaces";

export type FeatureId = "notes" | "calendar" | "projects" | "ledger" | "reviews";

export interface Route {
  /** 지금 공간의 id. 주소에 함께 적으므로 뒤로 가기를 누르면 공간도 되돌아간다. */
  space: string;
  feature: FeatureId;
  /** 기능 안의 나머지 경로. "#/@<공간>/projects/abc/board"이면 ["abc", "board"] */
  params: string[];
}

const LAST = "last-route";
const START = "start-screen";
const FEATURE_IDS: FeatureId[] = ["notes", "calendar", "projects", "ledger", "reviews"];
/** 열어 둔 것이 공간마다 다른 기능. 공간을 바꾸면 그 공간에서 마지막으로 보던 곳을 연다. */
const REMEMBERED: FeatureId[] = ["notes", "projects"];
const placeKey = (space: string, feature: FeatureId) => `last-place:${space}:${feature}`;

const format = ({ space, feature, params }: Route) => `#/${[`@${space}`, feature, ...params].map(encodeURIComponent).join("/").replace("%40", "@")}`;

/** 공간이 없는 주소는 지금 공간으로 본다. */
function parse(hash: string, space: string): Route {
  const parts = hash.replace(/^#\/?/, "").split("/").filter(Boolean).map(decodeURIComponent);
  if (parts[0]?.startsWith("@")) space = parts.shift()!.slice(1);
  const [feature, ...params] = parts;
  return { space, feature: FEATURE_IDS.find((id) => id === feature) ?? "notes", params };
}

function read(space: string): Route {
  const route = parse(location.hash, space);
  const full = format(route);
  // 뒤로 가기가 공간까지 기억하도록 주소를 늘 온전하게 적어 둔다.
  if (location.hash !== full) history.replaceState(null, "", full);
  localStorage.setItem(LAST, full);
  if (REMEMBERED.includes(route.feature)) localStorage.setItem(placeKey(route.space, route.feature), JSON.stringify(route.params));
  return route;
}

const last = localStorage.getItem(LAST) ?? "";
const lastSpace = parse(last, DEFAULT_SPACE).space;

/** 앱을 켰을 때 여는 화면. "last"는 마지막에 보던 곳 */
export type StartScreen = FeatureId | "last";
/** 이 기기에만 저장한다. 폰과 PC에서 먼저 보고 싶은 것이 다를 수 있다. */
const getStartScreen = (): StartScreen => FEATURE_IDS.find((id) => id === localStorage.getItem(START)) ?? "last";

// 새로 고침이면 주소가 남아 있어 보던 곳을 그대로 둔다. 공간은 늘 마지막에 쓰던 공간이다.
if (!location.hash) {
  const start = getStartScreen();
  history.replaceState(null, "", start === "last" ? last || "#/notes" : format({ space: lastSpace, feature: start, params: [] }));
}
let current = read(lastSpace);

const listeners = new Set<() => void>();
window.addEventListener("hashchange", () => {
  current = read(current.space);
  listeners.forEach((l) => l());
});
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

/** 현재 화면. 주소(#/@공간/기능/...)가 원본이라 뒤로 가기와 앱 재시작 뒤에도 유지된다. */
export const useRoute = () => useSyncExternalStore(subscribe, () => current);

export const useStartScreen = () => useSyncExternalStore(subscribe, getStartScreen);
export function setStartScreen(screen: StartScreen) {
  localStorage.setItem(START, screen);
  listeners.forEach((l) => l());
}

/** 지금 공간 안의 주소 */
export const hrefFor = (feature: FeatureId, ...params: string[]) => format({ space: current.space, feature, params });

export function navigate(feature: FeatureId, ...params: string[]) {
  location.hash = hrefFor(feature, ...params);
}

/** 뒤로 가기 기록을 남기지 않고 바꾼다. */
export function replaceRoute(feature: FeatureId, ...params: string[]) {
  location.replace(hrefFor(feature, ...params));
}

/** 어느 화면에서든 메모를 연다. */
export const openNote = (id: string) => navigate("notes", id);

/** 같은 기능을 보는 채로 공간만 바꾼다. */
export function switchSpace(space: string) {
  if (space === current.space) return;
  const { feature, params } = current;
  const place = REMEMBERED.includes(feature) ? (JSON.parse(localStorage.getItem(placeKey(space, feature)) ?? "[]") as string[]) : params;
  location.hash = format({ space, feature, params: place });
}
