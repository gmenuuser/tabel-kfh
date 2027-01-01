// Two kinds of coal: «Обычный» (normal) and «Орех» (nut) — the same rules as the phones' CoalKind.

export type CoalKind = 'normal' | 'nut';

export const COAL_KINDS: { id: CoalKind; title: string }[] = [
  { id: 'normal', title: 'Обычный' },
  { id: 'nut', title: 'Орех' },
];

/** The owner's starting prices: 6 000 ₽ and 7 000 ₽ a ton. */
export const DEFAULT_PRICE_PER_TON_KOPECKS = 600000;
export const DEFAULT_NUT_PRICE_PER_TON_KOPECKS = 700000;

/** The kind a sale is shown with: missing or unknown (old sales) is the ordinary one. */
export function coalKindTitle(value: unknown): string {
  return value === 'nut' ? 'Орех' : 'Обычный';
}

export interface CoalPrices {
  normal: number;
  nut: number;
}

/** The prices of the coalSettings record; the defaults when the record or the field is missing. */
export function coalPrices(settings: Record<string, unknown> | undefined): CoalPrices {
  return {
    normal: Number(settings?.pricePerTonKopecks ?? DEFAULT_PRICE_PER_TON_KOPECKS),
    nut: Number(settings?.nutPricePerTonKopecks ?? DEFAULT_NUT_PRICE_PER_TON_KOPECKS),
  };
}

/** An old settings record (one price, 6500 by default) is moved to the two kinds once. */
export function needsCoalKindsMigration(settings: Record<string, unknown> | undefined): boolean {
  return !!settings && typeof settings.nutPricePerTonKopecks !== 'number';
}

export function coalKindsMigration(): { pricePerTonKopecks: number; nutPricePerTonKopecks: number } {
  return { pricePerTonKopecks: DEFAULT_PRICE_PER_TON_KOPECKS, nutPricePerTonKopecks: DEFAULT_NUT_PRICE_PER_TON_KOPECKS };
}
