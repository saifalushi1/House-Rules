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
  used: { label: string; player: string; points: number }[];
  last: string;
}
