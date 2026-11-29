import { StudyEngineClient } from "@/components/study/StudyEngineClient";
import {
  loadStudyQueue,
  type StudyCard,
  type StudyModeCounts,
} from "@/lib/study/queue";
import { isAdminEmail } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";

export default async function SprintPage() {
  let counts: StudyModeCounts = {
    dailyDue: 0,
    sprintDue: 0,
    leechCount: 0,
    totalVerified: 0,
    typeCounts: {
      all: 0,
      mcq: 0,
      fill_gap: 0,
      short_answer: 0,
    },
  };
  let cards: StudyCard[] = [];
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
        mode: "sprint",
      });
      counts = loaded.counts;
      cards = loaded.cards;
    }
  } catch {
    schemaReady = false;
  }

  return (
    <StudyEngineClient
      initialMode="sprint"
      initialTypeFilter="all"
      initialCounts={counts}
      initialCards={cards}
      initialDocFilter={null}
      isAdmin={isAdmin}
      schemaReady={schemaReady}
    />
  );
}
