"use client";
import { createContext, useContext, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  seedFrom,
  sketchArrow,
  sketchEllipse,
  sketchLoop,
  sketchRect,
  sketchUnderline,
} from "@/lib/illustration/sketch";

/** Couleurs = tokens du thème (clair, sombre, contraste élevé). Fond doux + trait plus soutenu. */
export type Tone = "primary" | "accent" | "success" | "warning" | "plain";
const TONES: Record<Tone, { fill: string; stroke: string }> = {
  primary: { fill: "var(--secondary)", stroke: "var(--primary)" },
  accent: { fill: "var(--accent)", stroke: "var(--accent-foreground)" },
  success: { fill: "var(--success-soft)", stroke: "var(--success)" },
  warning: { fill: "var(--warning-soft)", stroke: "var(--warning)" },
  plain: { fill: "var(--card)", stroke: "var(--muted-foreground)" },
};
const MONO = { fill: "var(--card)", stroke: "var(--foreground)" };
export const TONE_CYCLE: Tone[] = ["primary", "accent", "success", "warning"];

export const SketchContext = createContext({ colored: true });

const lineColor = (colored: boolean) => (colored ? "var(--muted-foreground)" : "var(--foreground)");

/** Taille réelle de l'élément : le trait est redessiné à la bonne taille (même graine, même forme). */
function useSize<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      const w = Math.round(el.offsetWidth);
      const h = Math.round(el.offsetHeight);
      setSize((s) => (s && s.w === w && s.h === h ? s : { w, h }));
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, size] as const;
}

/** Cadre tracé à la main autour d'un contenu (le texte reste du vrai texte, lisible et sélectionnable). */
export function SketchBox({
  children,
  seed,
  shape = "rect",
  tone = "primary",
  className = "",
}: {
  children: ReactNode;
  seed: string;
  shape?: "rect" | "ellipse";
  tone?: Tone;
  className?: string;
}) {
  const { colored } = useContext(SketchContext);
  const [ref, size] = useSize<HTMLDivElement>();
  const paths = useMemo(
    () => (size ? (shape === "ellipse" ? sketchEllipse : sketchRect)(size.w, size.h, seedFrom(seed)) : null),
    [size, shape, seed],
  );
  const c = colored ? TONES[tone] : MONO;
  return (
    <div ref={ref} className={`relative isolate ${className}`}>
      {paths && size ? (
        <svg
          aria-hidden="true"
          focusable="false"
          className="pointer-events-none absolute inset-0 -z-10 overflow-visible"
          width={size.w}
          height={size.h}
          viewBox={`0 0 ${size.w} ${size.h}`}
        >
          <path d={paths.fill} fill={c.fill} />
          <path
            d={paths.stroke}
            fill="none"
            stroke={c.stroke}
            strokeWidth={1.6}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      ) : null}
      {children}
    </div>
  );
}

/** Flèche verticale dessinée (relie deux éléments). */
export function SketchArrowDown({ seed, height = 36 }: { seed: string; height?: number }) {
  const { colored } = useContext(SketchContext);
  const d = useMemo(() => sketchArrow([14, 3], [14, height - 3], seedFrom(seed)), [seed, height]);
  return (
    <svg aria-hidden="true" focusable="false" width={28} height={height} className="shrink-0 overflow-visible">
      <path d={d} fill="none" stroke={lineColor(colored)} strokeWidth={1.8} strokeLinecap="round" />
    </svg>
  );
}

/** Flèche qui revient en arrière (cycle). */
export function SketchLoop({ seed, size = 44 }: { seed: string; size?: number }) {
  const { colored } = useContext(SketchContext);
  const d = useMemo(() => sketchLoop(size, seedFrom(seed)), [seed, size]);
  return (
    <svg aria-hidden="true" focusable="false" width={size} height={size} className="shrink-0 overflow-visible">
      <path
        d={d}
        fill="none"
        stroke={colored ? "var(--primary)" : "var(--foreground)"}
        strokeWidth={1.8}
        strokeLinecap="round"
      />
    </svg>
  );
}

/** Petite pastille ronde (puce, numéro d'étape). */
export function SketchBadge({ seed, children, tone = "accent" }: { seed: string; children?: ReactNode; tone?: Tone }) {
  return (
    <SketchBox
      seed={seed}
      shape="ellipse"
      tone={tone}
      className="flex size-10 shrink-0 items-center justify-center font-bold"
    >
      {children}
    </SketchBox>
  );
}

/** Puce de liste : un petit trait de feutre. */
export function SketchDot({ seed }: { seed: string }) {
  const { colored } = useContext(SketchContext);
  const d = useMemo(() => sketchUnderline(12, seedFrom(seed), 6), [seed]);
  return (
    <svg aria-hidden="true" focusable="false" width={14} height={12} className="mt-2 shrink-0 overflow-visible">
      <path d={d} fill="none" stroke={lineColor(colored)} strokeWidth={2.2} strokeLinecap="round" />
    </svg>
  );
}

/** Texte souligné au feutre. */
export function SketchUnderlined({
  children,
  seed,
  className = "",
}: {
  children: ReactNode;
  seed: string;
  className?: string;
}) {
  const { colored } = useContext(SketchContext);
  const [ref, size] = useSize<HTMLSpanElement>();
  const d = useMemo(() => (size ? sketchUnderline(size.w, seedFrom(seed)) : null), [size, seed]);
  return (
    <span ref={ref} className={`relative inline-block pb-2 ${className}`}>
      {children}
      {d && size ? (
        <svg
          aria-hidden="true"
          focusable="false"
          className="pointer-events-none absolute bottom-0 left-0 overflow-visible"
          width={size.w}
          height={8}
        >
          <path
            d={d}
            fill="none"
            stroke={colored ? "var(--primary)" : "var(--foreground)"}
            strokeWidth={2.4}
            strokeLinecap="round"
          />
        </svg>
      ) : null}
    </span>
  );
}
