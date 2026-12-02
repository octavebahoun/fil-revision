"use client";
import { createContext, useContext, useEffect, useRef, type ReactNode } from "react";
import { Eye } from "lucide-react";
import type { IllustrationSpec } from "@/lib/illustration/spec";
import { SketchArrowDown, SketchBadge, SketchBox, SketchDot, SketchLoop, SketchUnderlined, TONE_CYCLE } from "./sketch";

/** Mode « Me tester » : chaque élément est caché derrière un bouton, on le retrouve de tête avant de l'afficher. */
export const QuizContext = createContext<{ quiz: boolean; revealed: Set<string>; reveal: (id: string) => void }>({
  quiz: false,
  revealed: new Set(),
  reveal: () => {},
});

function Hide({ id, label, children }: { id: string; label: string; children: ReactNode }) {
  const { quiz, revealed, reveal } = useContext(QuizContext);
  const hidden = quiz && !revealed.has(id);
  const wrap = useRef<HTMLDivElement>(null);
  const focusAfterReveal = useRef(false);
  useEffect(() => {
    // Le bouton disparaît : le focus passe au contenu révélé (pas perdu en haut de page).
    if (!hidden && focusAfterReveal.current) {
      focusAfterReveal.current = false;
      wrap.current?.focus();
    }
  }, [hidden]);
  if (hidden)
    return (
      <button
        type="button"
        onClick={() => {
          focusAfterReveal.current = true;
          reveal(id);
        }}
        className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border-2 border-dashed border-input bg-card px-3 font-semibold text-muted-foreground hover:bg-muted"
      >
        <Eye className="size-4" aria-hidden="true" />
        Montrer <span className="sr-only">{label}</span>
      </button>
    );
  return (
    <div ref={wrap} tabIndex={-1} className={`min-w-0 outline-none ${quiz ? "animate-fade-in" : ""}`}>
      {children}
    </div>
  );
}

function Steps({ spec }: { spec: Extract<IllustrationSpec, { kind: "etapes" | "cycle" }> }) {
  return (
    <div className="mx-auto flex w-full max-w-xl flex-col items-center">
      <ol className="flex w-full flex-col items-center">
        {spec.steps.map((s, i) => (
          <li key={i} className="flex w-full flex-col items-center">
            {i > 0 ? <SketchArrowDown seed={`${spec.title}-fl${i}`} /> : null}
            <SketchBox seed={`${spec.title}-st${i}`} tone={TONE_CYCLE[i % 4]} className="w-full px-4 py-4">
              <div className="flex items-start gap-3">
                <SketchBadge seed={`${spec.title}-n${i}`} tone="plain">
                  <span className="sr-only">Étape </span>
                  {i + 1}
                </SketchBadge>
                <div className="min-w-0 flex-1 self-center">
                  <Hide id={`s${i}`} label={`l'étape ${i + 1}`}>
                    <p className="font-semibold">{s.label}</p>
                    {s.detail ? <p className="mt-1">{s.detail}</p> : null}
                  </Hide>
                </div>
              </div>
            </SketchBox>
          </li>
        ))}
      </ol>
      {spec.kind === "cycle" ? (
        <div className="mt-3 flex items-center gap-3">
          <SketchLoop seed={`${spec.title}-loop`} />
          <p className="font-semibold">Puis on recommence à l&apos;étape 1.</p>
        </div>
      ) : null}
    </div>
  );
}

function Tree({ spec }: { spec: Extract<IllustrationSpec, { kind: "arbre" }> }) {
  return (
    <div className="flex flex-col items-center">
      <SketchBox seed={`${spec.title}-root`} shape="ellipse" className="max-w-md px-10 py-6 text-center">
        <p className="text-lg font-bold">{spec.root}</p>
      </SketchBox>
      <SketchArrowDown seed={`${spec.title}-tr`} height={40} />
      <ul className="grid w-full gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {spec.branches.map((b, i) => (
          <li key={i} className="flex">
            <SketchBox
              seed={`${spec.title}-br${i}`}
              tone={TONE_CYCLE[(i + 1) % 4]}
              className="flex w-full flex-col gap-2 px-4 py-4"
            >
              {b.items.length ? (
                <>
                  <p className="font-semibold">{b.label}</p>
                  <Hide id={`b${i}`} label={`le contenu de « ${b.label} »`}>
                    <ul className="flex flex-col gap-1">
                      {b.items.map((it, j) => (
                        <li key={j} className="flex gap-2">
                          <SketchDot seed={`${spec.title}-bd${i}-${j}`} />
                          <span>{it}</span>
                        </li>
                      ))}
                    </ul>
                  </Hide>
                </>
              ) : (
                <Hide id={`b${i}`} label={`la branche ${i + 1}`}>
                  <p className="font-semibold">{b.label}</p>
                </Hide>
              )}
            </SketchBox>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Comparison({ spec }: { spec: Extract<IllustrationSpec, { kind: "comparaison" }> }) {
  return (
    <div className="flex flex-col gap-4">
      <ul className={`grid gap-4 ${spec.columns.length === 3 ? "md:grid-cols-3" : "sm:grid-cols-2"}`}>
        {spec.columns.map((c, i) => (
          <li key={i} className="flex">
            <SketchBox
              seed={`${spec.title}-col${i}`}
              tone={TONE_CYCLE[i]}
              className="flex w-full flex-col gap-3 px-4 py-4"
            >
              <SketchUnderlined seed={`${spec.title}-u${i}`} className="w-fit text-lg font-bold">
                <h3>{c.label}</h3>
              </SketchUnderlined>
              <ul className="flex flex-col gap-2">
                {c.points.map((p, j) => (
                  <li key={j} className="flex gap-2">
                    <SketchDot seed={`${spec.title}-cd${i}-${j}`} />
                    <Hide id={`c${i}-${j}`} label={`le point ${j + 1} de « ${c.label} »`}>
                      <span>{p}</span>
                    </Hide>
                  </li>
                ))}
              </ul>
            </SketchBox>
          </li>
        ))}
      </ul>
      {spec.common ? (
        <SketchBox seed={`${spec.title}-common`} tone="plain" className="px-4 py-3">
          <Hide id="common" label="le point commun">
            <p>
              <span className="font-semibold">Point commun : </span>
              {spec.common}
            </p>
          </Hide>
        </SketchBox>
      ) : null}
    </div>
  );
}

function ConceptMap({ spec }: { spec: Extract<IllustrationSpec, { kind: "carte" }> }) {
  return (
    <div className="flex flex-col items-center gap-1">
      <SketchBox seed={`${spec.title}-center`} shape="ellipse" className="max-w-md px-10 py-6 text-center">
        <p className="text-lg font-bold">{spec.center}</p>
      </SketchBox>
      <ul className="grid w-full gap-x-4 gap-y-3 sm:grid-cols-2">
        {spec.links.map((l, i) => (
          <li key={i} className="flex flex-col items-center">
            <div className="flex items-center gap-2">
              <SketchArrowDown seed={`${spec.title}-ln${i}`} />
              <span className="font-semibold text-primary italic">{l.relation}</span>
            </div>
            <SketchBox seed={`${spec.title}-tg${i}`} tone={TONE_CYCLE[(i + 1) % 4]} className="w-full px-4 py-3">
              <Hide id={`l${i}`} label={`ce que « ${spec.center} » ${l.relation}`}>
                <p className="font-semibold">{l.target}</p>
                {l.detail ? <p className="mt-1">{l.detail}</p> : null}
              </Hide>
            </SketchBox>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Le schéma : titre souligné, corps selon la forme, puis l'idée à retenir. */
export function IllustrationView({ spec }: { spec: IllustrationSpec }) {
  return (
    <figure className="flex flex-col gap-6">
      <figcaption>
        <SketchUnderlined seed={`${spec.title}-title`} className="text-xl leading-snug font-bold md:text-2xl">
          <h2>{spec.title}</h2>
        </SketchUnderlined>
      </figcaption>
      {spec.kind === "etapes" || spec.kind === "cycle" ? <Steps spec={spec} /> : null}
      {spec.kind === "arbre" ? <Tree spec={spec} /> : null}
      {spec.kind === "comparaison" ? <Comparison spec={spec} /> : null}
      {spec.kind === "carte" ? <ConceptMap spec={spec} /> : null}
      <SketchBox seed={`${spec.title}-retenir`} tone="warning" className="px-4 py-3">
        <Hide id="takeaway" label="l'idée à retenir">
          <p className="reading-block">
            <span className="font-bold">À retenir : </span>
            {spec.takeaway}
          </p>
        </Hide>
      </SketchBox>
    </figure>
  );
}
