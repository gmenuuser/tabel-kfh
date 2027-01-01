# Виды угля («Обычный» и «Орех») — план реализации

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** Два вида угля — «Обычный» (6000 ₽/т) и «Орех» (7000 ₽/т): свои цены в настройках, выбор вида в продаже, вид в карточках/списке/истории — на сервере, сайте, Android и iPhone.

**Architecture:** `coalSettings` получает второе поле цены `nutPricePerTonKopecks` (а `pricePerTonKopecks` = «Обычный»), `coalSale` — поле `coalKind` (`normal` | `nut`). Протокол синхронизации не меняется (полевые ops). Отчёты не меняются.

**Tech Stack:** Fastify 5 + Postgres (`server/`), React + Vite (`web/`), Kotlin + Compose + Room (`android/`), SwiftUI + SwiftData (`TabelKFH/`).

**Spec:** `docs/superpowers/specs/2027-01-01-coal-kinds-design.md`

## Global Constraints

- `pricePerTonKopecks` — «Обычный», дефолт `600000` (6000 ₽); `nutPricePerTonKopecks` — «Орех», дефолт `700000` (7000 ₽). Деньги — целые копейки.
- `coalKind`: `'normal'` | `'nut'`; старые продажи без поля показываются как «Обычный» (`'nut'` → «Орех», всё остальное → «Обычный»).
- Старые продажи не переписываются; отчёты (PDF/XLSX, веб-отчёт) не меняются; `«Итоги дня»` на телефонах — экран отчёта, его таблица не меняется.
- Цены правит только владелец/управляющий на сайте; телефоны `coalSettings` не пишут (как сейчас).
- Формат локальной копии (схема 5) — те же поля необязательными; номер схемы не поднимается.
- Тексты по-русски: «Обычный», «Орех», «Какой уголь», «Выберите вид угля», «Сохранить цены», «Цена угля — больше нуля и не больше 10 000 000 ₽ за тонну», «Вид угля — «Обычный» или «Орех»».
- Один коммит на задачу в ветке `open-apps`; выкладка — только после слова «выкладывай» (её не будет в этой задаче).

## Review Focus

1. Старая продажа (снимок 6500, без `coalKind`): показывается «Обычный», её цена и суммы не меняются.
2. Продажа без `coalKind` (старая сборка/старый сервер) принимается сервером; `coalKind: ''` или мусор — отклоняется с «Вид угля — «Обычный» или «Орех»».
3. Смена цены «Ореха» не меняет сохранённые продажи; новая продажа «Ореха» считает по новой цене: 2 т × 7000 = 14000.
4. Миграция настроек на сайте: `{pricePerTonKopecks: 650000}` без `nutPricePerTonKopecks` → один раз 600000/700000, повторно не пишется; у роли без прав не пишется.
5. iPhone: store схемы V6 открывается на V7, значения пережили (в т.ч. старые `CoalSettings`/`CoalSale`), новые поля — дефолты 700000 / `normal`.
6. Локальная копия телефона: старый файл (schema 5 без новых полей) читается; новый файл новые поля содержит.
7. В форме продажи без выбранного вида — «Выберите вид угля», сумма не сохраняется.

---

### Task 1: Сервер — проверки `coalKind` и `nutPricePerTonKopecks`

**Files:**
- Modify: `server/src/entities.ts` (`validate`: case `coalSale`, новый case `coalSettings`)
- Test: `server/test/coal-kinds.test.ts` (новый)

**Interfaces:**
- Produces: сообщения `'Вид угля — «Обычный» или «Орех»'`, `'Цена угля «Орех» — целое число копеек'`.

- [x] **Step 1: Написать падающий тест** `server/test/coal-kinds.test.ts`

```ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { harness, owner, pushOps, upsert, randomUUID } from './helpers.ts';

const K = 'Вид угля — «Обычный» или «Орех»';
const N = 'Цена угля «Орех» — целое число копеек';

test('coalSale: coalKind normal/nut принимается, пустой и мусор — нет, без поля — можно', async () => {
  const h = await harness();
  const d = await owner(h.app, h.db);
  try {
    const sale = (extra: object) => ({ kilograms: 2000, coalAmount: 1200000, deliveryPrice: 100000,
      totalAmount: 1300000, driverPaymentAmount: 0, vehicleType: 'own', ...extra });
    const ok = await pushOps(h.app, d, [upsert('coalSale', randomUUID(), sale({ coalKind: 'nut' })),
                                        upsert('coalSale', randomUUID(), sale({})),
                                        upsert('coalSale', randomUUID(), sale({ coalKind: 'normal' }))]);
    assert.deepEqual(ok.map((r) => r.status), ['applied', 'applied', 'applied']);
    const bad = await pushOps(h.app, d, [upsert('coalSale', randomUUID(), sale({ coalKind: '' })),
                                         upsert('coalSale', randomUUID(), sale({ coalKind: 'foo' }))]);
    assert.deepEqual(bad.map((r) => r.status), ['rejected', 'rejected']);
    assert.deepEqual(bad[0].errors, [K]);
  } finally { await h.close(); }
});

test('coalSettings: nutPricePerTonKopecks — целое ≥ 0; без поля принимается', async () => {
  const h = await harness();
  const d = await owner(h.app, h.db);
  try {
    const id = randomUUID();
    const ok = await pushOps(h.app, d, [upsert('coalSettings', id, { pricePerTonKopecks: 600000, nutPricePerTonKopecks: 700000 })]);
    assert.equal(ok[0].status, 'applied');
    const bad = await pushOps(h.app, d, [upsert('coalSettings', id, { nutPricePerTonKopecks: -1 }, 1)]);
    assert.equal(bad[0].status, 'rejected');
    assert.deepEqual(bad[0].errors, [N]);
  } finally { await h.close(); }
});
```

- [x] **Step 2: Проверить, что тест падает** (`cd server && npm test`; тестовый Postgres — `docker start kfh-test-db` или `npm run test:db`).
- [x] **Step 3: Реализовать в `server/src/entities.ts`**
  - в `case 'coalSale'` перед `break`: `if (d.coalKind !== undefined) need(d.coalKind === 'normal' || d.coalKind === 'nut', 'Вид угля — «Обычный» или «Орех»');`
  - новый `case 'coalSettings': if (d.nutPricePerTonKopecks !== undefined) need(nonNegativeInt(d.nutPricePerTonKopecks), 'Цена угля «Орех» — целое число копеек'); break;`
- [x] **Step 4: `cd server && npm test` — всё зелёное; `npm run typecheck`.**
- [x] **Step 5: Commit** `fix(coal): сервер проверяет coalKind и цену «Ореха»`

---

### Task 2: Сайт — помощники для видов и цен (`web/src/lib/coal.ts`) + тесты

**Files:**
- Create: `web/src/lib/coal.ts`
- Test: `web/test/coal.test.ts`

**Interfaces:**
- `type CoalKind = 'normal' | 'nut'`
- `COAL_KINDS: { id: CoalKind; title: string }[]` — `[normal «Обычный», nut «Орех»]`
- `DEFAULT_PRICE_PER_TON_KOPECKS = 600000`, `DEFAULT_NUT_PRICE_PER_TON_KOPECKS = 700000`
- `coalKindTitle(value: unknown): string` — `'nut'` → «Орех», иначе «Обычный»
- `coalPrices(settings: Record<string, unknown> | undefined): { normal: number; nut: number }`
- `needsCoalKindsMigration(settings: Record<string, unknown> | undefined): boolean` — `!!settings && typeof settings.nutPricePerTonKopecks !== 'number'`
- `coalKindsMigration(): { pricePerTonKopecks: number; nutPricePerTonKopecks: number }` — 600000/700000

- [x] **Step 1: Написать `web/test/coal.test.ts`**
  - `coalKindTitle(undefined|'normal'|'') === 'Обычный'`, `coalKindTitle('nut') === 'Орех'`
  - `coalPrices(undefined)` → `{ normal: 600000, nut: 700000 }`; `coalPrices({ pricePerTonKopecks: 650000 })` → `{ normal: 650000, nut: 700000 }`; `coalPrices({ pricePerTonKopecks: 600000, nutPricePerTonKopecks: 750000 })` → nut 750000
  - `needsCoalKindsMigration(undefined) === false`; `({pricePerTonKopecks: 650000}) === true`; `({nutPricePerTonKopecks: 700000}) === false`
  - `coalAmount(2000, coalPrices(undefined).nut) === 1_400_000` (импорт `coalAmount` из `../src/lib/domain.ts`)
  - `COAL_KINDS` — порядок Обычный, Орех
- [x] **Step 2: `cd web && npm test` — красный (модуля нет).**
- [x] **Step 3: Написать `web/src/lib/coal.ts`** (без импортов из React).
- [x] **Step 4: `cd web && npm test` — зелёный; `npm run build`.**
- [x] **Step 5: Commit** `feat(coal): виды угля — помощники цен и миграции на сайте`

---

### Task 3: Сайт — продажа и цены с двумя видами

**Files:**
- Modify: `web/src/pages/coal.tsx`

**Interfaces:**
- Consumes: `web/src/lib/coal.ts` (Task 2), `coalAmount`, `parseRubles`, `parseTons`, `rubles`, `rublesField`, `tons` из `../lib/domain.ts`.

- [x] **Step 1: `useCoalDefaults()`**: возвращает `{ prices, locations }`; эффект:
  - при `canWrite(session.role,'coalSettings')`: если записей нет — `engine.save('coalSettings', SETTINGS_ID, { pricePerTonKopecks: 600000, nutPricePerTonKopecks: 700000 })`; если запись есть и `needsCoalKindsMigration(settings[0].data)` — `engine.save('coalSettings', SETTINGS_ID, coalKindsMigration())`;
  - `prices = coalPrices(settings[0]?.data)`; зависимости эффекта: `settings.length`, `legacy` (булев `needsCoalKindsMigration(settings[0]?.data)`), `locations.length`, `status.lastSyncAt`, `status.online`, `engine`, `session.role`.
- [x] **Step 2: `CoalPage`**:
  - `const [kind, setKind] = useState<CoalKind | null>(null);`
  - `const price = kind ? prices[kind] : 0;` (уголь считается 0, пока вид не выбран);
  - в `save()`: `if (!kind) errors.push('Выберите вид угля');` (после проверки тонн, до «Выберите, куда везти»); в данные продажи добавить `coalKind: kind`;
  - в шапке: `<span>Цена угля</span><strong>Обычный {rubles(prices.normal)} · Орех {rubles(prices.nut)} за тонну</strong>`;
  - в форме после тонн: `<div className="caption">2. Какой уголь</div>` + `choices` из `COAL_KINDS`: кнопка `<strong>{title}</strong><span>{rubles(prices[id])}</span>`, класс `on` когда выбран; нумерация дальше: «3. Куда везти», «4. Чья машина»;
  - в расчёте строка «Уголь: N т × {rubles(price)}»;
  - в карточке продажи: `{tons(...)} т · {coalKindTitle(s.data.coalKind)} · {locationNameSnapshot}`.
- [x] **Step 3: `PricesPage`**:
  - два поля (`Обычный, ₽ за тонну`, `Орех, ₽ за тонну`), кнопка «Сохранить цены»: оба `parseRubles` > 0, иначе ошибка `Укажите цены: числа больше нуля`; сохраняет `{ pricePerTonKopecks: a, nutPricePerTonKopecks: b }` одним `engine.save('coalSettings', SETTINGS_ID, …)`;
  - примечание: «Новая цена действует для новых продаж; сохранённые продажи остаются по своим ценам.»
- [x] **Step 4: `cd web && npm test && npm run build` — зелёные.**
- [x] **Step 5: Commit** `feat(coal): выбор вида в продаже и две цены в «Ценах» на сайте`

---

### Task 4: Android core — модели, правила, локальная копия

**Files:**
- Modify: `android/core/src/main/kotlin/ru/kfh/core/model/CoalRecords.kt`, `android/core/src/main/kotlin/ru/kfh/core/coal/CoalRules.kt`, `android/core/src/main/kotlin/ru/kfh/core/export/BackupCodec.kt`
- Tests: `android/core/src/test/kotlin/ru/kfh/core/coal/CoalRulesTest.kt`, `CoalWorld.kt`, `android/core/src/test/kotlin/ru/kfh/core/model/RecordCodecTest.kt`, `android/core/src/test/kotlin/ru/kfh/core/export/BackupCodecTest.kt`

**Interfaces (produces):**
- `object CoalKind { const val NORMAL = "normal"; const val NUT = "nut"; val all: List<String>; fun isValid(kind: String): Boolean; fun of(kind: String): String; fun title(kind: String): String }` — `of` всё, кроме `"nut"`, сводит к `"normal"`; `title` → «Орех» / «Обычный».
- `data class CoalPrices(val normal: Long = DEFAULT_PRICE_PER_TON_KOPECKS, val nut: Long = DEFAULT_NUT_PRICE_PER_TON_KOPECKS) { fun forKind(kind: String): Long }`
- `DEFAULT_PRICE_PER_TON_KOPECKS = 600_000L`, `DEFAULT_NUT_PRICE_PER_TON_KOPECKS = 700_000L`
- `CoalSettings`: `pricePerTonKopecks: Long = 600_000L`, `nutPricePerTonKopecks: Long = 700_000L`; `val CoalSettings.prices: CoalPrices`
- `CoalSale`: новое `coalKind: String = CoalKind.NORMAL` (в конце конструктора); `val kindTitle: String`
- `CoalSaleDraft`: `coalKind: String = ""` (по умолчанию не выбран), `pricePerTon: Long = 0`; `fun chooseKind(kind: String, pricePerTon: Long): CoalSaleDraft`; в `validationErrors` — `"Выберите вид угля"` (после проверки тонн, до населённого пункта); `from(s)` → `coalKind = CoalKind.of(s.coalKind)`, `pricePerTon = s.coalPricePerTonSnapshot`.
- `CoalRules.newDraft(id: String, now: Instant): CoalSaleDraft` (без цены); `CoalRules.saveSale/updateSale` пишут `coalKind` через `apply`; `CoalRules.serverErrors(sale)` — непустой и невалидный `coalKind` → «Вид угля — «Обычный» или «Орех»»; `CoalRules.setPrice(settings, kind, kopecks, now)` вместо `setPricePerTon` (ошибки: «Вид угля — «Обычный» или «Орех»» / «Цена угля — больше нуля и не больше 10 000 000 ₽ за тонну»; то же значение → тот же объект; меняет нужное поле цены и `updatedAt`).
- `BackupCodec`: в `settings` — `"nutPricePerTonKopecks"`, в `sales` — `"coalKind"` (схема 5 не меняется).

- [x] **Step 1: Тесты (сначала падающие)**: `CoalKind.title/of/isValid`; 2 т «Орех» по 700000 → `listCoalAmount == 1_400_000`, итог с доставкой 1_500_000; `newDraft` без вида → ошибка «Выберите вид угля»; `chooseKind` + сохранение → `sale.coalKind == "nut"`, `coalPricePerTonSnapshot == 700_000`; правка старой продажи без вида (`from`) → «Обычный», цена снимка сохраняется; `setPrice(settings, NUT, 750_000)` меняет только `nutPricePerTonKopecks`, `setPrice(NORMAL, …)` — только `pricePerTonKopecks`, одинаковое значение → тот же объект, 0 → ошибка; `serverErrors` с `coalKind="foo"` → ошибка, с `""` и `"normal"` — пусто; `RecordCodecTest` — ключи `nutPricePerTonKopecks` и `coalKind` в encode; `BackupCodecTest` — round-trip новых полей.
- [x] **Step 2: Реализовать модели и правила (см. Interfaces).**
- [x] **Step 3: `JAVA_HOME=C:/Users/KRAKEN/tools/latest17 ANDROID_HOME=C:/Users/KRAKEN/tools/android-sdk android/gradlew -p android :core:test` — зелёные.**
- [x] **Step 4: Commit** `feat(coal): виды угля в ядре Android (модели, правила, копия)`

---

### Task 5: Android app — экран продажи, цены, карточки; тесты

**Files:**
- Modify: `android/app/src/main/kotlin/ru/kfh/tabel/ui/coal/CoalViewModel.kt`, `CoalSaleScreen.kt`, `CoalSettingsScreen.kt`, `CoalCommon.kt`
- Tests: `android/app/src/test/kotlin/ru/kfh/tabel/coal/CoalViewModelTest.kt`, `android/app/src/androidTest/kotlin/ru/kfh/tabel/CoalFlowTest.kt` (+ затронутые `SettingsFlowTest`, `WalkthroughTest`, если ссылаются на цену)

**Interfaces:**
- `CoalViewModel`: `val prices: Flow<CoalPrices>` (вместо `pricePerTon: Flow<Long>`); `DayState.prices: CoalPrices` (вместо `pricePerTon`); `newDraft()` — `CoalRules.newDraft(RecordWriter.newId(), now())`; `setPrice(kind: String, kopecks: Long): String?` (вместо `setPricePerTon`).
- `CoalSaleScreen`: `testTag("pricePerTon")` текст: `"Обычный ${rubles(p.normal)} · Орех ${rubles(p.nut)} за тонну"`; секция `CoalCaption("2. Какой уголь")` с двумя `ChoiceTile` (tags `kind-normal` / `kind-nut`, подпись — цена из `s.prices.forKind(kind)`), по нажатию `d.chooseKind(kind, s.prices.forKind(kind))`; далее нумерация «3. Куда везти», «4. Чья машина»; при смене цен черновик подхватывает цену выбранного вида (`d.coalKind` не пуст).
- `CoalCommon.kt CoalSaleCard`: строка названия — `"${tonsText} · ${CoalKind.title(CoalKind.of(sale.coalKind))} · ${sale.locationNameSnapshot}"`.
- `CoalSettingsScreen`: две строки «Обычный, ₽ за 1 тонну» (`testTag("priceField")` → `priceField-normal`) и «Орех, ₽ за 1 тонну» (`priceField-nut`), кнопка «Сохранить цены» (`savePrice`) сохраняет оба через `vm.setPrice(...)`; `priceSaved` — «Цены сохранены»; для роли без прав — как сейчас `ReadOnlyNote`, поля показывают обе цены.
- Тесты: `CoalViewModelTest` обновить под `prices`/`newDraft()`/`setPrice(kind,…)`; продажа в тесте — выбирает `CoalKind.NUT` или NORMAL; `CoalFlowTest`: цена в шапке = `"Обычный 6 000 ₽ · Орех 7 000 ₽ за тонну"`, нажать `kind-nut` → итог 15 000 ₽ (2 т × 7000 + 1000), в списке «2 т · Орех · Новоцурухайтуй».

- [x] **Step 1: Тесты (падающие) по Interfaces.**
- [x] **Step 2: Реализовать UI и вью-модель.**
- [x] **Step 3: `JAVA_HOME=… android/gradlew -p android :app:testDebugUnitTest :app:compileDebugAndroidTestKotlin` — зелёные.**
- [x] **Step 4: Commit** `feat(coal): выбор вида угля на Android — форма, цены, карточки`

---

### Task 6: iPhone — модели, синхронизация, экраны, копия, схема V7

**Files:**
- Modify: `TabelKFH/Models/CoalModels.swift`, `TabelKFH/Models/Schema.swift`, `TabelKFH/Sync/SyncCodec.swift`, `TabelKFH/Services/CoalSettingsService.swift`, `TabelKFH/Services/CoalSaleService.swift`, `TabelKFH/Features/Coal/CoalSaleScreen.swift`, `CoalSaleFormView.swift`, `CoalComponents.swift`, `CoalHistoryView.swift`, `TabelKFH/Domain/CoalBackup.swift`, `TabelKFH/Services/BackupService.swift`
- Tests: `TabelKFHTests/CoalServiceTests.swift`, `CoalPersistenceTests.swift`, `CoalBackupTests.swift`, `BackupServiceTests.swift`, `SyncCodecTests.swift` (затронутые)

**Interfaces:**
- `CoalKind` (enum со строками `normal`/`nut`, `title`, `static func of(_:)`; всё, кроме `nut`, → `normal`/«Обычный»).
- `CoalDefaults.pricePerTonKopecks = 600_000`, `CoalDefaults.nutPricePerTonKopecks = 700_000`.
- `CoalSettings`: `var nutPricePerTonKopecks: Int = CoalDefaults.nutPricePerTonKopecks`; init получает параметр с дефолтом.
- `CoalSale`: `var coalKindRaw: String = "normal"` (хранится) + computed `coalKind`/`kindTitle`; init — параметр `coalKind: String = "normal"` в конце.
- `CoalSaleDraft`: `var coalKind = ""` (не выбран), `pricePerTon` без изменений; `mutating func choose(kind: String, pricePerTon: Int)`; ошибка «Выберите вид угля» в `validationErrors`; `init(_ s: CoalSale)` → `coalKind = CoalKind.of(s.coalKindRaw)`, цена — снимок; `CoalSaleService.newDraft()` — без цены.
- `CoalSettingsService`: `pricePerTon` (Обычный), `nutPricePerTon`, `setPrice(kind: String, kopecks: Int) throws`.
- `SyncCodec.CoalSettings`: поле `nutPricePerTonKopecks`; `CoalSale`: поле `coalKind` (пишется `coalKindRaw`).
- `Schema.swift`: `extension SchemaV2 { @Model final class CoalSettings {…old shape…}; @Model final class CoalSale {…old shape…} }`; `SchemaV2.models` ссылается на вложенные; `SchemaV7` — полный список с НОВЫМИ `CoalSettings.self`/`CoalSale.self`; `TabelMigrationPlan.schemas` + `.lightweight(V6→V7)`; `makeModelContainer` → `SchemaV7`.
- `CoalBackup`: `Settings.nutPricePerTonKopecks: Int?`, `Sale.coalKind: String?` (опциональные — старые файлы читаются); `BackupService` пишет/читает их (nil → дефолты).
- Экраны: `CoalSaleScreen` — шапка «Обычный … · Орех … за тонну», секция «2. Какой уголь» (tile `kind-normal`/`kind-nut`), далее 3/4; расчёт по цене вида; карточка `CoalSaleCard` — «… · Орех · пункт»; `CoalSaleFormView` — та же секция в форме редактирования; `CoalPricesView` — два поля и «Сохранить цены».

- [x] **Step 1: Тесты в `TabelKFHTests`**: «Орех» 2 т = 1 400 000; без вида — ошибка; `CoalSettingsService.setPrice(kind:)`; `CoalPersistenceTests`: store V6 (`SchemaV6`-контейнер с `SchemaV2.CoalSettings`/`SchemaV2.CoalSale`) открывается `makeModelContainer(url:)`, значения живы, `nutPricePerTonKopecks == 700_000`, `coalKindRaw == "normal"`; `CoalBackupTests`: старый JSON без новых полей декодируется, новый — round-trip.
- [x] **Step 2: Реализовать (см. Interfaces).**
- [x] **Step 3: `git push origin open-apps`; `gh workflow run ios.yml --ref open-apps` (gh в `/c/Users/KRAKEN/tools/bin`), дождаться зелёного `iOS` run (`gh run list --workflow ios.yml --branch open-apps --limit 1`).**
- [x] **Step 4: Commit** `feat(coal): виды угля на iPhone — форма, цены, карточки, схема V7`

---

### Task 7: CI, ревью ветки, статус

**Files:**
- Modify: `docs/superpowers/specs/2027-01-01-coal-kinds-design.md` (строка «Статус»), `docs/superpowers/plans/2027-01-01-coal-kinds.md` (чекбоксы)

- [x] **Step 1: `git push origin open-apps`** → `android.yml` зелёный (test + emulator) и `iOS` зелёный (или `gh workflow run ios.yml --ref open-apps`).
- [x] **Step 2: Локально**: `cd server && npm test`; `cd web && npm test && npm run build`; `android/gradlew -p android :core:test :app:testDebugUnitTest :app:compileDebugKotlin :app:compileDebugAndroidTestKotlin`.
- [x] **Step 3: Свежий ревьюер (delegate_task)**: спека, план, Review Focus; правки — отдельным коммитом.**
- [x] **Step 4: Отчёт владельцу: что сделано, что проверено, что не проверено (iPhone — только CI), выкладка ждёт «выкладывай».**
