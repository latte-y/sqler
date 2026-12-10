/**
 * アフィリエイト枠の設定。キーは AffiliateSlot の `slot`。
 * 設定がない枠は何も描画されない（MVP では空）。
 */
export interface AffiliateConfig {
  title: string;
  url: string;
  description?: string;
}

export const AFFILIATES: Record<string, AffiliateConfig | undefined> = {};
