import { StudyEngineClient } from "@/components/study/StudyEngineClient";
import {
  loadStudyQueue,
  type StudyCard,
  type StudyDocFilter,
  type StudyMode,
  type StudyModeCounts,
} from "@/lib/study/queue";
import { createClient } from "@/lib/supabase/server";

interface StudyPageProps {
  searchParams: Promise<{ mode?: string; docId?: string }>;
}

function parseMode(raw?: string): StudyMode {
  if (raw === "sprint" || raw === "leech" || raw === "daily") {
    return raw;
  }
  return "daily";
}

export default async function StudyPage({ searchParams }: StudyPageProps) {
  const params = await searchParams;
  const initialMode = parseMode(params.mode);
  const initialDocId = params.docId?.trim() || null;

  let counts: StudyModeCounts = {
    dailyDue: 0,
    sprintDue: 0,
    leechCount: 0,
    totalVerified: 0,
  };
  let cards: StudyCard[] = [];
  let docFilter: StudyDocFilter | null = null;
  let schemaReady = true;

  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (user) {
      const loaded = await loadStudyQueue(supabase, {
        userId: user.id,
        mode: initialMode,
        docId: initialDocId,
      });
      counts = loaded.counts;
      cards = loaded.cards;
      docFilter = loaded.docFilter;
    }
  } catch {
    schemaReady = false;
  }

  return (
    <StudyEngineClient
      initialMode={initialMode}
      initialCounts={counts}
      initialCards={cards}
      initialDocFilter={docFilter}
      schemaReady={schemaReady}
    />
  );
}
