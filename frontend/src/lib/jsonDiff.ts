export type DiffLineStatus = 'unchanged' | 'removed' | 'added';

export interface DiffLine {
  text: string;
  status: DiffLineStatus;
}

export interface JsonSideBySideDiff {
  beforeLines: DiffLine[];
  proposedLines: DiffLine[];
}

function sortKeysDeep(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(sortKeysDeep);
  }
  if (value !== null && typeof value === 'object') {
    const record = value as Record<string, unknown>;
    const sorted: Record<string, unknown> = {};
    for (const key of Object.keys(record).sort()) {
      sorted[key] = sortKeysDeep(record[key]);
    }
    return sorted;
  }
  return value;
}

function toLines(value: unknown): string[] {
  return JSON.stringify(sortKeysDeep(value), null, 2).split('\n');
}

/**
 * Strip trailing comma when comparing lines so appending an array item or
 * object property does not mark the preceding unchanged line as modified.
 */
function normalizeForCompare(line: string): string {
  return line.replace(/,\s*$/, '');
}

export function computeJsonSideBySideDiff(
  before: Record<string, unknown> | null,
  proposed: Record<string, unknown>,
): JsonSideBySideDiff {
  if (before === null) {
    return {
      beforeLines: [{ text: 'null', status: 'unchanged' }],
      proposedLines: toLines(proposed).map((text) => ({ text, status: 'added' })),
    };
  }

  const a = toLines(before);
  const b = toLines(proposed);
  const m = a.length;
  const n = b.length;

  // Classic LCS DP table
  const dp: number[][] = Array.from({ length: m + 1 }, () =>
    Array.from({ length: n + 1 }, () => 0),
  );

  for (let i = m - 1; i >= 0; i--) {
    const row = dp[i]!;
    const nextRow = dp[i + 1]!;
    const lineA = normalizeForCompare(a[i]!);
    for (let j = n - 1; j >= 0; j--) {
      if (lineA === normalizeForCompare(b[j]!)) {
        row[j] = (nextRow[j + 1] ?? 0) + 1;
      } else {
        row[j] = Math.max(nextRow[j] ?? 0, row[j + 1] ?? 0);
      }
    }
  }

  const beforeLines: DiffLine[] = [];
  const proposedLines: DiffLine[] = [];

  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (normalizeForCompare(a[i]!) === normalizeForCompare(b[j]!)) {
      beforeLines.push({ text: a[i]!, status: 'unchanged' });
      proposedLines.push({ text: b[j]!, status: 'unchanged' });
      i++;
      j++;
    } else if ((dp[i + 1]?.[j] ?? 0) >= (dp[i]?.[j + 1] ?? 0)) {
      beforeLines.push({ text: a[i]!, status: 'removed' });
      i++;
    } else {
      proposedLines.push({ text: b[j]!, status: 'added' });
      j++;
    }
  }

  while (i < m) {
    beforeLines.push({ text: a[i]!, status: 'removed' });
    i++;
  }
  while (j < n) {
    proposedLines.push({ text: b[j]!, status: 'added' });
    j++;
  }

  return { beforeLines, proposedLines };
}
