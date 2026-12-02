import { createClient } from "@supabase/supabase-js";
import { loadEnv } from "./lib/load-env";
loadEnv({ prod: true });
const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false } });
const count = async (t: string, col: string, v: string) => (await db.from(t).select("id", { count: "exact", head: true }).eq(col, v)).count ?? -1;
const started = new Date().toISOString();
let last = "";
for (;;) {
  try {
    const [ready, gen, queued, err] = await Promise.all([count("notions", "status", "ready"), count("notions", "status", "generating"), count("jobs", "status", "queued"), count("notions", "status", "error")]);
    const { data: calls } = await db.from("ai_calls").select("provider, ok, cost_usd, error_code").gte("created_at", started);
    const spent = (calls ?? []).reduce((s, c) => s + Number(c.cost_usd), 0);
    const meta = (calls ?? []).filter((c) => c.provider === "meta");
    const fails = (calls ?? []).filter((c) => !c.ok).map((c) => `${c.provider}:${c.error_code}`);
    const { count: paused } = await db.from("jobs").select("id", { count: "exact", head: true }).eq("status", "queued").eq("last_error", "budget");
    const line = `prêtes ${ready} | en cours ${gen} | erreurs ${err} | jobs en file ${queued} (pause budget ${paused}) | dépensé ${spent.toFixed(2)} $ | appels meta ${meta.length}, échecs ${fails.length}${fails.length ? " " + [...new Set(fails)].slice(0, 3).join(",") : ""}`;
    if (line !== last) console.log(line);
    last = line;
    if (gen === 0 && queued === 0) { console.log("TERMINÉ"); process.exit(0); }
    if ((paused ?? 0) > 0) { console.log("PAUSE BUDGET"); process.exit(0); }
  } catch (e) { console.log("erreur lecture", (e as Error).message); }
  await new Promise((r) => setTimeout(r, 180_000));
}
