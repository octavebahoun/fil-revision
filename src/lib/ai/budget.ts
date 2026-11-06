import type { ProviderName } from "./providers";

export type BudgetEnv = Partial<
  Record<"AI_DAILY_BUDGET_USD" | "AI_META_DAILY_BUDGET_USD" | "AI_BUDGET_BOOST", string | number>
>;

const DEFAULTS: Record<ProviderName, number> = { deepseek: 2, meta: 5 };

/** Date du jour à Paris (AAAA-MM-JJ) : le budget se remet à zéro à minuit, heure locale. */
export function parisDate(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Paris",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

function positive(raw: string | number | undefined, fallback: number): number {
  const n = Number(raw);
  return raw !== undefined && raw !== "" && Number.isFinite(n) && n > 0 ? n : fallback;
}

/**
 * Plafond de dépense IA du jour, selon le fournisseur choisi dans Réglages.
 * Meta coûte ~7 fois plus que DeepSeek par notion : il a son propre plafond (5 $ par défaut).
 * `AI_BUDGET_BOOST="AAAA-MM-JJ:12"` relève le plafond pour ce seul jour (heure de Paris) ; il expire tout seul.
 */
export function dailyBudgetUsd(provider: ProviderName, e: BudgetEnv, now = new Date()): number {
  const boost = /^(\d{4}-\d{2}-\d{2}):(\d+(?:\.\d+)?)$/.exec(String(e.AI_BUDGET_BOOST ?? "").trim());
  if (boost && boost[1] === parisDate(now) && Number(boost[2]) > 0) return Number(boost[2]);
  return provider === "meta"
    ? positive(e.AI_META_DAILY_BUDGET_USD, DEFAULTS.meta)
    : positive(e.AI_DAILY_BUDGET_USD, DEFAULTS.deepseek);
}
