"use client";
import { useCallback, useState, useSyncExternalStore, useTransition } from "react";
import { EyeOff, Palette, PencilRuler, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { MoreDetails } from "@/components/common/more-details";
import { SourceLink } from "@/components/cards/source-link";
import { SpeakButton } from "@/components/cards/speak-button";
import { drawIllustrationAction } from "@/lib/illustration/actions";
import { illustrationSpeech, type IllustrationSpec } from "@/lib/illustration/spec";
import { SketchContext } from "./sketch";
import { IllustrationView, QuizContext } from "./illustration-view";

const COLOR_KEY = "fil:schema-couleur";
const listeners = new Set<() => void>();
// Valeur choisie pendant cette visite : sert aussi quand le stockage du navigateur est indisponible.
let chosen: boolean | null = null;

function readColored(): boolean {
  if (chosen !== null) return chosen;
  try {
    return localStorage.getItem(COLOR_KEY) !== "0";
  } catch {
    return true;
  }
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

/** Couleur ou noir et blanc : préférence de cet appareil (sans elle, le schéma est en couleur). */
function useColorPreference() {
  const colored = useSyncExternalStore(subscribe, readColored, () => true);
  const update = (value: boolean) => {
    chosen = value;
    try {
      localStorage.setItem(COLOR_KEY, value ? "1" : "0");
    } catch {
      // Stockage indisponible (navigation privée) : le choix vaut pour cette visite.
    }
    listeners.forEach((l) => l());
  };
  return [colored, update] as const;
}

/** Page « Schéma » : dessiner, regarder, se tester, écouter. */
export function IllustrationStudio({
  notionId,
  initial,
  documentId,
  documentTitle,
}: {
  notionId: string;
  initial: IllustrationSpec | null;
  documentId: string;
  documentTitle: string;
}) {
  const [spec, setSpec] = useState(initial);
  const [colored, setColored] = useColorPreference();
  const [quiz, setQuiz] = useState(false);
  const [revealed, setRevealed] = useState<Set<string>>(() => new Set());
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const reveal = useCallback((id: string) => setRevealed((prev) => new Set(prev).add(id)), []);

  const draw = (fresh: boolean) =>
    start(async () => {
      setError(null);
      const res = await drawIllustrationAction(notionId, fresh);
      if (res.ok) {
        setSpec(res.spec);
        setRevealed(new Set());
      } else setError(res.message);
    });

  const errorBox = error ? (
    <p role="alert" className="rounded-2xl bg-warning-soft px-4 py-3">
      {error}
    </p>
  ) : null;

  if (!spec)
    return (
      <div className="flex flex-col items-start gap-4">
        <p className="reading-block">
          Je transforme cette notion en schéma dessiné, pour la comprendre d&apos;un coup d&apos;œil.
        </p>
        <Button size="lg" disabled={pending} onClick={() => draw(false)}>
          <PencilRuler aria-hidden="true" /> {pending ? "Je dessine…" : "Dessiner le schéma"}
        </Button>
        <p role="status" className="text-muted-foreground">
          {pending ? "Ça prend une vingtaine de secondes." : ""}
        </p>
        {errorBox}
      </div>
    );

  return (
    <SketchContext value={{ colored }}>
      <QuizContext value={{ quiz, revealed, reveal }}>
        <div className="flex flex-col gap-5">
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              aria-pressed={quiz}
              onClick={() => {
                setRevealed(new Set());
                setQuiz((q) => !q);
              }}
            >
              <EyeOff aria-hidden="true" /> Me tester
            </Button>
            <Button variant="outline" aria-pressed={!colored} onClick={() => setColored(!colored)}>
              <Palette aria-hidden="true" /> Noir et blanc
            </Button>
            <SpeakButton text={illustrationSpeech(spec)} label="Écouter le schéma" />
          </div>
          <p className="text-muted-foreground" aria-live="polite">
            {quiz ? "Retrouve chaque élément de tête, puis touche « Montrer »." : ""}
          </p>
          <div className="rounded-3xl border bg-card p-4 md:p-6">
            <IllustrationView spec={spec} />
          </div>
          <SourceLink documentId={documentId} pages={spec.sourcePages} title={documentTitle} />
          <MoreDetails label="Le schéma ne te convient pas ?">
            <Button variant="outline" disabled={pending} onClick={() => draw(true)}>
              <RefreshCw aria-hidden="true" /> {pending ? "Je redessine…" : "Redessiner"}
            </Button>
          </MoreDetails>
          {errorBox}
        </div>
      </QuizContext>
    </SketchContext>
  );
}
