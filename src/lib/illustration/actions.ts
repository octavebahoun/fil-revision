"use server";
import { z } from "zod";
import { requireUser } from "@/lib/auth/session";
import { rateLimit } from "@/lib/rate-limit";
import { getAiRouter } from "@/lib/ai/server";
import { AiError } from "@/lib/ai/types";
import { log } from "@/lib/log";
import { FicheContent } from "@/lib/content/schemas";
import { IllustrationSpec } from "@/lib/illustration/spec";
import { buildIllustrationPrompt, illustrationProblem, mockIllustration } from "@/lib/ai/tasks/illustration";

export type IllustrationResult = { ok: true; spec: IllustrationSpec } | { ok: false; message: string };

/**
 * Schéma d'une notion : renvoie celui déjà dessiné, sinon le fait dessiner par l'IA (une fois, puis gardé).
 * `fresh` force un nouveau dessin (bouton « Redessiner »).
 */
export async function drawIllustrationAction(notionId: string, fresh = false): Promise<IllustrationResult> {
  const { user, supabase } = await requireUser();
  const id = z.uuid().safeParse(notionId);
  if (!id.success) return { ok: false, message: "Notion introuvable." };

  if (!fresh) {
    const { data: row } = await supabase.from("illustrations").select("spec").eq("notion_id", id.data).maybeSingle();
    const saved = row ? IllustrationSpec.safeParse(row.spec) : null;
    if (saved?.success) return { ok: true, spec: saved.data };
  }

  if (!(await rateLimit("ai", user.id))) return { ok: false, message: "Petite pause : réessaie dans une minute." };
  const { data: n } = await supabase.from("notions").select("id, title, source_text").eq("id", id.data).maybeSingle();
  if (!n) return { ok: false, message: "Notion introuvable." };
  if (n.source_text.replace(/\[p\. \d+\]/g, "").trim().length < 40)
    return { ok: false, message: "Cette notion est trop courte pour en faire un schéma." };

  const { data: ficheRow } = await supabase
    .from("cards")
    .select("content")
    .eq("notion_id", n.id)
    .eq("type", "fiche")
    .eq("status", "active")
    .maybeSingle();
  const fiche = ficheRow ? FicheContent.safeParse(ficheRow.content) : null;

  try {
    const prompt = buildIllustrationPrompt({
      title: n.title,
      sourceText: n.source_text,
      ficheExplanation: fiche?.success ? fiche.data.explanation : undefined,
    });
    const { data, provider } = await getAiRouter().generate({
      userId: user.id,
      purpose: "illustration",
      tier: "main",
      schema: IllustrationSpec,
      system: prompt.system,
      user: prompt.user,
      maxTokens: 4000,
      temperature: 0.3,
      reasoning: "off",
      check: (spec) => illustrationProblem(spec, n.source_text),
      mock: () => mockIllustration({ title: n.title, sourceText: n.source_text }),
    });
    const { error } = await supabase
      .from("illustrations")
      .upsert({ user_id: user.id, notion_id: n.id, spec: data, provider }, { onConflict: "notion_id" });
    // Le schéma reste affiché même si l'enregistrement échoue (il sera redessiné à la prochaine visite).
    if (error) log("error", "illustration_save_failed", { code: error.code });
    return { ok: true, spec: data };
  } catch (err) {
    if (err instanceof AiError && err.code === "budget")
      return { ok: false, message: "Le budget IA du jour est atteint. Réessaie demain." };
    return { ok: false, message: "Je n'ai pas réussi à dessiner un schéma fidèle au cours. Réessaie dans un instant." };
  }
}
