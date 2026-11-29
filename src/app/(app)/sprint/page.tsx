import { StudyEngineClient } from "@/components/study/StudyEngineClient";
import {
  loadStudyQueue,
  type StudyCard,
  type StudyModeCounts,
} from "@/lib/study/queue";
import { createClient } from "@/lib/supabase/server";

export default async function SprintPage() {
  let counts: StudyModeCounts = {
    dailyDue: 0,
    sprintDue: 0,
    leechCount: 0,
    totalVerified: 0,
  };
  let cards: StudyCard[] = [];
  let schemaReady = true;

  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (user) {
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
      initialCounts={counts}
      initialCards={cards}
      initialDocFilter={null}
      schemaReady={schemaReady}
    />
  );
}
