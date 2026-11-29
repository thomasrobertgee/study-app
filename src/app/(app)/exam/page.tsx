import { ExamSimulatorClient } from "@/components/exam/ExamSimulatorClient";
import { createClient } from "@/lib/supabase/server";

export default async function ExamPage() {
  const bankCounts = {
    total: 0,
    mcq: 0,
    fillGap: 0,
    shortAnswer: 0,
  };
  let schemaReady = true;

  try {
    const supabase = await createClient();
    const [mcqRes, fillRes, shortRes] = await Promise.all([
      supabase
        .from("questions")
        .select("id", { count: "exact", head: true })
        .eq("status", "verified")
        .eq("type", "mcq"),
      supabase
        .from("questions")
        .select("id", { count: "exact", head: true })
        .eq("status", "verified")
        .eq("type", "fill_gap"),
      supabase
        .from("questions")
        .select("id", { count: "exact", head: true })
        .eq("status", "verified")
        .eq("type", "short_answer"),
    ]);

    if (mcqRes.error || fillRes.error || shortRes.error) {
      schemaReady = false;
    } else {
      bankCounts.mcq = mcqRes.count ?? 0;
      bankCounts.fillGap = fillRes.count ?? 0;
      bankCounts.shortAnswer = shortRes.count ?? 0;
      bankCounts.total =
        bankCounts.mcq + bankCounts.fillGap + bankCounts.shortAnswer;
    }
  } catch {
    schemaReady = false;
  }

  return (
    <ExamSimulatorClient bankCounts={bankCounts} schemaReady={schemaReady} />
  );
}
