import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";
import { requireUser } from "@/lib/auth/session";
import { IllustrationSpec } from "@/lib/illustration/spec";
import { PageHeader } from "@/components/common/page-header";
import { IllustrationStudio } from "@/components/illustration/illustration-studio";

export const metadata: Metadata = { title: "Schéma" };

export default async function SchemaPage({ params }: PageProps<"/schema/[id]">) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const { supabase } = await requireUser();
  const { data: notion } = await supabase
    .from("notions")
    .select("id, title, document_id, documents(title)")
    .eq("id", id)
    .maybeSingle();
  if (!notion) notFound();
  const { data: row } = await supabase.from("illustrations").select("spec").eq("notion_id", id).maybeSingle();
  const saved = row ? IllustrationSpec.safeParse(row.spec) : null;
  const doc = notion.documents as unknown as { title: string };
  return (
    <>
      <PageHeader title="Schéma" subtitle={notion.title} back={{ href: `/notions/${notion.id}`, label: "La notion" }} />
      <IllustrationStudio
        notionId={notion.id}
        initial={saved?.success ? saved.data : null}
        documentId={notion.document_id}
        documentTitle={doc.title}
      />
    </>
  );
}
