import { describe, expect, it } from "vitest";
import { z } from "zod";
import { buildProvidersFor } from "@/lib/ai/providers";
import { PreferenceRouter } from "@/lib/ai/preference";
import { dailyBudgetUsd } from "@/lib/ai/budget";
import type { AiStore } from "@/lib/ai/router";
import { DEFAULT_SETTINGS, parseSettings } from "@/lib/settings";

const keys = { DEEPSEEK_API_KEY: "k", META_API_KEY: "k" };
const store: AiStore = {
  spentTodayUsd: async () => 0,
  logCall: async () => {},
  getCache: async () => null,
  setCache: async () => {},
};

describe("fournisseur IA choisi par l'utilisateur", () => {
  it("Meta par défaut dans les réglages", () => {
    expect(DEFAULT_SETTINGS.aiProvider).toBe("meta");
    expect(parseSettings({ aiProvider: "deepseek" }).aiProvider).toBe("deepseek");
    expect(parseSettings({ aiProvider: "autre" }).aiProvider).toBe("meta");
  });

  it("le préféré d'abord, l'autre en secours ; le simulé l'emporte en test", () => {
    expect(buildProvidersFor("meta", keys).map((p) => p.name)).toEqual(["meta", "deepseek"]);
    expect(buildProvidersFor("deepseek", keys).map((p) => p.name)).toEqual(["deepseek", "meta"]);
    expect(buildProvidersFor("meta", { ...keys, AI_FALLBACK_PROVIDER: "none" }).map((p) => p.name)).toEqual(["meta"]);
    expect(
      buildProvidersFor("deepseek", { ...keys, AI_PRIMARY_PROVIDER: "mock", AI_FALLBACK_PROVIDER: "none" }).map(
        (p) => p.name,
      ),
    ).toEqual(["mock"]);
    // Clé absente : on retombe sur ce qui est disponible.
    expect(buildProvidersFor("meta", { DEEPSEEK_API_KEY: "k" }).map((p) => p.name)).toEqual(["deepseek"]);
  });

  it("le routeur suit la préférence de chaque utilisateur (mise en cache)", async () => {
    let reads = 0;
    const prefs: Record<string, "meta" | "deepseek"> = { a: "deepseek" };
    const router = new PreferenceRouter(
      { AI_PRIMARY_PROVIDER: "mock", AI_FALLBACK_PROVIDER: "none" },
      store,
      () => 2,
      async (id) => {
        reads++;
        return prefs[id] ?? null;
      },
    );
    expect(await router.preferenceOf("a")).toBe("deepseek");
    expect(await router.preferenceOf("b")).toBe("meta");
    await router.preferenceOf("a");
    expect(reads).toBe(2);
    const out = await router.generate({
      userId: "a",
      purpose: "probe",
      schema: z.object({ ok: z.boolean() }),
      system: "s",
      user: "u",
      mock: () => ({ ok: true }),
    });
    expect(out.data.ok).toBe(true);
    expect(await router.remainingBudgetUsd("a")).toBe(2);
  });

  it("une erreur de lecture du réglage retombe sur Meta", async () => {
    const router = new PreferenceRouter(
      { AI_PRIMARY_PROVIDER: "mock" },
      store,
      () => 2,
      async () => {
        throw new Error("base indisponible");
      },
    );
    expect(await router.preferenceOf("x")).toBe("meta");
  });
});

describe("plafond IA du jour", () => {
  // 2026-11-06 à 12 h, heure de Paris.
  const noon = new Date("2026-11-06T11:00:00Z");

  it("dépend du fournisseur choisi : 5 $ pour Meta, 2 $ pour DeepSeek par défaut", () => {
    expect(dailyBudgetUsd("meta", {}, noon)).toBe(5);
    expect(dailyBudgetUsd("deepseek", {}, noon)).toBe(2);
    expect(dailyBudgetUsd("meta", { AI_META_DAILY_BUDGET_USD: "7" }, noon)).toBe(7);
    expect(dailyBudgetUsd("deepseek", { AI_DAILY_BUDGET_USD: 3 }, noon)).toBe(3);
    expect(dailyBudgetUsd("meta", { AI_META_DAILY_BUDGET_USD: "n'importe quoi" }, noon)).toBe(5);
  });

  it("un relèvement ne vaut que pour son jour (heure de Paris), puis expire seul", () => {
    const boost = { AI_BUDGET_BOOST: "2026-11-06:14", AI_META_DAILY_BUDGET_USD: "5" };
    expect(dailyBudgetUsd("meta", boost, noon)).toBe(14);
    expect(dailyBudgetUsd("deepseek", boost, noon)).toBe(14);
    // 23 h 30 UTC le 6 = 0 h 30 à Paris le 7 : retour au plafond normal.
    expect(dailyBudgetUsd("meta", boost, new Date("2026-11-06T23:30:00Z"))).toBe(5);
    expect(dailyBudgetUsd("meta", { AI_BUDGET_BOOST: "demain:14" }, noon)).toBe(5);
  });

  it("le routeur applique le plafond du fournisseur préféré", async () => {
    const spent: AiStore = { ...store, spentTodayUsd: async () => 3 };
    const router = new PreferenceRouter(
      { AI_PRIMARY_PROVIDER: "mock", AI_FALLBACK_PROVIDER: "none" },
      spent,
      (p) => dailyBudgetUsd(p, {}, noon),
      async (id) => (id === "d" ? "deepseek" : "meta"),
    );
    expect(await router.remainingBudgetUsd("m")).toBe(2);
    expect(await router.remainingBudgetUsd("d")).toBe(0);
  });
});
