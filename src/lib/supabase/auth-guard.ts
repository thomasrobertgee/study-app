import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getSupabaseConfig, isAdminEmail } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";

export type AuthGuardResult =
  | {
      ok: true;
      supabase: Awaited<ReturnType<typeof createClient>>;
      userId: string;
      userEmail: string;
      isAdmin: boolean;
    }
  | {
      ok: false;
      response: NextResponse;
    };

export type AdminGuardResult =
  | {
      ok: true;
      supabase: Awaited<ReturnType<typeof createClient>>;
      adminSupabase: ReturnType<typeof createAdminClient>;
      userId: string;
      userEmail: string;
    }
  | {
      ok: false;
      response: NextResponse;
    };

export async function requireAuthenticatedUser(): Promise<AuthGuardResult> {
  const { configured } = getSupabaseConfig();
  if (!configured) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Supabase environment variables are not configured." },
        { status: 503 },
      ),
    };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return {
      ok: false,
      response: NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
    };
  }

  const userEmail = user.email ?? "";
  return {
    ok: true,
    supabase,
    userId: user.id,
    userEmail,
    isAdmin: isAdminEmail(userEmail),
  };
}

export async function requireAdminUser(): Promise<AdminGuardResult> {
  const auth = await requireAuthenticatedUser();
  if (!auth.ok) {
    return auth;
  }

  if (!auth.isAdmin) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Forbidden: Admin access required." },
        { status: 403 },
      ),
    };
  }

  let adminSupabase: ReturnType<typeof createAdminClient>;
  try {
    adminSupabase = createAdminClient();
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Admin client unavailable.";
    return {
      ok: false,
      response: NextResponse.json({ error: message }, { status: 503 }),
    };
  }

  return {
    ok: true,
    supabase: auth.supabase,
    adminSupabase,
    userId: auth.userId,
    userEmail: auth.userEmail,
  };
}
