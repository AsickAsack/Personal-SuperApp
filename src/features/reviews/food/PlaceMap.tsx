import { LngLatBounds, Map as MapView, Marker, NavigationControl, setWorkerUrl, type StyleSpecification } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import "./map.css";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?url";
import { LocateFixed, MapPinOff } from "lucide-react";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { isTauri } from "@/data/db";
import { cn } from "@/lib/utils";

// 맥 앱의 주소(tauri://)에서는 라이브러리가 이 파일을 blob:으로 감싸 띄운다. 그래서 tauri.conf.json의 worker-src에 blob:이 있어야 한다.
setWorkerUrl(workerUrl);

/** 키도 가입도 필요 없는 공개 지도(https://openfreemap.org). tauri.conf.json의 connect-src에도 있어야 한다. */
const STYLE = "https://tiles.openfreemap.org/styles/liberty";
const LAST_VIEW = "food-map-view";
const SEOUL = { center: [126.978, 37.5665] as [number, number], zoom: 10 };
/** 컴퓨터의 앱 창은 위치를 묻지 못하는 것이 있어 폰과 브라우저에서만 쓴다. */
const CAN_LOCATE = "geolocation" in navigator && (!isTauri() || /Android/.test(navigator.userAgent));

export interface At {
  lat: number;
  lng: number;
}
export interface Pin extends At {
  id: string;
  name: string;
  /** 핀 안에 적는 짧은 글 */
  text: string;
}

const lastView = () => {
  try {
    return { ...SEOUL, ...JSON.parse(localStorage.getItem(LAST_VIEW) ?? "{}") };
  } catch {
    return SEOUL;
  }
};

/** 이름을 한글로 보인다. 원래 모양은 로마자와 한글을 함께 적는다. */
const inKorean = (_: StyleSpecification | undefined, next: StyleSpecification): StyleSpecification => ({
  ...next,
  layers: next.layers.map((layer) =>
    layer.type === "symbol" && JSON.stringify(layer.layout?.["text-field"] ?? "").includes("name")
      ? { ...layer, layout: { ...layer.layout, "text-field": ["coalesce", ["get", "name:ko"], ["get", "name"]] } }
      : layer,
  ),
});

interface Props {
  pins: Pin[];
  selected?: string;
  onSelect?: (id: string | undefined) => void;
  /** 있으면 누른 곳에 핀을 찍고, 찍은 핀을 끌어 옮긴다. */
  onPick?: (at: At) => void;
  label: string;
  className?: string;
}

export function PlaceMap({ pins, selected, onSelect, onPick, label, className }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<MapView>();
  const [failed, setFailed] = useState<"load" | "draw">();
  const [attempt, setAttempt] = useState(0);
  const [locating, setLocating] = useState(false);
  const pressed = useEffectEvent((at: At) => (onPick ? onPick(at) : onSelect?.(undefined)));
  const choose = useEffectEvent((id: string) => onSelect?.(id));
  const moved = useEffectEvent((at: At) => onPick?.(at));
  const start = useEffectEvent(() => {
    const view = lastView();
    if (pins.length === 1) return { center: [pins[0].lng, pins[0].lat] as [number, number], zoom: 15 };
    if (pins.length > 1) {
      const bounds = new LngLatBounds();
      pins.forEach((p) => bounds.extend([p.lng, p.lat]));
      return { bounds, fitBoundsOptions: { padding: 56, maxZoom: 15 } };
    }
    return view;
  });

  useEffect(() => {
    let created: MapView;
    try {
      created = new MapView({ container: box.current!, ...start(), dragRotate: false, pitchWithRotate: false, touchPitch: false, attributionControl: { compact: true }, localIdeographFontFamily: getComputedStyle(document.body).fontFamily });
    } catch (error) {
      console.warn("지도를 그리지 못했습니다", error);
      setFailed("draw");
      return;
    }
    created.touchZoomRotate.disableRotation();
    // 진단용(main에는 올리지 않는다)
    {
      const note: Record<string, unknown> = { origin: globalThis.origin, loc: location.href.slice(0, 40), worker: new URL(workerUrl, location.href).href, frames: 0, renders: 0, data: 0, errors: [] as string[] };
      const gl = created.getCanvas().getContext("webgl2") as WebGL2RenderingContext | null;
      const info = gl?.getExtension("WEBGL_debug_renderer_info");
      note.gl = gl ? [gl.getParameter(gl.VERSION), info && gl.getParameter(info.UNMASKED_RENDERER_WEBGL)] : "없음";
      const tick = () => { (note.frames as number)++; requestAnimationFrame(tick); };
      tick();
      for (const name of ["style.load", "load", "idle", "webglcontextlost"] as const) created.on(name as "load", () => (note[name] = Math.round(performance.now())));
      created.on("error", (e) => void (note.errors as string[]).push(e.error?.message ?? "?"));
      created.on("sourcedata", () => void (note.data as number)++);
      addEventListener("securitypolicyviolation", (e) => void (note.errors as string[]).push(`CSP ${e.violatedDirective} ${e.blockedURI}`));
      created.on("render", () => {
        (note.renders as number)++;
        if (!gl) return;
        const px = new Uint8Array(4);
        gl.readPixels(gl.drawingBufferWidth >> 1, gl.drawingBufferHeight >> 1, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
        note.pixel = [...px].join(",");
        note.size = [gl.drawingBufferWidth, gl.drawingBufferHeight, gl.getError()].join(",");
      });
      const red = document.createElement("canvas");
      red.width = red.height = 60;
      red.style.cssText = "position:absolute;left:8px;top:8px;z-index:5;width:60px;height:60px";
      const g = red.getContext("webgl2");
      g?.clearColor(1, 0, 0, 1);
      g?.clear(g.COLOR_BUFFER_BIT);
      box.current!.parentElement!.append(red);
      const out = document.createElement("p");
      out.style.cssText = "position:absolute;left:80px;top:4px;z-index:5;font-size:9px;width:300px;word-break:break-all";
      box.current!.parentElement!.append(out);
      setInterval(() => (out.textContent = `진단 ${JSON.stringify({ ...note, loaded: created.loaded(), style: created.isStyleLoaded(), tiles: created.areTilesLoaded() })}`), 1000);
    }
    created.addControl(new NavigationControl({ showCompass: false }), "top-right");
    created.on("click", (e) => pressed({ lat: e.lngLat.lat, lng: e.lngLat.lng }));
    created.on("moveend", () => localStorage.setItem(LAST_VIEW, JSON.stringify({ center: created.getCenter().toArray(), zoom: created.getZoom() })));
    setMap(created);
    return () => {
      created.remove();
      setMap(undefined);
    };
  }, []);

  useEffect(() => {
    if (!map) return;
    // 지도 조각 몇 개를 못 받은 것은 그대로 두고, 바탕을 아예 못 받았을 때만 알린다.
    let loaded = false;
    const onLoad = () => {
      loaded = true;
      setFailed(undefined);
    };
    const onError = ({ error }: { error: { message: string } }) => {
      console.warn("지도를 받지 못했습니다", error.message);
      if (!loaded) setFailed("load");
    };
    map.on("style.load", onLoad);
    map.on("error", onError);
    map.setStyle(STYLE, { transformStyle: inKorean, diff: false });
    return () => {
      map.off("style.load", onLoad);
      map.off("error", onError);
    };
  }, [map, attempt]);

  useEffect(() => {
    if (!map) return;
    const markers = pins.map((pin) => {
      const on = pin.id === selected;
      const el = document.createElement("button");
      el.type = "button";
      el.setAttribute("aria-label", pin.name);
      el.className = "group z-0 flex cursor-pointer flex-col items-center outline-none aria-pressed:z-10";
      el.setAttribute("aria-pressed", String(on));
      const head = document.createElement("span");
      head.className =
        "grid h-7 min-w-7 place-items-center rounded-full border-2 border-background bg-primary px-1.5 text-xs font-semibold text-primary-foreground tabular-nums shadow-md group-focus-visible:ring-2 group-focus-visible:ring-ring group-aria-pressed:bg-foreground group-aria-pressed:text-background";
      head.textContent = pin.text;
      const tail = document.createElement("span");
      tail.className = "-mt-px h-2 w-0.5 bg-primary group-aria-pressed:bg-foreground";
      el.append(head, tail);
      const marker = new Marker({ element: el, anchor: "bottom", draggable: !!onPick }).setLngLat([pin.lng, pin.lat]).addTo(map);
      // 라이브러리가 붙이는 이름 대신 가게 이름을 읽어 준다.
      el.setAttribute("aria-label", pin.name);
      el.addEventListener("click", (e) => {
        e.stopPropagation();
        choose(pin.id);
      });
      marker.on("dragend", () => moved(marker.getLngLat()));
      return marker;
    });
    return () => markers.forEach((m) => m.remove());
  }, [map, pins, selected, !!onPick]);

  // 밖에서 고치거나 현재 위치로 찍은 핀이 화면 밖이면 그리로 옮긴다.
  const only = pins.length === 1 ? pins[0] : undefined;
  useEffect(() => {
    if (map && only && !map.getBounds().contains([only.lng, only.lat])) map.easeTo({ center: [only.lng, only.lat], zoom: Math.max(15, map.getZoom()) });
  }, [map, only?.lat, only?.lng]);

  const locate = () => {
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setLocating(false);
        map?.easeTo({ center: [coords.longitude, coords.latitude], zoom: 16 });
        onPick?.({ lat: coords.latitude, lng: coords.longitude });
      },
      (error) => {
        setLocating(false);
        toast.error(error.code === error.PERMISSION_DENIED ? "위치 권한이 꺼져 있습니다. 폰 설정에서 Dovle의 위치를 허용해 주세요." : "현재 위치를 알아내지 못했습니다. 지도를 눌러 찍어 주세요.");
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 },
    );
  };

  return (
    <div role="group" aria-label={label} className={cn("food-map relative isolate overflow-hidden bg-muted", className)}>
      <div ref={box} className="absolute! inset-0" />
      {CAN_LOCATE && !failed && (onPick || onSelect) && (
        <Button type="button" size="sm" variant="secondary" disabled={locating} className="absolute top-2.5 left-2.5 border bg-background shadow-sm" onClick={locate}>
          <LocateFixed /> {locating ? "찾는 중" : "현재 위치"}
        </Button>
      )}
      {failed && (
        <div className="absolute inset-0 grid place-content-center justify-items-center gap-2 bg-muted px-4 text-center text-sm text-muted-foreground">
          <MapPinOff className="size-5" />
          {failed === "draw" ? "이 기기에서는 지도를 그릴 수 없습니다." : "지도를 받지 못했습니다. 인터넷 연결을 확인해 주세요."}
          {failed === "load" && (
            <Button type="button" size="sm" variant="outline" onClick={() => setAttempt((n) => n + 1)}>
              다시 받기
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
