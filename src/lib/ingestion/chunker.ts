export interface ExtractedPage {
  pageNumber: number;
  text: string;
}

export interface DoctrineChunkSegment {
  pageNumber: number;
  content: string;
}

interface WordToken {
  word: string;
  pageNumber: number;
}

/**
 * Splits page-extracted doctrine text into ~500-word overlapping segments,
 * tagging each segment with the page number where it starts.
 */
export function chunkDoctrinePages(
  pages: ExtractedPage[],
  options?: { targetWords?: number; overlapWords?: number },
): DoctrineChunkSegment[] {
  const targetWords = Math.max(50, options?.targetWords ?? 500);
  const overlapWords = Math.min(
    targetWords - 10,
    Math.max(0, options?.overlapWords ?? 80),
  );

  const tokens: WordToken[] = [];
  for (const page of pages) {
    const words = page.text
      .trim()
      .split(/\s+/)
      .filter((w) => w.length > 0);
    for (const word of words) {
      tokens.push({ word, pageNumber: page.pageNumber });
    }
  }

  if (tokens.length === 0) {
    return [];
  }

  const segments: DoctrineChunkSegment[] = [];
  const step = Math.max(1, targetWords - overlapWords);

  for (let start = 0; start < tokens.length; start += step) {
    const end = Math.min(tokens.length, start + targetWords);
    const slice = tokens.slice(start, end);
    if (slice.length === 0) {
      break;
    }

    segments.push({
      pageNumber: slice[0].pageNumber,
      content: slice.map((t) => t.word).join(" "),
    });

    if (end >= tokens.length) {
      break;
    }
  }

  return segments;
}

function pushUnitsWithLimit(
  units: string[],
  separator: string,
  maxChars: number,
  out: string[],
) {
  let current = "";
  for (const unit of units) {
    const trimmed = unit.trim();
    if (!trimmed) {
      continue;
    }

    if (trimmed.length > maxChars) {
      if (current) {
        out.push(current);
        current = "";
      }
      if (separator === "\n\n" && trimmed.includes("\n")) {
        pushUnitsWithLimit(trimmed.split(/\n/), "\n", maxChars, out);
      } else {
        for (let i = 0; i < trimmed.length; i += maxChars) {
          out.push(trimmed.slice(i, i + maxChars));
        }
      }
      continue;
    }

    const candidate = current ? `${current}${separator}${trimmed}` : trimmed;
    if (candidate.length > maxChars) {
      out.push(current);
      current = trimmed;
    } else {
      current = candidate;
    }
  }

  if (current) {
    out.push(current);
  }
}

/**
 * Splits long raw text into manageable character windows along paragraph/line
 * boundaries so LLM structured extraction does not exceed output token limits.
 */
export function splitTextForExtraction(
  text: string,
  maxChars: number = 3500,
): string[] {
  const normalized = text.replace(/\r\n/g, "\n").trim();
  if (!normalized) {
    return [];
  }
  if (normalized.length <= maxChars) {
    return [normalized];
  }

  const slices: string[] = [];
  pushUnitsWithLimit(normalized.split(/\n{2,}/), "\n\n", maxChars, slices);
  return slices;
}
