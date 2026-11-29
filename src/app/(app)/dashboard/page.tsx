import { AnalyticsDashboardClient } from "@/components/dashboard/AnalyticsDashboardClient";
import {
  createEmptyDashboardAnalytics,
  fetchDashboardAnalytics,
} from "@/lib/analytics/dashboard-data";
import { createClient } from "@/lib/supabase/server";

export default async function DashboardPage() {
  let analytics = createEmptyDashboardAnalytics();
  let schemaReady = true;

  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (user) {
      analytics = await fetchDashboardAnalytics(supabase, user.id);
    }
  } catch {
    schemaReady = false;
  }

  return (
    <AnalyticsDashboardClient analytics={analytics} schemaReady={schemaReady} />
  );
}
