import { useSyncExternalStore } from "react";

export type FeatureId = "notes" | "calendar" | "projects" | "ledger";

export interface Route {
  feature: FeatureId;
  /** 기능 안의 나머지 경로. "#/projects/abc/board"이면 ["abc", "board"] */
  params: string[];
}

const LAST = "last-route";
const FEATURE_IDS: FeatureId[] = ["notes", "calendar", "projects", "ledger"];

function parse(hash: string): Route {
  const [feature, ...params] = hash.replace(/^#\/?/, "").split("/").filter(Boolean).map(decodeURIComponent);
  return { feature: FEATURE_IDS.find((id) => id === feature) ?? "notes", params };
}

if (!location.hash) history.replaceState(null, "", localStorage.getItem(LAST) ?? "#/notes");
let current = parse(location.hash);

const listeners = new Set<() => void>();
window.addEventListener("hashchange", () => {
  current = parse(location.hash);
  localStorage.setItem(LAST, location.hash);
  listeners.forEach((l) => l());
});
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

/** 현재 화면. 주소(#/기능/...)가 원본이라 뒤로 가기와 앱 재시작 뒤에도 유지된다. */
export const useRoute = () => useSyncExternalStore(subscribe, () => current);

export const hrefFor = (feature: FeatureId, ...params: string[]) =>
  `#/${[feature, ...params.map(encodeURIComponent)].join("/")}`;

export function navigate(feature: FeatureId, ...params: string[]) {
  location.hash = hrefFor(feature, ...params);
}

/** 뒤로 가기 기록을 남기지 않고 바꾼다. */
export function replaceRoute(feature: FeatureId, ...params: string[]) {
  location.replace(hrefFor(feature, ...params));
}

/** 어느 화면에서든 메모를 연다. */
export const openNote = (id: string) => navigate("notes", id);
