export function normalizeMcqText(value: string): string {
  return value
    .toLowerCase()
    .replace(/^[a-d]\s*[\)\.\:]\s*/i, "")
    .replace(/[\s]+/g, " ")
    .trim();
}

export function checkMcqAnswer(
  userAnswer: string,
  modelAnswer: string,
  options: string[] | null,
): boolean {
  const normUser = normalizeMcqText(userAnswer);
  const normModel = normalizeMcqText(modelAnswer);
  if (!normUser) {
    return false;
  }
  if (normUser === normModel) {
    return true;
  }

  const letterMatch = modelAnswer.trim().match(/^([a-d])(?:[\)\.\:]|\s|$)/i);
  if (letterMatch && options && options.length > 0) {
    const idx = letterMatch[1].toUpperCase().charCodeAt(0) - 65;
    if (idx >= 0 && idx < options.length) {
      if (normalizeMcqText(options[idx]) === normUser) {
        return true;
      }
    }
  }

  return false;
}

export function checkExactFillGap(
  userAnswer: string,
  modelAnswer: string,
): boolean {
  const clean = (s: string) =>
    s
      .toLowerCase()
      .replace(/[^\w\s./%-]/g, "")
      .replace(/\s+/g, " ")
      .trim();

  const cleanedUser = clean(userAnswer);
  if (!cleanedUser) {
    return false;
  }
  if (cleanedUser === clean(modelAnswer)) {
    return true;
  }

  const userParts = userAnswer.split("|").map(clean).filter(Boolean);
  const modelParts = modelAnswer.split(/[|;,]/).map(clean).filter(Boolean);
  if (
    userParts.length > 1 &&
    userParts.length === modelParts.length &&
    userParts.every((part, idx) => part === modelParts[idx])
  ) {
    return true;
  }

  return false;
}

export function countPromptGaps(prompt: string): number {
  const matches = prompt.match(/_{3,}|\[blank\]/gi);
  return matches && matches.length > 1 ? matches.length : 1;
}
