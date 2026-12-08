export type DeepAnswer = { label: string; points: number; keys: string[] };
export type DeepCategory = { prompt: string; answers: DeepAnswer[]; family?: string; limited?: boolean; size?: number };

export function answerKey(value: string) {
  return value.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]/g, '');
}

function editDistance(a: string, b: string) {
  const rows = [Array.from({ length: b.length + 1 }, (_, i) => i)];
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(row[j - 1] + 1, rows[i - 1][j] + 1, rows[i - 1][j - 1] + Number(a[i - 1] !== b[j - 1]));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) row[j] = Math.min(row[j], rows[i - 2][j - 2] + 1);
    }
    rows.push(row);
  }
  return rows[a.length][b.length];
}

export function matchDeepAnswer(category: DeepCategory, input: string): { answer?: DeepAnswer; correction?: string } {
  const key = answerKey(input);
  if (!key) return {};
  const exact = category.answers.find(answer => answer.keys.includes(key));
  if (exact) return { answer: exact };
  // On a constrained word prompt a one-letter change could turn a different real word into a legal one.
  if (category.family === 'Words' || category.family === 'Numbers' || key.length < 4 || /\d/.test(key)) return {};
  const limit = key.length >= 9 ? 2 : 1;
  let best = limit + 1;
  let candidate: DeepAnswer | undefined;
  let tied = false;
  for (const answer of category.answers) {
    for (const alias of answer.keys) {
      if (alias.length < 4 || Math.abs(alias.length - key.length) > limit) continue;
      const distance = editDistance(key, alias);
      if (distance < best) { best = distance; candidate = answer; tied = false; }
      else if (distance === best && answer !== candidate) tied = true;
    }
  }
  return candidate && !tied ? { correction: candidate.label } : {};
}

export class DeepCorrection extends Error {
  readonly accepted = false;
  constructor(readonly correction: string, readonly serial: number) {
    super(`Did you mean ${correction}?`);
  }
}
