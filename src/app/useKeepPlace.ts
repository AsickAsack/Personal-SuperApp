import { useEffect } from "react";

/** 사이드바와 목록이 새 폭에 맞춰 자리를 잡을 때까지 */
const SETTLE = 450;

interface Place {
  /** 맨 위에 보이던 것부터 그 바깥 것들까지. 폭이 바뀌며 안쪽이 새로 그려지면 바깥 것을 쓴다. */
  path: Element[];
  offset: number[];
}

/**
 * 접었다 펴거나 돌려서 폭이 바뀌면 글줄과 줄 높이가 달라져 같은 스크롤 위치가 다른 곳이 된다.
 * 스크롤할 때마다 맨 위에 보이던 것을 기억해 두었다가, 폭이 바뀌면 그것이 다시 맨 위에 오게 한다. 모든 화면에 적용된다.
 */
export function useKeepPlace() {
  useEffect(() => {
    const places = new Map<Element, Place>();
    let width = window.innerWidth;
    let until = 0;

    const remember = (box: Element) => {
      const r = box.getBoundingClientRect();
      if (box.scrollTop <= 0 || !r.width) return void places.delete(box);
      const path: Element[] = [];
      for (let el = document.elementFromPoint(r.left + r.width / 2, r.top + 4); el && el !== box; el = el.parentElement) path.push(el);
      // 스크롤하는 칸 밖의 것(위에 뜬 창)이 가리고 있으면 전에 기억한 것을 둔다.
      if (path.length && box.contains(path[0])) places.set(box, { path, offset: path.map((el) => el.getBoundingClientRect().top - r.top) });
    };
    const restore = () => {
      for (const [box, { path, offset }] of places) {
        if (!box.isConnected) {
          places.delete(box);
          continue;
        }
        const at = path.findIndex((el) => el.isConnected);
        if (at >= 0) box.scrollTop += path[at].getBoundingClientRect().top - box.getBoundingClientRect().top - offset[at];
      }
      if (performance.now() < until) requestAnimationFrame(restore);
      else places.forEach((_, box) => remember(box));
    };
    const onScroll = (e: Event) => {
      if (window.innerWidth === width && performance.now() >= until && e.target instanceof Element) remember(e.target);
    };
    const onResize = () => {
      if (window.innerWidth === width) return;
      width = window.innerWidth;
      const running = performance.now() < until;
      until = performance.now() + SETTLE;
      if (!running) restore();
    };
    const stop = () => (until = 0);
    document.addEventListener("scroll", onScroll, { capture: true, passive: true });
    window.addEventListener("resize", onResize);
    window.addEventListener("pointerdown", stop, { capture: true });
    return () => {
      document.removeEventListener("scroll", onScroll, { capture: true });
      window.removeEventListener("resize", onResize);
      window.removeEventListener("pointerdown", stop, { capture: true });
    };
  }, []);
}
