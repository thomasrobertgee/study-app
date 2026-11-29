import {
  createEmptyCard,
  fsrs,
  Rating,
  State,
  type Card,
  type Grade,
} from "ts-fsrs";
import type { ConfidenceLevel, Json } from "@/types/database";

export { Rating, State };
export type { Card, Grade };

const scheduler = fsrs({
  request_retention: 0.9,
  enable_fuzz: true,
  enable_short_term: true,
});

export type FsrsRatingLabel = "Again" | "Hard" | "Good" | "Easy";

export interface SerializedFsrsCard {
  due: string;
  stability: number;
  difficulty: number;
  scheduled_days: number;
  learning_steps: number;
  reps: number;
  lapses: number;
  state: number;
  last_review?: string;
}

export interface ScheduledQuestionUpdate {
  fsrs_state: Json;
  due_date: string;
  lapse_count: number;
}

export function createInitialFsrsState(now: Date = new Date()): Json {
  return serializeFsrsCard(createEmptyCard(now));
}

export function serializeFsrsCard(card: Card): SerializedFsrsCard & Json {
  const serialized: SerializedFsrsCard = {
    due: card.due.toISOString(),
    stability: card.stability,
    difficulty: card.difficulty,
    scheduled_days: card.scheduled_days,
    learning_steps: card.learning_steps,
    reps: card.reps,
    lapses: card.lapses,
    state: card.state,
  };

  if (card.last_review) {
    serialized.last_review = card.last_review.toISOString();
  }

  return serialized as SerializedFsrsCard & Json;
}

export function deserializeFsrsCard(
  rawState: unknown,
  fallbackNow: Date = new Date(),
): Card {
  if (!rawState || typeof rawState !== "object" || Array.isArray(rawState)) {
    return createEmptyCard(fallbackNow);
  }

  const record = rawState as Record<string, unknown>;
  if (typeof record.due !== "string" || typeof record.state !== "number") {
    return createEmptyCard(fallbackNow);
  }

  const dueDate = new Date(record.due);
  if (Number.isNaN(dueDate.getTime())) {
    return createEmptyCard(fallbackNow);
  }

  const card: Card = {
    due: dueDate,
    stability: typeof record.stability === "number" ? record.stability : 0,
    difficulty: typeof record.difficulty === "number" ? record.difficulty : 0,
    scheduled_days:
      typeof record.scheduled_days === "number" ? record.scheduled_days : 0,
    learning_steps:
      typeof record.learning_steps === "number" ? record.learning_steps : 0,
    reps: typeof record.reps === "number" ? record.reps : 0,
    lapses: typeof record.lapses === "number" ? record.lapses : 0,
    state: record.state as State,
  };

  if (typeof record.last_review === "string") {
    const parsedLastReview = new Date(record.last_review);
    if (!Number.isNaN(parsedLastReview.getTime())) {
      card.last_review = parsedLastReview;
    }
  }

  return card;
}

/**
 * Maps objective question accuracy + confidence to an FSRS rating.
 * Researched or incorrect answers return Rating.Again; Correct + Guessed (or Unsure) -> Hard.
 */
export function mapObjectiveToFsrsRating(
  isCorrect: boolean,
  confidence: ConfidenceLevel,
): Grade {
  if (!isCorrect || confidence === "researched") {
    return Rating.Again;
  }
  if (confidence === "guessed" || confidence === "unsure") {
    return Rating.Hard;
  }
  return Rating.Good;
}

/**
 * Maps AI-graded short-answer percentage score to an FSRS rating:
 * < 50% -> Again | 50-74% -> Hard | 75-94% -> Good | 95%+ -> Easy
 */
export function mapScorePercentToFsrsRating(percentage: number): Grade {
  if (percentage < 50) {
    return Rating.Again;
  }
  if (percentage < 75) {
    return Rating.Hard;
  }
  if (percentage < 95) {
    return Rating.Good;
  }
  return Rating.Easy;
}

export function getFsrsRatingLabel(rating: Grade): FsrsRatingLabel {
  switch (rating) {
    case Rating.Again:
      return "Again";
    case Rating.Hard:
      return "Hard";
    case Rating.Good:
      return "Good";
    case Rating.Easy:
      return "Easy";
  }
}

export function formatRelativeInterval(
  dueIso: string,
  now: Date = new Date(),
): string {
  const dueMs = new Date(dueIso).getTime();
  const diffMinutes = Math.max(1, Math.round((dueMs - now.getTime()) / 60000));

  if (diffMinutes < 60) {
    return `${diffMinutes} min`;
  }

  const diffHours = Math.round(diffMinutes / 60);
  if (diffHours < 24) {
    return `${diffHours} hr${diffHours === 1 ? "" : "s"}`;
  }

  const diffDays = Math.round(diffHours / 24);
  if (diffDays < 30) {
    return `${diffDays} day${diffDays === 1 ? "" : "s"}`;
  }

  const diffMonths = Math.round(diffDays / 30);
  return `${diffMonths} mo${diffMonths === 1 ? "" : "s"}`;
}

export function scheduleReview(
  rawState: unknown,
  rating: Grade,
  now: Date = new Date(),
  currentLapseCount?: number,
  options?: { skipLapsePenalty?: boolean },
): ScheduledQuestionUpdate {
  const currentCard = deserializeFsrsCard(rawState, now);
  const { card: nextCard } = scheduler.next(currentCard, now, rating);

  const baselineLapses = Math.max(
    currentCard.lapses,
    currentLapseCount ?? 0,
  );
  const lapseCount = options?.skipLapsePenalty
    ? baselineLapses
    : rating === Rating.Again
      ? Math.max(nextCard.lapses, baselineLapses + 1)
      : Math.max(nextCard.lapses, baselineLapses);

  const persistedCard: Card = {
    ...nextCard,
    lapses: lapseCount,
  };

  return {
    fsrs_state: serializeFsrsCard(persistedCard),
    due_date: persistedCard.due.toISOString(),
    lapse_count: lapseCount,
  };
}
