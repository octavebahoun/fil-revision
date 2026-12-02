import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { mkdirSync } from "node:fs";
import { admin, login, makeUser, removeUser } from "./helpers";
import { seedDeck } from "../helpers/seed";

const SHOTS = process.env.E2E_SCREENSHOTS;

async function axe(page: Page) {
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  return results.violations
    .filter((v) => v.impact === "serious" || v.impact === "critical")
    .map((v) => `${v.id} : ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`);
}

async function shot(page: Page, name: string) {
  if (!SHOTS) return;
  mkdirSync(SHOTS, { recursive: true });
  for (const scheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    await page.waitForTimeout(450);
    await page.screenshot({ path: `${SHOTS}/${name}-${test.info().project.name}-${scheme}.png`, fullPage: true });
  }
  await page.emulateMedia({ colorScheme: "light" });
}

test("schéma dessiné : dessiner, se tester, noir et blanc, gardé au retour", async ({ page }) => {
  test.setTimeout(240_000);
  const user = await makeUser("schema");
  try {
    const deck = await seedDeck(admin(), user.id, { notions: 1 });
    const notionId = deck.notions[0]!;
    await admin()
      .from("notions")
      .update({
        source_text:
          "[p. 1]\nLe client envoie une requête au serveur. Le serveur interroge la base de données. Il renvoie ensuite la réponse au client.",
      })
      .eq("id", notionId);

    await login(page, user.email, user.password);
    await page.goto(`/notions/${notionId}`);
    await page.getByRole("link", { name: "Voir en schéma" }).click();
    await expect(page).toHaveURL(new RegExp(`/schema/${notionId}`), { timeout: 60_000 });
    expect(await axe(page), "écran vide").toEqual([]);

    // L'IA (simulée ici) dessine le schéma.
    await page.getByRole("button", { name: "Dessiner le schéma" }).click();
    await expect(page.getByRole("heading", { name: "Notion 1", level: 2 })).toBeVisible({ timeout: 60_000 });
    await expect(page.getByText("À retenir :")).toBeVisible();
    await expect(page.locator("figure svg path").first()).toBeAttached();
    await page.waitForTimeout(500);
    expect(await axe(page), "schéma dessiné").toEqual([]);
    await shot(page, "schema");

    // Me tester : les éléments sont cachés, « Montrer » en révèle un et y place le focus.
    await page.getByRole("button", { name: "Me tester" }).click();
    await expect(page.getByRole("button", { name: "Me tester" })).toHaveAttribute("aria-pressed", "true");
    const show = page.getByRole("button", { name: /^Montrer/ });
    const hidden = await show.count();
    expect(hidden).toBeGreaterThan(1);
    await shot(page, "schema-test");
    await show.first().click();
    await expect(show).toHaveCount(hidden - 1);
    await expect(page.getByText("Le client envoie une requête au serveur.").first()).toBeVisible();
    expect(await axe(page), "mode test").toEqual([]);

    // Noir et blanc : mémorisé sur l'appareil ; le schéma est gardé (pas redessiné) au retour.
    await page.getByRole("button", { name: "Noir et blanc" }).click();
    await page.reload();
    await expect(page.getByRole("heading", { name: "Notion 1", level: 2 })).toBeVisible({ timeout: 60_000 });
    await expect(page.getByRole("button", { name: "Dessiner le schéma" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Noir et blanc" })).toHaveAttribute("aria-pressed", "true");
    await shot(page, "schema-noir-blanc");
    const { count } = await admin()
      .from("illustrations")
      .select("id", { count: "exact", head: true })
      .eq("notion_id", notionId);
    expect(count).toBe(1);
  } finally {
    await removeUser(user.id);
  }
});
