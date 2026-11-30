import { DoctrineSearchClient } from "@/components/search/DoctrineSearchClient";
import type { DoctrineLibraryDoc } from "@/lib/doctrine/categories";
import { fetchDoctrineLibrary } from "@/lib/doctrine/library-data";
import { createClient } from "@/lib/supabase/server";

export default async function DoctrineSearchPage() {
  let initialDocs: DoctrineLibraryDoc[] = [];
  let schemaReady = true;

  try {
    const supabase = await createClient();
    initialDocs = await fetchDoctrineLibrary(supabase);
  } catch {
    schemaReady = false;
  }

  return (
    <DoctrineSearchClient initialDocs={initialDocs} schemaReady={schemaReady} />
  );
}
