import { NextResponse } from "next/server";
import { Resend } from "resend";
import { requireAuthenticatedUser } from "@/lib/supabase/auth-guard";
import { getAdminEmail } from "@/lib/supabase/config";
import type { FeedbackType } from "@/types/database";

interface FeedbackRequestBody {
  type?: unknown;
  questionId?: unknown;
  message?: unknown;
}

const VALID_TYPES = new Set<FeedbackType>([
  "bug",
  "question_issue",
  "feature_request",
  "other",
]);

const TYPE_LABELS: Record<FeedbackType, string> = {
  bug: "Bug Report",
  question_issue: "Question / Doctrine Issue",
  feature_request: "Feature Request",
  other: "Other Feedback",
};

export async function POST(request: Request) {
  const auth = await requireAuthenticatedUser();
  if (!auth.ok) {
    return auth.response;
  }
  const { supabase, userId, userEmail } = auth;

  let body: FeedbackRequestBody;
  try {
    body = (await request.json()) as FeedbackRequestBody;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const rawType = typeof body.type === "string" ? body.type.trim() : "other";
  const type: FeedbackType = VALID_TYPES.has(rawType as FeedbackType)
    ? (rawType as FeedbackType)
    : "other";

  const message =
    typeof body.message === "string" ? body.message.trim() : "";
  if (message.length < 3) {
    return NextResponse.json(
      { error: "Please enter a brief description (at least 3 characters)." },
      { status: 400 },
    );
  }
  if (message.length > 4000) {
    return NextResponse.json(
      { error: "Message is too long (maximum 4,000 characters)." },
      { status: 400 },
    );
  }

  const questionId =
    typeof body.questionId === "string" && body.questionId.trim()
      ? body.questionId.trim()
      : null;

  let questionPrompt: string | null = null;
  if (questionId) {
    const { data: qRow } = await supabase
      .from("questions")
      .select("id, prompt")
      .eq("id", questionId)
      .maybeSingle();
    if (qRow) {
      questionPrompt = qRow.prompt;
    }
  }

  const { data: savedRow, error: insertError } = await supabase
    .from("feedback")
    .insert({
      user_id: userId,
      user_email: userEmail,
      type,
      question_id: questionId,
      message,
    })
    .select("id")
    .single();

  if (insertError) {
    return NextResponse.json(
      { error: `Failed to save feedback: ${insertError.message}` },
      { status: 500 },
    );
  }

  const resendApiKey = process.env.RESEND_API_KEY?.trim();
  const adminEmail = getAdminEmail();
  const fromEmail =
    process.env.RESEND_FROM_EMAIL?.trim() ||
    "FRV SO1 Study Vault <onboarding@resend.dev>";

  let emailSent = false;
  if (resendApiKey && adminEmail) {
    const resend = new Resend(resendApiKey);
    const subjectPrefix = `[FRV SO1 ${TYPE_LABELS[type]}]`;
    const subject = questionId
      ? `${subjectPrefix} Question ${questionId.slice(0, 8)} — from ${userEmail}`
      : `${subjectPrefix} From ${userEmail}`;

    const lines = [
      `Category: ${TYPE_LABELS[type]} (${type})`,
      `From User: ${userEmail} (${userId})`,
      questionId ? `Question ID: ${questionId}` : "Question ID: N/A",
      questionPrompt ? `Question Prompt: ${questionPrompt}` : null,
      "",
      "Message:",
      message,
    ]
      .filter((l): l is string => l !== null)
      .join("\n");

    const { error: emailError } = await resend.emails.send({
      from: fromEmail,
      to: adminEmail,
      replyTo: userEmail || undefined,
      subject,
      text: lines,
    });

    if (emailError) {
      return NextResponse.json({
        id: savedRow.id,
        emailSent: false,
        warning: `Saved to database, but email delivery failed: ${emailError.message}`,
      });
    }
    emailSent = true;
  }

  return NextResponse.json({
    id: savedRow.id,
    emailSent,
  });
}
