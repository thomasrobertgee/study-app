export const DOCTRINE_GROUPS = [
  "OMS",
  "OPP",
  "OPG",
  "ORG",
  "ORP",
  "POL",
  "SEMP",
  "Legislation / Other",
] as const;

export type DoctrineGroup = (typeof DOCTRINE_GROUPS)[number];

export interface DoctrineLibraryDoc {
  id: string;
  title: string;
  rawCategory: string;
  group: DoctrineGroup;
  chunkCount: number;
  pageCount: number;
}

export interface DoctrineCategoryPill {
  id: "All" | DoctrineGroup;
  label: string;
  count: number;
}

export function isExcludedDoctrineDoc(doc: {
  title: string;
  category?: string | null;
}): boolean {
  const combined = `${doc.title} ${doc.category ?? ""}`;
  return /field emergency response guide|\bferg\b/i.test(combined);
}

export function classifyDoctrineGroup(doc: {
  title: string;
  category?: string | null;
}): DoctrineGroup {
  const title = doc.title.trim();
  const rawCategory = (doc.category ?? "").trim().toUpperCase();

  if (/^OMS\b/i.test(title)) {
    return "OMS";
  }
  if (/^OPP\b/i.test(title)) {
    return "OPP";
  }
  if (/^OPG\b/i.test(title)) {
    return "OPG";
  }
  if (/^ORG\b/i.test(title)) {
    return "ORG";
  }
  if (/^ORP\b/i.test(title)) {
    return "ORP";
  }
  if (/^POL\b/i.test(title) || /\bPolicy\b/i.test(title)) {
    return "POL";
  }
  if (
    /\bSEMP\b|State Emergency Management Plan/i.test(title) ||
    rawCategory === "SEMP"
  ) {
    return "SEMP";
  }

  return "Legislation / Other";
}

export function buildDoctrineCategoryPills(
  docs: DoctrineLibraryDoc[],
): DoctrineCategoryPill[] {
  const counts = new Map<DoctrineGroup, number>();
  for (const doc of docs) {
    counts.set(doc.group, (counts.get(doc.group) ?? 0) + 1);
  }

  const pills: DoctrineCategoryPill[] = [
    { id: "All", label: "All", count: docs.length },
  ];

  for (const group of DOCTRINE_GROUPS) {
    const count = counts.get(group) ?? 0;
    if (count > 0) {
      pills.push({ id: group, label: group, count });
    }
  }

  return pills;
}
