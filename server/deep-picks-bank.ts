import { generatedPrompts, type PromptSeed } from './deep-generated.js';
import { extraDeepEntries } from './deep-extra.js';
import { answerKey, type DeepCategory } from './deep-matching.js';

const countryAliases: Record<string, string[]> = {
  'United States': ['US', 'USA', 'United States of America'],
  'United Kingdom': ['UK'],
  'Czechia': ['Czech Republic'],
  'Myanmar (Burma)': ['Myanmar', 'Burma'],
  'Türkiye': ['Turkey'],
  'Côte d’Ivoire': ['Ivory Coast'],
  'South Korea': ['Republic of Korea'],
  'North Korea': ['DPRK'],
};

const curated: DeepCategory[] = extraDeepEntries.map(([prompt, ...tiers]) => ({
  prompt, family: 'General knowledge', limited: true,
  answers: tiers.flatMap((tier, index) => tier.split('|').map(entry => {
    const [label, ...aliases] = entry.split('=');
    return { label, points: index + 1, keys: [label, ...aliases].map(answerKey) };
  })),
}));

const cachedAnswers = new Map<PromptSeed, DeepCategory['answers']>();
export const deepCategories: DeepCategory[] = [...curated, ...generatedPrompts().map(seed => ({
  prompt: seed.prompt, family: seed.family, limited: seed.limited, size: seed.answers.length,
  get answers() {
    const cached = cachedAnswers.get(seed);
    if (cached) return cached;
    const commonCount = seed.answers.filter(label => seed.familiar.has(label)).length;
    const answers = seed.answers.map(label => ({
      label, points: seed.familiar.has(label) ? (commonCount >= 4 ? 1 : 2) : 3,
      keys: [label, ...(seed.family === 'Geography' ? countryAliases[label] ?? [] : [])].map(answerKey),
    }));
    if (cachedAnswers.size >= 8) cachedAnswers.delete(cachedAnswers.keys().next().value!);
    cachedAnswers.set(seed, answers);
    return answers;
  },
}))];

// Counts belong to this server and are kept separate for each prompt.
const history = new Map<number, Map<string, number>>();

export function rarityFor(index: number) {
  const counts = history.get(index);
  if (!counts || counts.size < 3) return {};
  let total = 0, peak = 0;
  for (const count of counts.values()) { total += count; peak = Math.max(peak, count); }
  if (total < 12 || peak < 4) return {};
  return Object.fromEntries(deepCategories[index].answers.map(({ label }) => {
    const ratio = (counts.get(label) ?? 0) / peak;
    return [label, ratio >= .5 ? 1 : ratio >= .15 ? 2 : 3];
  }));
}

export function recordPick(index: number, label: string) {
  const counts = history.get(index) ?? new Map<string, number>();
  counts.set(label, (counts.get(label) ?? 0) + 1);
  history.set(index, counts);
}
