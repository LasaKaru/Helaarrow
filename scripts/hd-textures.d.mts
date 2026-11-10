/** Types for scripts/hd-textures.mjs (the HD texture pack, R2). */
export interface HdAsset {
  name?: string;
  tags?: string[];
  categories?: string[];
  download_count?: number;
}
export const SLOTS: Record<'grass' | 'soil' | 'rock' | 'sand', { want: string[]; avoid: string[] }>;
export function pickAsset(assets: Record<string, HdAsset>, slot: keyof typeof SLOTS): string | null;
