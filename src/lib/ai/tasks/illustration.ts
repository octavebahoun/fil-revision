import { comparable, quoteSupported, sentences } from "@/lib/text/normalize";
import { ILLUSTRATION_LIMITS as L, IllustrationSpec, illustrationTexts } from "@/lib/illustration/spec";
import { UNTRUSTED_RULES, makeBoundary, wrapUntrusted } from "../untrusted";
import { STYLE_RULES } from "./style";
import { unsupportedFacts } from "./verify";

// Nom de produit ou de technologie : une minuscule suivie d'une majuscule dans le même mot.
const CAMEL = /\b[\p{L}\d]*\p{Ll}\p{Lu}[\p{L}\d]*/gu;

/**
 * Barrière anti-invention, déterministe : la citation doit exister dans le cours, et aucun chiffre
 * ni nom propre du schéma ne doit en être absent. Renvoie la raison du refus (le modèle recommence).
 */
export function illustrationProblem(spec: IllustrationSpec, sourceText: string): string | null {
  if (!quoteSupported(spec.sourceQuote, sourceText))
    return "« sourceQuote » doit être une phrase copiée mot pour mot du cours.";
  const texts = illustrationTexts(spec);
  // Libellés joints par « . » : leur première majuscule n'est pas prise pour un nom propre
  // (« Chaque », « Envoyer »). En début de libellé, seuls les noms à majuscule interne
  // (« PostgreSQL », « JavaScript ») sont donc contrôlés en plus.
  const facts = new Set(unsupportedFacts(texts.join(". "), sourceText));
  const src = comparable(sourceText);
  for (const w of texts.join(" ").match(CAMEL) ?? []) if (!src.includes(comparable(w))) facts.add(w);
  if (facts.size)
    return `Ces éléments ne sont pas dans le cours : ${[...facts].slice(0, 5).join(", ")}. N'utilise que ce que dit le cours.`;
  return null;
}

export function buildIllustrationPrompt(input: { title: string; sourceText: string; ficheExplanation?: string }) {
  const boundary = makeBoundary();
  const system = `Tu dessines UN schéma pour qu'un étudiant (TDAH) comprenne et retienne une notion d'un coup d'œil.
${UNTRUSTED_RULES}
${STYLE_RULES}
Choisis la forme qui colle le mieux à la notion :
- "etapes" : un processus, des actions dans l'ordre (2 à 6 étapes).
- "cycle" : une boucle qui recommence (3 à 6 étapes).
- "arbre" : une notion qui se divise en types, parties ou catégories (2 à 5 branches, 0 à 3 éléments chacune).
- "comparaison" : 2 ou 3 choses à opposer (2 à 4 points par colonne, qui se répondent ligne à ligne).
- "carte" : un concept central relié à d'autres par une relation courte (« contient », « utilise », « produit »…), 2 à 5 liens.
Règles :
- Libellés très courts : 2 à 6 mots (${L.label} caractères max). "detail" : une phrase courte (${L.detail} caractères max), seulement si elle aide.
- Tout vient du cours : aucun exemple, chiffre ou nom inventé.
- "takeaway" : l'idée à retenir, en une phrase (${L.takeaway} caractères max).
- "sourceQuote" : une phrase copiée mot pour mot du cours qui justifie le schéma ; "sourcePages" : ses pages (marqueurs [p. N]).
Format JSON exact, selon la forme choisie :
{"kind":"etapes","title":"","takeaway":"","steps":[{"label":"","detail":""}],"sourceQuote":"","sourcePages":[1]}
{"kind":"cycle","title":"","takeaway":"","steps":[{"label":"","detail":""}],"sourceQuote":"","sourcePages":[1]}
{"kind":"arbre","title":"","takeaway":"","root":"","branches":[{"label":"","items":[""]}],"sourceQuote":"","sourcePages":[1]}
{"kind":"comparaison","title":"","takeaway":"","columns":[{"label":"","points":[""]}],"common":"","sourceQuote":"","sourcePages":[1]}
{"kind":"carte","title":"","takeaway":"","center":"","links":[{"relation":"","target":"","detail":""}],"sourceQuote":"","sourcePages":[1]}`;
  const fiche = input.ficheExplanation
    ? `\n${wrapUntrusted("fiche_deja_validee", input.ficheExplanation, boundary)}`
    : "";
  const user = `Notion : « ${input.title} »${fiche}\n${wrapUntrusted("cours", input.sourceText, boundary)}`;
  return { system, user };
}

/** Simulé : les premières phrases du cours deviennent des étapes (rien d'inventé). */
export function mockIllustration(input: { title: string; sourceText: string }): IllustrationSpec {
  const page = Number(/\[p\. (\d+)\]/.exec(input.sourceText)?.[1] ?? 1);
  const phrases = sentences(input.sourceText.replace(/\[p\. \d+\]/g, " ")).filter((s) => s.length >= 8);
  const first = phrases[0] ?? input.title;
  const words = first.split(" ");
  const steps =
    phrases.length >= 2
      ? phrases.slice(0, 4)
      : [
          words.slice(0, Math.ceil(words.length / 2)).join(" "),
          words.slice(Math.ceil(words.length / 2)).join(" ") || first,
        ];
  return IllustrationSpec.parse({
    kind: "etapes",
    title: input.title,
    takeaway: first,
    steps: steps.map((s) => ({ label: s })),
    sourceQuote: first,
    sourcePages: [page],
  });
}
