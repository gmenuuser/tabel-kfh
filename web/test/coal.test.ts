import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  COAL_KINDS, DEFAULT_NUT_PRICE_PER_TON_KOPECKS, DEFAULT_PRICE_PER_TON_KOPECKS, coalKindTitle, coalKindsMigration,
  coalPrices, needsCoalKindsMigration,
} from '../src/lib/coal.ts';
import { coalAmount } from '../src/lib/domain.ts';

test('название вида: старые продажи без вида — «Обычный»', () => {
  assert.equal(coalKindTitle(undefined), 'Обычный');
  assert.equal(coalKindTitle(''), 'Обычный');
  assert.equal(coalKindTitle('normal'), 'Обычный');
  assert.equal(coalKindTitle('nut'), 'Орех');
  assert.deepEqual(COAL_KINDS.map((k) => [k.id, k.title]), [['normal', 'Обычный'], ['nut', 'Орех']]);
});

test('цены: по умолчанию 6000 и 7000; старая запись с одной ценой даёт «Ореху» дефолт', () => {
  assert.deepEqual(coalPrices(undefined), { normal: DEFAULT_PRICE_PER_TON_KOPECKS, nut: DEFAULT_NUT_PRICE_PER_TON_KOPECKS });
  assert.deepEqual(coalPrices({ pricePerTonKopecks: 650000 }), { normal: 650000, nut: 700000 });
  assert.deepEqual(coalPrices({ pricePerTonKopecks: 600000, nutPricePerTonKopecks: 750000 }), { normal: 600000, nut: 750000 });
});

test('миграция настроек: без поля цены «Ореха» — один раз, у роли без прав не пишется', () => {
  assert.equal(needsCoalKindsMigration(undefined), false);
  assert.equal(needsCoalKindsMigration({ pricePerTonKopecks: 650000 }), true);
  assert.equal(needsCoalKindsMigration({ pricePerTonKopecks: 600000, nutPricePerTonKopecks: 700000 }), false);
  assert.deepEqual(coalKindsMigration(), { pricePerTonKopecks: 600000, nutPricePerTonKopecks: 700000 });
  assert.equal(coalKindsMigration().pricePerTonKopecks, DEFAULT_PRICE_PER_TON_KOPECKS);
  assert.equal(coalKindsMigration().nutPricePerTonKopecks, DEFAULT_NUT_PRICE_PER_TON_KOPECKS);
});

test('уголь по цене вида: 2 т «Ореха» = 14 000 ₽, 2 т «Обычного» = 12 000 ₽', () => {
  const p = coalPrices(undefined);
  assert.equal(coalAmount(2000, p.nut), 1_400_000);
  assert.equal(coalAmount(2000, p.normal), 1_200_000);
});
