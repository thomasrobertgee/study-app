"use server";

import { timingSafeEqual } from "crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { getSignupInviteCode, getSupabaseConfig } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";

export interface AuthActionState {
  error: string | null;
  notice?: string | null;
}

export type LoginActionState = AuthActionState;

function safeInviteCompare(submitted: string, expected: string): boolean {
  const a = Buffer.from(submitted.trim(), "utf8");
  const b = Buffer.from(expected.trim(), "utf8");
  if (a.length === 0 || a.length !== b.length) {
    return false;
  }
  return timingSafeEqual(a, b);
}

export async function signIn(
  _prevState: AuthActionState,
  formData: FormData,
): Promise<AuthActionState> {
  const { configured } = getSupabaseConfig();
  if (!configured) {
    return {
      error:
        "Supabase environment variables are not configured. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY in .env.local.",
    };
  }

  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const nextRaw = String(formData.get("next") ?? "/dashboard");
  const nextPath =
    nextRaw.startsWith("/") && !nextRaw.startsWith("//")
      ? nextRaw
      : "/dashboard";

  if (!email || !password) {
    return { error: "Enter both your email and password." };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({
    email,
    password,
  });

  if (error) {
    return { error: error.message };
  }

  revalidatePath("/", "layout");
  redirect(nextPath);
}

export async function signUp(
  _prevState: AuthActionState,
  formData: FormData,
): Promise<AuthActionState> {
  const { configured } = getSupabaseConfig();
  if (!configured) {
    return {
      error:
        "Supabase environment variables are not configured. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY in .env.local.",
    };
  }

  const expectedInviteCode = getSignupInviteCode();
  if (!expectedInviteCode) {
    return {
      error:
        "Sign-up is currently closed (SIGNUP_INVITE_CODE is not configured on the server).",
    };
  }

  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  const inviteCode = String(formData.get("inviteCode") ?? "");
  const nextRaw = String(formData.get("next") ?? "/dashboard");
  const nextPath =
    nextRaw.startsWith("/") && !nextRaw.startsWith("//")
      ? nextRaw
      : "/dashboard";

  if (!email || !password || !inviteCode) {
    return {
      error: "Enter your email, password, and colleague invite code.",
    };
  }

  if (password.length < 8) {
    return {
      error: "Password must be at least 8 characters long.",
    };
  }

  if (!safeInviteCompare(inviteCode, expectedInviteCode)) {
    return {
      error: "Invalid invite code. Request a valid code from your administrator.",
    };
  }

  const hasServiceRole = Boolean(
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim(),
  );

  if (hasServiceRole) {
    const adminSupabase = createAdminClient();
    const { error: createError } = await adminSupabase.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
    });

    if (createError) {
      return { error: createError.message };
    }

    const supabase = await createClient();
    const { error: signInError } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (signInError) {
      return { error: signInError.message };
    }

    revalidatePath("/", "layout");
    redirect(nextPath);
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
  });

  if (error) {
    return { error: error.message };
  }

  if (!data.session) {
    return {
      error: null,
      notice:
        "Account created. Check your inbox to confirm your email before signing in.",
    };
  }

  revalidatePath("/", "layout");
  redirect(nextPath);
}

export async function signOut() {
  const { configured } = getSupabaseConfig();
  if (configured) {
    const supabase = await createClient();
    await supabase.auth.signOut();
  }
  revalidatePath("/", "layout");
  redirect("/login");
}
