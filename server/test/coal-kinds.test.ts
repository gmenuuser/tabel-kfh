import { test } from 'node:test';
import assert from 'node:assert/strict';
import { harness, owner, pushOps, upsert, randomUUID } from './helpers.ts';

const K = 'Вид угля — «Обычный» или «Орех»';
const N = 'Цена угля «Орех» — целое число копеек';

const sale = (extra: object) => ({
  kilograms: 2000, coalAmount: 1200000, deliveryPrice: 100000, totalAmount: 1300000,
  driverPaymentAmount: 0, vehicleType: 'own', ...extra,
});

test('coalSale: coalKind normal/nut принимается, пустой и мусор — нет, без поля — можно', async () => {
  const h = await harness();
  const d = await owner(h.app, h.db);
  try {
    const ok = await pushOps(h.app, d, [
      upsert('coalSale', randomUUID(), sale({ coalKind: 'nut' })),
      upsert('coalSale', randomUUID(), sale({})),
      upsert('coalSale', randomUUID(), sale({ coalKind: 'normal' })),
    ]);
    assert.deepEqual(ok.map((r) => r.status), ['applied', 'applied', 'applied']);
    const bad = await pushOps(h.app, d, [
      upsert('coalSale', randomUUID(), sale({ coalKind: '' })),
      upsert('coalSale', randomUUID(), sale({ coalKind: 'foo' })),
    ]);
    assert.deepEqual(bad.map((r) => r.status), ['rejected', 'rejected']);
    assert.deepEqual(bad[0].errors, [K]);
    assert.deepEqual(bad[1].errors, [K]);
  } finally {
    await h.close();
  }
});

test('coalSettings: nutPricePerTonKopecks — целое ≥ 0; без поля принимается', async () => {
  const h = await harness();
  const d = await owner(h.app, h.db);
  try {
    const id = randomUUID();
    const ok = await pushOps(h.app, d, [upsert('coalSettings', id, {
      pricePerTonKopecks: 600000, nutPricePerTonKopecks: 700000,
    })]);
    assert.equal(ok[0].status, 'applied');
    const bad = await pushOps(h.app, d, [upsert('coalSettings', id, { nutPricePerTonKopecks: -1 }, 1)]);
    assert.equal(bad[0].status, 'rejected');
    assert.deepEqual(bad[0].errors, [N]);
    const noField = await pushOps(h.app, d, [upsert('coalSettings', randomUUID(), { pricePerTonKopecks: 650000 })]);
    assert.equal(noField[0].status, 'applied');
  } finally {
    await h.close();
  }
});
