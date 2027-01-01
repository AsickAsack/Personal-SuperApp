import { useEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { compact, won } from "./format";

const PAD = { top: 18, right: 8, bottom: 22, left: 56 };

function useWidth() {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const observer = new ResizeObserver(([e]) => setWidth(Math.floor(e.contentRect.width)));
    observer.observe(ref.current!);
    return () => observer.disconnect();
  }, []);
  return [ref, width] as const;
}

/** 0을 포함하고 끝이 깔끔한 눈금 */
export function ticks(min: number, max: number): number[] {
  const span = Math.max(max, 0) - Math.min(min, 0) || 10_000;
  const raw = span / 4;
  const unit = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * unit).find((s) => s >= raw)!;
  const out: number[] = [];
  for (let v = Math.floor(Math.min(min, 0) / step) * step; ; v += step) {
    out.push(v);
    if (v >= max && out.length > 1) return out;
  }
}

interface Series {
  name: string;
  color: string;
  values: number[];
  /** 비교용 선은 뒤로 물러나게 그린다. */
  quiet?: boolean;
}

export function Legend({ series }: { series: Pick<Series, "name" | "color">[] }) {
  return (
    <div className="flex gap-3 text-xs text-muted-foreground">
      {series.map((s) => (
        <span key={s.name} className="flex items-center gap-1.5">
          <span aria-hidden className="size-2 rounded-full" style={{ background: s.color }} />
          {s.name}
        </span>
      ))}
    </div>
  );
}

interface ChartProps {
  series: Series[];
  labels: string[];
  /** 툴팁 제목. 없으면 labels를 쓴다. */
  titles?: string[];
  height?: number;
  summary: string;
  reference?: { value: number; name: string };
  onSelect?: (index: number) => void;
  selected?: number;
}

export function LineChart(props: ChartProps) {
  return (
    <Plot {...props}>
      {({ x, y, base }) =>
        [...props.series].reverse().map((s) => {
          if (s.values.length === 0) return null;
          const line = s.values.map((v, i) => `${i ? "L" : "M"}${x(i)},${y(v)}`).join("");
          const last = s.values.length - 1;
          return (
            <g key={s.name}>
              {!s.quiet && <path d={`${line}L${x(last)},${base}L${x(0)},${base}Z`} fill={s.color} opacity={0.1} className="animate-fade" />}
              <path d={line} pathLength={1} className="animate-draw" fill="none" stroke={s.color} strokeWidth={s.quiet ? 1.5 : 2} strokeLinejoin="round" strokeLinecap="round" />
              {!s.quiet && <circle cx={x(last)} cy={y(s.values[last])} r={4} fill={s.color} stroke="var(--background)" strokeWidth={2} />}
            </g>
          );
        })
      }
    </Plot>
  );
}

export function BarChart(props: ChartProps) {
  const n = props.series.length;
  return (
    <Plot {...props} band>
      {({ x, y, base, slot }) => {
        const w = Math.min(18, (slot * 0.62 - 2 * (n - 1)) / n);
        return props.labels.map((label, i) => (
          <g key={label + i}>
            {props.series.map((s, k) => {
              const left = x(i) - (n * w + 2 * (n - 1)) / 2 + k * (w + 2);
              const h = Math.max(0, base - y(s.values[i]));
              const r = Math.min(4, h, w / 2);
              return h > 0 && <path key={s.name} className="origin-bottom animate-bar [transform-box:fill-box]" fill={s.color} d={`M${left},${base}v${-(h - r)}q0,${-r} ${r},${-r}h${w - 2 * r}q${r},0 ${r},${r}v${h - r}z`} />;
            })}
          </g>
        ));
      }}
    </Plot>
  );
}

interface Scale {
  x: (i: number) => number;
  y: (v: number) => number;
  base: number;
  slot: number;
}

function Plot({ series, labels, titles, height = 200, summary, reference, onSelect, selected, band, children }: ChartProps & { band?: boolean; children: (s: Scale) => ReactNode }) {
  const [ref, width] = useWidth();
  const [hover, setHover] = useState<number | null>(null);
  const all = [...series.flatMap((s) => s.values), reference?.value ?? 0];
  const grid = ticks(Math.min(...all), Math.max(...all));
  const [lo, hi] = [grid[0], grid[grid.length - 1]];
  const inner = Math.max(0, width - PAD.left - PAD.right);
  const slot = band ? inner / labels.length : inner / Math.max(1, labels.length - 1);
  const x = (i: number) => PAD.left + slot * (band ? i + 0.5 : i);
  const y = (v: number) => PAD.top + (height - PAD.top - PAD.bottom) * (1 - (v - lo) / (hi - lo));
  const every = Math.max(1, Math.ceil(40 / Math.max(slot, 1)));

  const pick = (clientX: number, box: DOMRect) => {
    const i = (clientX - box.left - PAD.left) / slot;
    return Math.min(labels.length - 1, Math.max(0, band ? Math.floor(i) : Math.round(i)));
  };
  const move = (step: number) => setHover((h) => Math.min(labels.length - 1, Math.max(0, (h ?? labels.length - 1 - step) + step)));

  return (
    <div ref={ref} className="relative" style={{ height }}>
      {width > 0 && (
        <svg
          width={width}
          height={height}
          role="img"
          aria-label={summary}
          tabIndex={0}
          className="block rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring"
          onPointerMove={(e) => setHover(pick(e.clientX, e.currentTarget.getBoundingClientRect()))}
          onPointerLeave={() => setHover(null)}
          onBlur={() => setHover(null)}
          onClick={(e) => onSelect?.(pick(e.clientX, e.currentTarget.getBoundingClientRect()))}
          onKeyDown={(e) => {
            if (e.key === "ArrowRight") move(1);
            else if (e.key === "ArrowLeft") move(-1);
            else if (e.key === "Enter" && hover !== null) onSelect?.(hover);
          }}
        >
          {selected !== undefined && <rect x={x(selected) - slot / 2} y={PAD.top} width={slot} height={height - PAD.top - PAD.bottom} rx={4} fill="var(--accent)" />}
          {grid.map((v) => (
            <g key={v}>
              <line x1={PAD.left} x2={width - PAD.right} y1={y(v)} y2={y(v)} stroke={v === 0 ? "var(--input)" : "var(--border)"} />
              <text x={PAD.left - 8} y={y(v)} dy="0.32em" textAnchor="end" className="fill-muted-foreground text-[11px] tabular-nums">
                {compact(v)}
              </text>
            </g>
          ))}
          {hover !== null &&
            (band ? (
              <rect x={x(hover) - slot / 2} y={PAD.top} width={slot} height={height - PAD.top - PAD.bottom} fill="var(--accent)" opacity={0.6} />
            ) : (
              <line x1={x(hover)} x2={x(hover)} y1={PAD.top} y2={y(lo)} stroke="var(--muted-foreground)" opacity={0.5} />
            ))}
          {labels.map((label, i) =>
            // 끝 이름표를 항상 남기고, 그와 겹칠 앞쪽 것은 뺀다.
            (labels.length - 1 - i) % every === 0 ? (
              <text key={i} x={x(i)} y={height - 6} textAnchor={band ? "middle" : i === 0 ? "start" : i === labels.length - 1 ? "end" : "middle"} className={cn("text-[11px] tabular-nums", i === selected ? "fill-foreground font-semibold" : "fill-muted-foreground")}>
                {label}
              </text>
            ) : null,
          )}
          {children({ x, y, base: y(0), slot })}
          {reference && (
            <g>
              <line x1={PAD.left} x2={width - PAD.right} y1={y(reference.value)} y2={y(reference.value)} stroke="var(--muted-foreground)" strokeWidth={1.5} strokeDasharray="6 4" />
              <text x={PAD.left + 4} y={y(reference.value) - 5} className="fill-muted-foreground text-[11px]">
                {reference.name} {compact(reference.value)}
              </text>
            </g>
          )}
        </svg>
      )}
      {hover !== null && (
        <div
          className="pointer-events-none absolute top-1 z-10 rounded-md border bg-popover px-2.5 py-1.5 text-xs whitespace-nowrap shadow-md"
          style={x(hover) > width / 2 ? { right: width - x(hover) + 10 } : { left: x(hover) + 10 }}
        >
          <p className="mb-1 font-medium">{titles?.[hover] ?? labels[hover]}</p>
          {series.map(
            (s) =>
              s.values[hover] !== undefined && (
                <p key={s.name} className="flex items-center justify-between gap-4">
                  <span className="flex items-center gap-1.5 text-muted-foreground">
                    <span className="h-0.5 w-2.5 rounded-full" style={{ background: s.color }} />
                    {s.name}
                  </span>
                  <span className="tabular-nums">{won(s.values[hover])}원</span>
                </p>
              ),
          )}
        </div>
      )}
      <table className="sr-only">
        <caption>{summary}</caption>
        <thead>
          <tr>
            <th>기간</th>
            {series.map((s) => <th key={s.name}>{s.name}</th>)}
          </tr>
        </thead>
        <tbody>
          {labels.map((label, i) => (
            <tr key={i}>
              <th>{titles?.[i] ?? label}</th>
              {series.map((s) => <td key={s.name}>{s.values[i] === undefined ? "" : won(s.values[i])}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
