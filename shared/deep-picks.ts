export type DeepMode = 'points' | 'puffer';
export interface DeepState {
  mode: DeepMode;
  prompt: string;
  index: number;
  round: number;
  serial: number;
  ends: number;
  lives: Record<string, number>;
  seen: number[];
  acted: string[];
  rarity: Record<string, number>;
  used: DeepPick[];
  recap: { index: number; rarity: Record<string, number>; used: DeepPick[] }[];
  last: string;
}

export interface DeepPick { label: string; player: string; points: number; awarded?: number }
export interface DeepRecapPage { index: number; start: number; total: number; instance: number; rows: { label: string; picks: number; value: number; earned?: number }[] }
