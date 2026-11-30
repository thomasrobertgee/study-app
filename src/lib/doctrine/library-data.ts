import type { SupabaseClient } from "@supabase/supabase-js";
import {
  classifyDoctrineGroup,
  isExcludedDoctrineDoc,
  type DoctrineLibraryDoc,
} from "@/lib/doctrine/categories";
import type { Database } from "@/types/database";

const PAGE_SIZE = 1000;

async function fetchAllChunkPageStats(
  supabase: SupabaseClient<Database>,
): Promise<Array<{ doc_id: string; page_number: number }>> {
  const allRows: Array<{ doc_id: string; page_number: number }> = [];
  let from = 0;

  while (true) {
    const { data, error } = await supabase
      .from("doctrine_chunks")
      .select("doc_id, page_number")
      .order("id", { ascending: true })
      .range(from, from + PAGE_SIZE - 1);

    if (error) {
      throw new Error(error.message);
    }

    const batch = data ?? [];
    allRows.push(...batch);
    if (batch.length < PAGE_SIZE) {
      break;
    }
    from += PAGE_SIZE;
  }

  return allRows;
}

export async function fetchDoctrineLibrary(
  supabase: SupabaseClient<Database>,
): Promise<DoctrineLibraryDoc[]> {
  const [docsRes, chunkStats] = await Promise.all([
    supabase
      .from("doctrine_docs")
      .select("id, title, category")
      .order("title", { ascending: true }),
    fetchAllChunkPageStats(supabase),
  ]);

  if (docsRes.error) {
    throw new Error(docsRes.error.message);
  }

  const statsMap = new Map<
    string,
    { chunkCount: number; pages: Set<number> }
  >();
  for (const row of chunkStats) {
    let entry = statsMap.get(row.doc_id);
    if (!entry) {
      entry = { chunkCount: 0, pages: new Set<number>() };
      statsMap.set(row.doc_id, entry);
    }
    entry.chunkCount += 1;
    entry.pages.add(row.page_number);
  }

  return (docsRes.data ?? [])
    .filter((doc) => !isExcludedDoctrineDoc(doc))
    .map((doc) => {
      const stat = statsMap.get(doc.id);
      return {
        id: doc.id,
        title: doc.title,
        rawCategory: doc.category,
        group: classifyDoctrineGroup(doc),
        chunkCount: stat?.chunkCount ?? 0,
        pageCount: stat?.pages.size ?? 0,
      };
    });
}
