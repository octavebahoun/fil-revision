import { describe, expect, it } from "vitest";
import { ILLUSTRATION_LIMITS, IllustrationSpec, illustrationSpeech, illustrationTexts } from "@/lib/illustration/spec";
import { buildIllustrationPrompt, illustrationProblem, mockIllustration } from "@/lib/ai/tasks/illustration";
import {
  prng,
  seedFrom,
  sketchArrow,
  sketchEllipse,
  sketchLoop,
  sketchRect,
  sketchUnderline,
  strokeSegment,
} from "@/lib/illustration/sketch";
import { AiRouter, type AiStore } from "@/lib/ai/router";
import { createMockProvider } from "@/lib/ai/mock";

const SOURCE =
  "[p. 3]\nLe client envoie une requête HTTP au serveur. Le serveur traite la requête et interroge la base de données. Il renvoie ensuite une réponse au client. Le port 443 sert au HTTPS.";

const base = {
  title: "Requête web",
  takeaway: "Le client demande, le serveur répond.",
  sourceQuote: "Le client envoie une requête HTTP au serveur.",
  sourcePages: [3],
};

describe("format d'un schéma", () => {
  it("accepte les cinq formes", () => {
    const shapes = [
      { kind: "etapes", steps: [{ label: "Le client envoie" }, { label: "Le serveur répond", detail: "" }] },
      { kind: "cycle", steps: [{ label: "a" }, { label: "b" }, { label: "c" }] },
      { kind: "arbre", root: "Protocoles", branches: [{ label: "HTTP", items: ["web"] }, { label: "HTTPS" }] },
      {
        kind: "comparaison",
        columns: [
          { label: "Client", points: ["envoie"] },
          { label: "Serveur", points: ["répond"] },
        ],
        common: null,
      },
      {
        kind: "carte",
        center: "Serveur",
        links: [
          { relation: "interroge", target: "Base de données" },
          { relation: "répond au", target: "Client", detail: "avec une réponse" },
        ],
      },
    ];
    for (const s of shapes) expect(IllustrationSpec.safeParse({ ...base, ...s }).success).toBe(true);
  });

  it("raccourcit les libellés trop longs au lieu de refuser, et coupe les listes trop longues", () => {
    const long = "mot ".repeat(60);
    const spec = IllustrationSpec.parse({
      ...base,
      kind: "etapes",
      steps: Array.from({ length: 12 }, () => ({ label: long, detail: long })),
    });
    if (spec.kind !== "etapes") throw new Error("forme");
    expect(spec.steps).toHaveLength(7);
    expect(spec.steps[0]!.label.length).toBeLessThanOrEqual(ILLUSTRATION_LIMITS.label);
    expect(spec.steps[0]!.detail!.length).toBeLessThanOrEqual(ILLUSTRATION_LIMITS.detail);
    // Relire un schéma enregistré ne le modifie pas.
    expect(IllustrationSpec.parse(spec)).toEqual(spec);
  });

  it("refuse une forme inconnue ou trop pauvre", () => {
    expect(IllustrationSpec.safeParse({ ...base, kind: "dessin" }).success).toBe(false);
    expect(IllustrationSpec.safeParse({ ...base, kind: "etapes", steps: [{ label: "seule" }] }).success).toBe(false);
    expect(
      IllustrationSpec.safeParse({ ...base, kind: "cycle", steps: [{ label: "a" }, { label: "b" }] }).success,
    ).toBe(false);
  });

  it("donne tous les textes dans l'ordre et une version parlée", () => {
    const spec = IllustrationSpec.parse({
      ...base,
      kind: "carte",
      center: "Serveur",
      links: [
        { relation: "interroge", target: "Base de données", detail: "pour lire" },
        { relation: "répond au", target: "Client" },
      ],
    });
    expect(illustrationTexts(spec)).toEqual([
      "Requête web",
      "Serveur",
      "interroge",
      "Base de données",
      "pour lire",
      "répond au",
      "Client",
      "Le client demande, le serveur répond.",
    ]);
    expect(illustrationSpeech(spec)).toContain("interroge : Base de données.");
    expect(illustrationSpeech(spec)).toMatch(/À retenir : Le client demande/);
    for (const kind of ["etapes", "cycle", "arbre", "comparaison"] as const) {
      const s = IllustrationSpec.parse({
        ...base,
        kind,
        steps: [{ label: "a", detail: "d" }, { label: "b" }, { label: "c" }],
        root: "r",
        branches: [{ label: "x", items: ["i"] }, { label: "y" }],
        columns: [
          { label: "A", points: ["p"] },
          { label: "B", points: ["q"] },
        ],
        common: "commun",
      });
      expect(illustrationTexts(s).length).toBeGreaterThan(3);
      expect(illustrationSpeech(s).length).toBeGreaterThan(20);
    }
  });
});

describe("anti-invention", () => {
  const ok = IllustrationSpec.parse({
    ...base,
    kind: "etapes",
    steps: [{ label: "Le client envoie une requête" }, { label: "Le serveur répond", detail: "Port 443 pour HTTPS" }],
  });

  it("accepte un schéma appuyé par le cours", () => {
    expect(illustrationProblem(ok, SOURCE)).toBeNull();
  });

  it("refuse une citation absente du cours", () => {
    expect(illustrationProblem({ ...ok, sourceQuote: "Une phrase qui n'existe nulle part ici." }, SOURCE)).toMatch(
      /mot pour mot/,
    );
  });

  it("refuse un chiffre ou un nom propre inventé", () => {
    const bad = {
      ...ok,
      steps: [{ label: "PostgreSQL stocke" }, { label: "Le serveur Nginx répond en 250 ms" }],
    } as IllustrationSpec;
    const problem = illustrationProblem(bad, SOURCE);
    expect(problem).toContain("250");
    expect(problem).toContain("Nginx");
    expect(problem).toContain("PostgreSQL");
  });

  it("ne prend pas la majuscule d'un libellé pour un nom propre", () => {
    const spec = {
      ...ok,
      steps: [{ label: "Envoyer la requête" }, { label: "Traiter puis répondre" }],
    } as IllustrationSpec;
    expect(illustrationProblem(spec, SOURCE)).toBeNull();
  });
});

describe("prompt et simulé", () => {
  it("entoure le cours (et la fiche) de balises de donnée non fiable", () => {
    const p = buildIllustrationPrompt({
      title: "Requête web",
      sourceText: SOURCE,
      ficheExplanation: "Le client demande.",
    });
    expect(p.system).toContain("RÈGLES DE SÉCURITÉ");
    expect(p.system).toContain('"kind":"comparaison"');
    expect(p.user).toMatch(/<donnee nom="cours" jeton="[0-9a-f]{12}">/);
    expect(p.user).toContain('nom="fiche_deja_validee"');
    expect(buildIllustrationPrompt({ title: "x", sourceText: SOURCE }).user).not.toContain("fiche_deja_validee");
  });

  it("le simulé est valide et passe la barrière anti-invention", () => {
    const spec = mockIllustration({ title: "Requête web", sourceText: SOURCE });
    expect(spec.kind).toBe("etapes");
    expect(spec.sourcePages).toEqual([3]);
    expect(illustrationProblem(spec, SOURCE)).toBeNull();
    const short = mockIllustration({ title: "Clé", sourceText: "Une clé primaire identifie chaque ligne d'une table" });
    expect(illustrationProblem(short, "Une clé primaire identifie chaque ligne d'une table")).toBeNull();
  });

  it("passe par le routeur IA (journal, schéma, contrôle)", async () => {
    const calls: string[] = [];
    const store: AiStore = {
      spentTodayUsd: async () => 0,
      logCall: async (e) => void calls.push(`${e.purpose}:${e.ok}`),
      getCache: async () => null,
      setCache: async () => {},
    };
    const router = new AiRouter([createMockProvider()], store, 1);
    const { data } = await router.generate({
      userId: "u",
      purpose: "illustration",
      schema: IllustrationSpec,
      system: "s",
      user: "u",
      check: (s) => illustrationProblem(s, SOURCE),
      mock: () => mockIllustration({ title: "Requête web", sourceText: SOURCE }),
    });
    expect(data.title).toBe("Requête web");
    expect(calls).toEqual(["illustration:true"]);
  });
});

describe("traits dessinés à la main", () => {
  it("le hasard est déterministe (même graine, même dessin)", () => {
    const a = prng(42);
    const b = prng(42);
    const xs = Array.from({ length: 5 }, () => a());
    expect(xs).toEqual(Array.from({ length: 5 }, () => b()));
    for (const x of xs) {
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThan(1);
    }
    expect(seedFrom("abc")).toBe(seedFrom("abc"));
    expect(seedFrom("abc")).not.toBe(seedFrom("abd"));
  });

  it("produit des tracés SVG valides et stables", () => {
    const rect = sketchRect(200, 80, 7);
    expect(rect).toEqual(sketchRect(200, 80, 7));
    expect(rect.stroke.match(/M/g)).toHaveLength(8); // 4 côtés × 2 passages de crayon
    expect(rect.fill).toMatch(/^M[\d.-]+ [\d.-]+(Q[\d. -]+){4}Z$/);
    const ell = sketchEllipse(120, 60, 3);
    expect(ell.stroke.match(/M/g)).toHaveLength(2);
    expect(ell.fill.endsWith("Z")).toBe(true);
    expect(sketchArrow([0, 0], [0, 30], 1).match(/M/g)).toHaveLength(3);
    expect(sketchLoop(44, 1)).toMatch(/^M/);
    expect(sketchUnderline(100, 1)).toMatch(/^M[\d.-]+ [\d.-]+C/);
    expect(strokeSegment([0, 0], [0, 0], prng(1))).not.toContain("NaN");
    for (const d of [rect.stroke, rect.fill, ell.stroke, sketchLoop(30, 9)]) expect(d).not.toContain("NaN");
  });

  it("reste dans le cadre, à quelques pixels près", () => {
    const nums = sketchRect(300, 100, 11)
      .stroke.match(/-?\d+(\.\d+)?/g)!
      .map(Number);
    expect(Math.min(...nums)).toBeGreaterThan(-8);
    expect(Math.max(...nums)).toBeLessThan(310);
  });
});
