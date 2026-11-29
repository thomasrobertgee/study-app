import { redirect } from "next/navigation";
import { AppShell } from "@/components/layout/AppShell";
import { getSupabaseConfig, isAdminEmail } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function AuthenticatedAppLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const { configured } = getSupabaseConfig();
  if (!configured) {
    redirect("/login?config=missing");
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  return (
    <AppShell
      userEmail={user.email ?? "Authorised User"}
      isAdmin={isAdminEmail(user.email)}
    >
      {children}
    </AppShell>
  );
}
