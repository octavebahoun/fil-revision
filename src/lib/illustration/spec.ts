import { z } from "zod";
import { normalizeSpaces, truncateWords } from "@/lib/text/normalize";

/**
 * Format d'un schéma (stocké dans illustrations.spec). Sans dépendance serveur :
 * le même module sert à valider la sortie de l'IA et à afficher le schéma.
 */

/** Longueurs maximales : un schéma se lit d'un coup d'œil, pas comme un texte. */
export const ILLUSTRATION_LIMITS = {
  title: 80,
  takeaway: 140,
  label: 60,
  relation: 40,
  item: 80,
  detail: 110,
} as const;

const L = ILLUSTRATION_LIMITS;

// Tolérant sur la forme : un libellé trop long est raccourci (au mot près) plutôt que refusé.
const text = (max: number) =>
  z
    .string()
    .trim()
    .min(1)
    .transform((s) => truncateWords(normalizeSpaces(s), max));
const optText = (max: number) =>
  z
    .string()
    .nullish()
    .transform((s) => {
      const t = s ? normalizeSpaces(s) : "";
      return t ? truncateWords(t, max) : undefined;
    });
const list = <T extends z.ZodType>(item: T, min: number, max: number) =>
  z
    .array(item)
    .max(20)
    .transform((a) => a.slice(0, max))
    .refine((a) => a.length >= min, { message: `Au moins ${min} élément(s)` });

const Base = {
  title: text(L.title),
  takeaway: text(L.takeaway),
  sourceQuote: z
    .string()
    .trim()
    .min(8)
    .transform((q) => q.slice(0, 400)),
  sourcePages: z
    .array(z.number().int().positive())
    .min(1)
    .transform((p) => p.slice(0, 6)),
};

const Step = z.object({ label: text(L.label), detail: optText(L.detail) });

export const IllustrationSpec = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("etapes"), ...Base, steps: list(Step, 2, 7) }),
  z.object({ kind: z.literal("cycle"), ...Base, steps: list(Step, 3, 6) }),
  z.object({
    kind: z.literal("arbre"),
    ...Base,
    root: text(L.label),
    branches: list(z.object({ label: text(L.label), items: list(text(L.item), 0, 4).optional().default([]) }), 2, 5),
  }),
  z.object({
    kind: z.literal("comparaison"),
    ...Base,
    columns: list(z.object({ label: text(L.label), points: list(text(L.item), 1, 5) }), 2, 3),
    common: optText(L.detail),
  }),
  z.object({
    kind: z.literal("carte"),
    ...Base,
    center: text(L.label),
    links: list(z.object({ relation: text(L.relation), target: text(L.label), detail: optText(L.detail) }), 2, 6),
  }),
]);
export type IllustrationSpec = z.output<typeof IllustrationSpec>;
export type IllustrationKind = IllustrationSpec["kind"];

/** Tous les textes affichés par le schéma, dans l'ordre de lecture. */
export function illustrationTexts(spec: IllustrationSpec): string[] {
  const out = [spec.title];
  switch (spec.kind) {
    case "etapes":
    case "cycle":
      for (const s of spec.steps) out.push(s.label, ...(s.detail ? [s.detail] : []));
      break;
    case "arbre":
      out.push(spec.root);
      for (const b of spec.branches) out.push(b.label, ...b.items);
      break;
    case "comparaison":
      for (const c of spec.columns) out.push(c.label, ...c.points);
      if (spec.common) out.push(spec.common);
      break;
    case "carte":
      out.push(spec.center);
      for (const l of spec.links) out.push(l.relation, l.target, ...(l.detail ? [l.detail] : []));
      break;
  }
  out.push(spec.takeaway);
  return out;
}

/** Version parlée (lecture audio) : le schéma raconté dans l'ordre. */
export function illustrationSpeech(spec: IllustrationSpec): string {
  const parts: string[] = [`${spec.title}.`];
  const dot = (s: string) => (/[.!?…]$/.test(s) ? s : `${s}.`);
  switch (spec.kind) {
    case "etapes":
    case "cycle":
      spec.steps.forEach((s, i) =>
        parts.push(`Étape ${i + 1} : ${dot(s.label)}`, ...(s.detail ? [dot(s.detail)] : [])),
      );
      if (spec.kind === "cycle") parts.push("Puis on recommence au début.");
      break;
    case "arbre":
      parts.push(`${dot(spec.root)} Il se divise en ${spec.branches.length} branches.`);
      for (const b of spec.branches) parts.push(dot(b.label), ...b.items.map(dot));
      break;
    case "comparaison":
      for (const c of spec.columns) parts.push(`${c.label} :`, ...c.points.map(dot));
      if (spec.common) parts.push(`Point commun : ${dot(spec.common)}`);
      break;
    case "carte":
      parts.push(dot(spec.center));
      for (const l of spec.links) parts.push(`${l.relation} : ${dot(l.target)}`, ...(l.detail ? [dot(l.detail)] : []));
      break;
  }
  parts.push(`À retenir : ${dot(spec.takeaway)}`);
  return parts.join(" ");
}
