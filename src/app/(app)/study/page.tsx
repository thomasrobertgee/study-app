import { StudyEngineClient } from "@/components/study/StudyEngineClient";
import {
  loadStudyQueue,
  type StudyCard,
  type StudyDocFilter,
  type StudyMode,
  type StudyModeCounts,
} from "@/lib/study/queue";
import { isAdminEmail } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";
import type { QuestionType } from "@/types/database";

interface StudyPageProps {
  searchParams: Promise<{
    mode?: string;
    docId?: string;
    type?: string;
    highYield?: string;
  }>;
}

function parseMode(raw?: string): StudyMode {
  if (raw === "sprint" || raw === "leech" || raw === "daily") {
    return raw;
  }
  return "daily";
}

function parseTypeFilter(raw?: string): "all" | QuestionType {
  if (raw === "mcq" || raw === "fill_gap" || raw === "short_answer") {
    return raw;
  }
  return "all";
}

export default async function StudyPage({ searchParams }: StudyPageProps) {
  const params = await searchParams;
  const initialMode = parseMode(params.mode);
  const initialTypeFilter = parseTypeFilter(params.type);
  const initialHighYieldOnly = params.highYield === "true";
  const initialDocId = params.docId?.trim() || null;

  let counts: StudyModeCounts = {
    dailyDue: 0,
    sprintDue: 0,
    leechCount: 0,
    totalVerified: 0,
    highYieldCount: 0,
    typeCounts: {
      all: 0,
      mcq: 0,
      fill_gap: 0,
      short_answer: 0,
    },
  };
  let cards: StudyCard[] = [];
  let docFilter: StudyDocFilter | null = null;
  let schemaReady = true;
  let isAdmin = false;

  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (user) {
      isAdmin = isAdminEmail(user.email);
      const loaded = await loadStudyQueue(supabase, {
        userId: user.id,
        mode: initialMode,
        typeFilter: initialTypeFilter,
        highYieldOnly: initialHighYieldOnly,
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
      initialTypeFilter={initialTypeFilter}
      initialHighYieldOnly={initialHighYieldOnly}
      initialCounts={counts}
      initialCards={cards}
      initialDocFilter={docFilter}
      isAdmin={isAdmin}
      schemaReady={schemaReady}
    />
  );
}
