import { test, expect, type Locator, type Page } from "@playwright/test";
import { stateFixture } from "../fixtures";
import { localDate, mealTotals, shiftDate, uid } from "../../src/lib/domain";
import { fmtShortDate } from "../../src/lib/format";
import { DOSE_OVERLAY_NOTE } from "../../src/lib/treatment";
import { diarySchema, type AppState, type FoodItem } from "../../src/types";
import { goTab } from "./home-nav";

/** Oito pesagens semanais de 76,4 a 72,4 kg, terminando hoje, com meta de 66 kg. */
function withJourney(change: Partial<NonNullable<AppState["profile"]>> = {}) {
  const state = stateFixture();
  const today = localDate();
  state.profile = { ...state.profile!, targetWeight: 66, ...change };
  state.measurements = Array.from({ length: 8 }, (_, i) => ({
    ...stateFixture().measurements[0]!,
    id: uid(),
    date: shiftDate(today, -7 * (7 - i)),
    weight: Number((76.4 - (4 / 7) * i).toFixed(1)),
  }));
  return state;
}

async function seed(page: Page, state: AppState) {
  await page.goto("/");
  await page.evaluate(async (value) => {
    await new Promise<void>((resolve, reject) => {
      const req = indexedDB.open("webfit-personal-v1", 2);
      req.onupgradeneeded = () => {
        // v2 (storage.ts): o estado e os anexos (fotos, exames) em depósitos separados.
        if (!req.result.objectStoreNames.contains("state")) req.result.createObjectStore("state");
        if (!req.result.objectStoreNames.contains("files")) req.result.createObjectStore("files");
      };
      req.onsuccess = () => {
        const tx = req.result.transaction("state", "readwrite");
        tx.objectStore("state").put(value, "current");
        tx.oncomplete = () => {
          req.result.close();
          resolve();
        };
        tx.onerror = () => reject(tx.error);
      };
    });
  }, state);
  await page.reload();
  await expect(page.getByRole("heading", { name: "Olá, Pessoa." })).toBeVisible();
}

/** O gráfico da Evolução: um controle que se percorre dia a dia. */
const stage = (page: Page, title = "Peso") => page.getByRole("slider", { name: `${title}: escolha o dia` });
const metricTab = (page: Page, name: string) =>
  page.getByRole("group", { name: "O que mostrar" }).getByRole("button", { name, exact: true });
/** Arrasta a partir do meio do elemento, em passos, como um dedo. */
async function drag(page: Page, target: Locator, by: { x?: number; y?: number }) {
  await target.scrollIntoViewIfNeeded();
  const box = (await target.boundingBox())!;
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + (by.x ?? 0), y + (by.y ?? 0), { steps: 8 });
  await page.mouse.up();
}

test("o número segue o dedo e as setas; a meta se arrasta e só vale depois de confirmada", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await seed(page, withJourney({ goal: "perder" }));
  await openEvolucao(page);
  const chart = stage(page);
  const read = page.locator(".stage-read");
  await expect(read.locator("strong")).toHaveText("72,4");
  await expect(read).toContainText("hoje");
  await expect(read).toContainText("4,0");
  await expect(page.locator(".stage-mark.is-dot")).toHaveCount(8);
  await chart.focus();
  await chart.press("ArrowLeft");
  // Entre duas pesagens o número é o da curva, marcado como estimativa.
  await expect(read.locator("strong")).toContainText("≈");
  await chart.press("Home");
  await expect(read.locator("strong")).toHaveText("76,4");
  await chart.press("End");
  await expect(read.locator("strong")).toHaveText("72,4");
  await drag(page, chart, { x: -140 });
  await expect(read.locator("strong")).not.toHaveText("72,4");

  const goal = page.getByRole("slider", { name: "Meta de peso", exact: true });
  await expect(goal).toHaveAttribute("aria-valuenow", "66");
  await expect(page.locator(".stage-eta")).toBeVisible();
  await drag(page, goal, { y: -26 });
  await expect(goal).toHaveAttribute("aria-valuenow", "68");
  expect((await saved(page)).profile!.targetWeight).toBe(66);
  await page.getByRole("button", { name: "Salvar meta de 68,0 kg", exact: true }).click();
  await expect.poll(async () => (await saved(page)).profile!.targetWeight).toBe(68);
  await page.locator(".toast").getByRole("button", { name: "Desfazer" }).click();
  await expect.poll(async () => (await saved(page)).profile!.targetWeight).toBe(66);
  await expect(goal).toHaveAttribute("aria-valuenow", "66");
});

test("perfil sensível vê só o peso: sem meta, variação, medidas nem proteína", async ({ page }) => {
  await seed(page, withJourney({ eatingDisorder: "sim" }));
  await openEvolucao(page);
  const read = page.locator(".stage-read");
  await expect(read).toContainText("72,4");
  await expect(read).not.toContainText("4,0");
  await expect(page.getByRole("slider", { name: "Meta de peso" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Definir meta de peso" })).toHaveCount(0);
  await expect(page.locator(".stage-goal-line, .stage-cone")).toHaveCount(0);
  await expect(metricTab(page, "Proteína")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Medidas", exact: true })).toHaveCount(0);
  await goTab(page, "Meu espaço");
  await expect(page.locator(".person")).toBeVisible();
  await expect(page.getByRole("main")).not.toContainText(/\bkg\b|IMC/);
  await expect(page.locator('[data-tool="medidas"]')).toHaveCount(0);
});

/* ---------- Onda 3 · Lote 3: pesagens, folha de medidas, consistência, medidas e doses ---------- */

const PHONE = { width: 390, height: 844 };
const today = localDate();
type Raw = Record<string, unknown>;

async function saved(page: Page): Promise<AppState> {
  return page.evaluate(
    () =>
      new Promise((resolve, reject) => {
        const request = indexedDB.open("webfit-personal-v1", 2);
        request.onsuccess = () => {
          const db = request.result;
          const tx = db.transaction("state");
          const read = tx.objectStore("state").get("current");
          read.onsuccess = () => resolve(read.result);
          read.onerror = () => reject(read.error);
          tx.oncomplete = () => db.close();
        };
      }),
  );
}
const hasSideScroll = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
/** Cor computada de um token (ex.: "--wf-navy") para comparar com estilos calculados. */
const tokenColor = (page: Page, token: string) =>
  page.evaluate((name) => {
    const probe = document.createElement("span");
    probe.style.color = `var(${name})`;
    document.body.append(probe);
    const color = getComputedStyle(probe).color;
    probe.remove();
    return color;
  }, token);
async function openEvolucao(page: Page) {
  await goTab(page, "Evolução");
  await expect(page.locator(".stage")).toBeVisible();
}
/** A balança com o número de pesagens, ao lado dos períodos, abre a folha "Pesagens". */
async function openWeighIns(page: Page) {
  await page.getByRole("button", { name: "8 pesagens", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Pesagens" })).toBeVisible();
}
/** Ícones do fim da Evolução: cada um abre uma folha. */
async function openTool(page: Page, name: string, title = name) {
  await page.getByRole("group", { name: "Mais da sua evolução" }).getByRole("button", { name }).click();
  const sheet = page.getByRole("dialog", { name: title, exact: true });
  await expect(sheet).toBeVisible();
  return sheet;
}

/** Com cintura (88 − 0,7 por semana) e quadril (102 − 0,4 por semana) em cada pesagem. */
function withMeasures(change: Partial<NonNullable<AppState["profile"]>> = {}) {
  const state = withJourney(change);
  state.measurements = state.measurements.map((m, i) => ({
    ...m,
    waist: Number((88 - 0.7 * i).toFixed(1)),
    hip: Number((102 - 0.4 * i).toFixed(1)),
  }));
  return state;
}

/** Aplicação semanal de Tirzepatida no frasco 5 mg/ml (2,50 mg = 50 UI; 5,00 mg = 100 UI). */
function injection(daysAgo: number, doseMg: number, site: string, userId: string): Raw {
  const date = shiftDate(today, -daysAgo);
  const units = doseMg * 20;
  return {
    id: `dose-${daysAgo}`,
    userId,
    date,
    time: "08:30",
    createdAt: `${date}T08:30:00.000Z`,
    updatedAt: `${date}T08:30:00.000Z`,
    method: "frasco",
    medication: "Tirzepatida",
    concentrationMgPerMl: 5,
    syringeUnits: 100,
    units,
    volumeMl: units / 100,
    doseMg,
    site,
    side: null,
    notes: "",
  };
}
/** Pesagens da jornada + caneta semanal: 2,50 mg ×4 e depois 5,00 mg ×4 até hoje, locais em rodízio. */
function withDoses(change: Partial<NonNullable<AppState["profile"]>> = {}) {
  const state = withJourney({
    weightLossPen: "sim",
    weightLossPenName: "Tirzepatida",
    weightLossPenDose: "2,5 mg",
    weightLossPenPerMonth: 4,
    ...change,
  });
  const sites = ["abdomen", "coxa", "braco"];
  const injections = Array.from({ length: 8 }, (_, i) =>
    injection(49 - 7 * i, i < 4 ? 2.5 : 5, sites[i % 3]!, state.userId),
  );
  return { ...state, injections } as unknown as AppState;
}

const rice: FoodItem = {
  id: "test-rice",
  name: "Arroz do teste",
  category: "Cereais",
  caloriesPer100g: 128,
  proteinPer100g: 2.5,
  carbsPer100g: 28.1,
  fatPer100g: 0.2,
  source: "Tabela de teste",
};
function diaryEntry(type: "refeicao" | "agua", date: string, userId: string) {
  const base = {
    id: `${type}-${date}`,
    userId,
    date,
    time: "12:00",
    createdAt: `${date}T12:00:00Z`,
    updatedAt: `${date}T12:00:00Z`,
  };
  if (type === "agua")
    return diarySchema.parse({ ...base, type, title: "Água", description: "Copo", amountMl: 300 });
  const items = [{ food: rice, grams: 100 }];
  return diarySchema.parse({ ...base, type, title: "Almoço", categoryTag: "Almoço", description: "Arroz", items, ...mealTotals(items) });
}
/** Refeição e água em 6 dos 7 dias (menos anteontem). */
function withRoutine() {
  const state = stateFixture();
  const days = Array.from({ length: 7 }, (_, i) => shiftDate(today, -i)).filter((d) => d !== shiftDate(today, -2));
  state.diary = days.flatMap((d) => [diaryEntry("refeicao", d, state.userId), diaryEntry("agua", d, state.userId)]);
  return state;
}

test("pesagens em linhas: variação neutra, excluir com 44 px e sem rolagem lateral", async ({ page }) => {
  await page.setViewportSize(PHONE);
  await seed(page, withJourney());
  await openEvolucao(page);
  await openWeighIns(page);
  const list = page.getByRole("list", { name: "Pesagens no período" });
  const rows = list.getByRole("listitem");
  await expect(rows).toHaveCount(8);
  await expect(rows.first()).toContainText("72,4 kg");
  const delta = rows.first().locator(".weigh-delta");
  await expect(delta).toContainText("−0,6 kg");
  await expect(delta).toContainText("desde a pesagem anterior");
  // Só o texto, na tinta secundária: nem verde nem vermelho para quem perdeu ou ganhou.
  const ink = await tokenColor(page, "--wf-text-muted");
  expect(await delta.evaluate((el) => getComputedStyle(el).color)).toBe(ink);

  await page.setViewportSize({ width: 320, height: 844 });
  // Os gráficos atrás da folha se medem de novo logo depois da troca de largura.
  await expect.poll(() => hasSideScroll(page)).toBe(false);
  const remove = page.getByRole("button", { name: /^Excluir medição \d{2}\/\d{2}\/\d{4}$/ });
  await expect(remove).toHaveCount(8);
  // Arredonda o subpixel do layout (43,99998 px), como o teste dos dias da caneta.
  const boxes = await remove.evaluateAll((els) =>
    els.map((el) => {
      const r = el.getBoundingClientRect();
      const px = (value: number) => Math.round(value * 100) / 100;
      return { width: px(r.width), height: px(r.height), left: px(r.left), right: px(r.right) };
    }),
  );
  for (const box of boxes) {
    expect(box.width).toBeGreaterThanOrEqual(44);
    expect(box.height).toBeGreaterThanOrEqual(44);
    expect(box.left).toBeGreaterThanOrEqual(0);
    expect(box.right).toBeLessThanOrEqual(320);
  }
  await remove.nth(1).click();
  await expect(page.locator(".toast")).toContainText("Medição excluída.");
  await expect(page.locator(".toast").getByRole("button", { name: "Desfazer" })).toBeVisible();

  await seed(page, withJourney({ eatingDisorder: "sim" }));
  await openEvolucao(page);
  await openWeighIns(page);
  await expect(page.getByRole("list", { name: "Pesagens no período" }).getByRole("listitem")).toHaveCount(8);
  await expect(page.locator(".weigh-delta")).toHaveCount(0);
});

test("menor de 18 é perfil calmo na Evolução: só o peso, sem meta, variação, medidas nem proteína", async ({
  page,
}) => {
  const state = withJourney({ birthDate: `${Number(localDate().slice(0, 4)) - 16}-01-01` });
  state.measurements = state.measurements.map((m) => ({ ...m, waist: 85, hip: 100 }));
  await seed(page, state);
  await openEvolucao(page);
  const read = page.locator(".stage-read");
  await expect(read).toContainText("72,4");
  await expect(read).not.toContainText("4,0");
  await expect(page.locator("main")).not.toContainText(/Cintura|Quadril/);
  await expect(page.getByRole("slider", { name: "Meta de peso" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Medidas", exact: true })).toHaveCount(0);
  await expect(metricTab(page, "Proteína")).toHaveCount(0);
  await openWeighIns(page);
  await expect(page.getByRole("list", { name: "Pesagens no período" }).getByRole("listitem")).toHaveCount(8);
  await expect(page.locator(".weigh-delta")).toHaveCount(0);
  await expect(page.locator(".weigh-chip")).toHaveCount(0);
});

test("folha de medidas: régua do peso, cintura opcional, método em escolhas e ontem", async ({ page }) => {
  await seed(page, withJourney());
  await openEvolucao(page);
  const tape = await openTool(page, "Medidas");
  await tape.getByRole("button", { name: "Outra data, gordura e método", exact: true }).click();
  const sheet = page.getByRole("dialog", { name: "Registrar medidas" });
  const weight = sheet.getByRole("slider", { name: "Peso (kg)", exact: true });
  await expect(weight).toHaveAttribute("aria-valuetext", "72,0 kg");
  for (let i = 0; i < 5; i += 1) await sheet.getByRole("button", { name: "Aumentar 0,1 kg", exact: true }).click();
  await expect(weight).toHaveAttribute("aria-valuetext", "72,5 kg");
  // Cintura começa vazia (sem repetir valor antigo) e abre em "Informar".
  await sheet.getByRole("button", { name: "Informar Cintura (cm)", exact: true }).click();
  const waist = sheet.getByRole("slider", { name: "Cintura (cm)", exact: true });
  await expect(waist).toBeFocused();
  await sheet.getByRole("button", { name: "Aumentar 0,5 cm", exact: true }).click();
  await expect(waist).toHaveAttribute("aria-valuetext", "80,5 cm");
  const method = sheet.getByRole("button", { name: "Balança de academia ou farmácia", exact: true });
  await method.click();
  await expect(method).toHaveAttribute("aria-pressed", "true");
  await sheet.getByRole("button", { name: "Ontem", exact: true }).click();
  await sheet.getByRole("button", { name: "Salvar medidas", exact: true }).click();
  await expect(sheet).toHaveCount(0);
  const yesterday = shiftDate(today, -1);
  await expect
    .poll(async () => (await saved(page)).measurements.find((m) => m.date === yesterday) ?? null)
    .toMatchObject({ weight: 72.5, waist: 80.5, hip: null, method: "Balança de academia ou farmácia" });
});

test("calendário de 4 semanas: um círculo por dia, contagem e nada de sequência", async ({ page }) => {
  await page.setViewportSize(PHONE);
  await seed(page, withRoutine());
  await openEvolucao(page);
  await metricTab(page, "Água").click();
  await page.getByRole("button", { name: "Calendário", exact: true }).click();
  // Semanas de segunda a domingo: 3 completas + a atual; os dias que não chegaram ficam apagados.
  const elapsed = 21 + ((new Date(`${today}T12:00:00`).getDay() + 6) % 7) + 1;
  await expect(page.locator(".stage-mark.is-cell")).toHaveCount(28);
  await expect(page.locator(".stage-aside")).toHaveText(`6/${elapsed} dias com registro`);
  await expect(page.locator("main")).not.toContainText(/sequ[eê]ncia|seguid/i);
  const chart = stage(page, "Água");
  await chart.focus();
  await chart.press("ArrowLeft");
  await chart.press("ArrowLeft");
  await expect(page.locator(".stage-read strong")).toHaveText("—");
  await chart.press("ArrowLeft");
  await expect(page.locator(".stage-read")).toContainText("0,3");
});

test("os pratos acompanham o dia; tocar mostra o que teve e abre o dia no Diário", async ({ page }) => {
  await page.setViewportSize(PHONE);
  await seed(page, withRoutine());
  await openEvolucao(page);
  const table = page.getByRole("region", { name: "Pratos de hoje" });
  const lunch = table.getByRole("button", { name: /^Almoço/ });
  await lunch.click();
  await expect(lunch).toHaveAttribute("aria-pressed", "true");
  await expect(table.locator(".day-dish-info")).toContainText("Almoço");
  await expect(table.locator(".day-dish-info")).toContainText("128 kcal");
  await metricTab(page, "Calorias").click();
  await page.getByRole("button", { name: "Últimos 7 dias", exact: true }).click();
  const chart = stage(page, "Calorias");
  await chart.focus();
  await chart.press("ArrowLeft");
  const yesterday = page.getByRole("region", { name: "Pratos de ontem" });
  await expect(yesterday).toBeVisible();
  await yesterday.getByRole("button", { name: "Abrir ontem no Diário", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Diário", level: 1 })).toBeVisible();
});

test("medidas na silhueta: a fita se puxa, o peso vai junto e dá para desfazer", async ({ page }) => {
  await page.setViewportSize(PHONE);
  await seed(page, withMeasures());
  await openEvolucao(page);
  const sheet = await openTool(page, "Medidas");
  await expect(sheet.getByRole("group", { name: /^Silhueta: cintura 83,1 cm, quadril 99,2 cm/ })).toBeVisible();
  await expect(sheet.getByRole("img", { name: /^Cintura: de 88,0 a 83,1 cm desde/ })).toBeVisible();
  await expect(sheet.locator(".tape-facts")).toContainText("IMC 26,6");
  await expect(sheet.locator(".tape-facts")).toContainText("Cintura/quadril 0,84");
  const save = sheet.getByRole("button", { name: "Salvar", exact: true });
  await expect(save).toBeDisabled();
  const waist = sheet.getByRole("slider", { name: "Cintura", exact: true });
  await drag(page, waist, { x: -12 });
  await expect(waist).toHaveAttribute("aria-valuenow", "81.1");
  await save.click();
  await expect(sheet).toHaveCount(0);
  await expect
    .poll(async () => (await saved(page)).measurements.find((m) => m.date === today) ?? null)
    .toMatchObject({ weight: 72.4, waist: 81.1, hip: 99.2 });
  await page.locator(".toast").getByRole("button", { name: "Desfazer" }).click();
  await expect.poll(async () => (await saved(page)).measurements.find((m) => m.date === today)?.waist).toBe(83.1);
});

test("anel do peso: gira, aceita número digitado e registra no dia escolhido", async ({ page }) => {
  await page.setViewportSize(PHONE);
  await seed(page, withJourney());
  await openEvolucao(page);
  const chart = stage(page);
  await chart.focus();
  await chart.press("ArrowLeft");
  await page.getByRole("button", { name: "Registrar pesagem em ontem", exact: true }).click();
  const sheet = page.getByRole("dialog", { name: "Peso" });
  const ring = sheet.getByRole("slider", { name: "Girar para mudar o peso", exact: true });
  const field = sheet.getByRole("textbox", { name: "Peso em kg", exact: true });
  await expect(field).toHaveValue("72,4");
  await ring.focus();
  await ring.press("ArrowDown");
  await expect(field).toHaveValue("72,3");
  await drag(page, ring, { x: -60 });
  await expect(field).not.toHaveValue("72,3");
  await field.fill("72,1");
  await sheet.getByRole("button", { name: "Salvar peso", exact: true }).click();
  await expect.poll(async () => (await saved(page)).measurements.find((m) => m.date === shiftDate(today, -1))?.weight).toBe(72.1);
});

test("aplicações sob a curva, por dose e locais; perfis sensíveis sem as marcas", async ({ page }) => {
  await page.setViewportSize(PHONE);
  await seed(page, withDoses());
  await openEvolucao(page);
  await expect(page.locator(".stage-dose")).toHaveCount(8);
  // No dia da aplicação, a dose aparece ao lado do peso.
  await expect(page.locator(".stage-read")).toContainText("5,00 mg");
  const how = await openHow(page);
  await expect(how.getByRole("heading", { name: "Doses no gráfico", exact: true })).toBeVisible();
  await expect(how).toContainText(DOSE_OVERLAY_NOTE);
  await page.keyboard.press("Escape");
  const sheet = await openTool(page, "Caneta: medicação e locais", "Medicação e locais");
  const treatment = sheet.getByTestId("evol-treatment-card");
  const doses = treatment.getByTestId("dose-carousel").getByRole("listitem");
  await expect(doses).toHaveCount(2);
  await expect(doses.first()).toContainText("5,00 mg");
  await expect(doses.first()).toContainText("Mais recente");
  await expect(treatment.getByTestId("site-donut")).toHaveAccessibleName(
    /^Locais nos últimos 90 dias: Abdômen \d+, Coxa \d+, Braço \d+$/,
  );
  await expect(page.locator("main")).not.toContainText(/nível|concentração no sangue|eficaz|funcionou/i);
  await page.setViewportSize({ width: 320, height: 844 });
  // O gráfico se redimensiona depois da troca de largura (ResizeObserver): mede quando o layout assenta.
  await expect.poll(() => hasSideScroll(page)).toBe(false);

  for (const change of [{ eatingDisorder: "sim" }, { pregnancy: "gestacao" }] as const) {
    await seed(page, withDoses(change));
    await openEvolucao(page);
    await expect(page.locator(".stage-dose")).toHaveCount(0);
    const calmSheet = await openTool(page, "Caneta: medicação e locais", "Medicação e locais");
    await expect(calmSheet.getByTestId("evol-treatment-card")).toBeVisible();
    await expect(calmSheet.getByTestId("evol-treatment-card")).not.toContainText("kg");
  }
});

/* ---------- Onda 4 · Lote 2: destaques calculados, "Como calculamos" e bem-estar e sono ---------- */

const CAUSAL =
  /porque|por causa|causou|faz bem|faz mal|melhora|piora|deveria|você deve|precisa|recomend|diagn|depress|insôni|distúrbio|transtorno|tratamento/i;
const ROSE_TOKENS = ["--wf-rose-50", "--wf-rose-200", "--wf-rose-400", "--wf-rose-600", "--wf-rose-700", "--wf-rose-800"];
/** Água de hoje−6 até hoje (um dia sem registro): 11.250 ml ÷ 6 × 2.000 ml = 94% da meta. */
const WEEK_WATER = [2000, 1500, 0, 1750, 2000, 2250, 1750];
/** hoje−6 (i = 0) … hoje (i = 6). */
const day = (i: number) => shiftDate(today, i - 6);

function waterEntry(date: string, amountMl: number, userId: string) {
  return diarySchema.parse({
    id: `agua-${date}`,
    userId,
    date,
    time: "10:00",
    createdAt: `${date}T10:00:00Z`,
    updatedAt: `${date}T10:00:00Z`,
    type: "agua",
    title: "Água",
    description: "Copo",
    amountMl,
  });
}
function feelingEntry(date: string, time: string, rating: number, sleepHours?: number) {
  return diarySchema.parse({
    id: `bem-${date}-${time}`,
    userId: "seed",
    date,
    time,
    createdAt: `${date}T${time}:00Z`,
    updatedAt: `${date}T${time}:00Z`,
    type: "bem_estar",
    title: "Bem-estar",
    description: "",
    rating,
    ...(sleepHours === undefined ? {} : { sleepHours }),
  });
}
/** Jornada com metas desde 30 dias atrás, a água da semana e uma refeição por dia. */
function withInsights(change: Partial<NonNullable<AppState["profile"]>> = {}) {
  const state = withJourney(change);
  const diary = WEEK_WATER.flatMap((ml, i) => [
    diaryEntry("refeicao", day(i), state.userId),
    ...(ml ? [waterEntry(day(i), ml, state.userId)] : []),
  ]);
  return { ...state, goalHistory: [{ date: shiftDate(today, -30), profile: state.profile! }], diary };
}
/** Semente do spec (§3.5) de hoje−6 a hoje: 5 dias com humor e sono, um dia sem nada. */
function withWellbeing() {
  return {
    ...stateFixture(),
    diary: [
      feelingEntry(day(0), "08:00", 4, 8),
      feelingEntry(day(1), "08:00", 2, 5.5),
      feelingEntry(day(2), "08:00", 5, 7.5),
      feelingEntry(day(3), "08:00", 3, 6),
      feelingEntry(day(5), "20:00", 4),
      feelingEntry(day(6), "09:00", 4, 7),
      feelingEntry(day(6), "21:00", 2),
    ],
  };
}
async function openHow(page: Page) {
  await page.getByRole("button", { name: "Como calculamos", exact: true }).click();
  const sheet = page.getByRole("dialog", { name: "Como calculamos" });
  await expect(sheet).toBeVisible();
  return sheet;
}

test("as mesmas barras mudam de assunto e de período; \"Como calculamos\" explica", async ({ page }) => {
  await page.setViewportSize(PHONE);
  await seed(page, withInsights());
  await openEvolucao(page);
  await metricTab(page, "Água").click();
  const read = page.locator(".stage-read");
  await expect(read).toContainText("1,75");
  await expect(read).toContainText("de 2");
  await page.getByRole("button", { name: "Últimos 7 dias", exact: true }).click();
  await expect(page.locator(".stage-mark.is-bar")).toHaveCount(7);
  // 11.250 ml em 6 dias com registro.
  await expect(page.locator(".stage-aside")).toHaveText("média 1,88");
  await page.getByRole("button", { name: "Últimos 28 dias", exact: true }).click();
  await expect(page.locator(".stage-mark.is-bar")).toHaveCount(28);
  const sheet = await openHow(page);
  for (const name of ["Médias", "Dias com registro", "Peso de tendência", "Bem-estar e sono"])
    await expect(sheet.getByRole("heading", { name, exact: true })).toBeVisible();
  await expect(sheet).toContainText("Ausência de registro não significa ausência de consumo.");
  await page.keyboard.press("Escape");
  await expect(sheet).toHaveCount(0);
});

test("calorias ocultas e perfil calmo: palco e folha sem energia, meta calórica ou peso", async ({ page }) => {
  await seed(page, withInsights({ hideCalories: true }));
  await openEvolucao(page);
  await expect(metricTab(page, "Calorias")).toHaveCount(0);
  await metricTab(page, "Refeições").click();
  await expect(page.locator(".stage-read")).toHaveText(/^1refeição/);
  await page.getByRole("button", { name: /^Almoço/ }).click();
  await expect(page.locator("main")).not.toContainText(/kcal|calori/i);
  let sheet = await openHow(page);
  await expect(sheet).not.toContainText(/kcal|calori/i);
  await expect(sheet.getByRole("heading", { name: "Dias com registro", exact: true })).toBeVisible();
  await page.keyboard.press("Escape");

  await seed(page, withInsights({ eatingDisorder: "sim" }));
  await openEvolucao(page);
  // Perfil calmo: as calorias do dia sem a meta ao lado nem a linha dela.
  await metricTab(page, "Calorias").click();
  await expect(page.locator(".stage-read")).toContainText("kcal");
  await expect(page.locator(".stage-read")).not.toContainText("de ");
  await expect(page.locator(".stage-target")).toHaveCount(0);
  await expect(metricTab(page, "Proteína")).toHaveCount(0);
  sheet = await openHow(page);
  for (const name of ["Peso de tendência", "Ritmo", "Proteína"])
    await expect(sheet.getByRole("heading", { name, exact: true })).toHaveCount(0);
  await expect(sheet).not.toContainText(/kcal|calori/i);
});

test("bem-estar e sono: semana, leitura cruzada sem causa e mapa de 28 dias", async ({ page }) => {
  await seed(page, withWellbeing());
  await openEvolucao(page);
  const wbSheet = await openTool(page, "Humor e sono");
  const card = wbSheet.getByTestId("wellbeing-card");
  const items = card.getByRole("list", { name: "Bem-estar e sono dos últimos 7 dias" }).getByRole("listitem");
  await expect(items).toHaveCount(7);
  await expect(items.first()).toContainText(`${fmtShortDate(day(0))}: humor Bem, sono 8 h`);
  await expect(items.nth(4)).toContainText(`${fmtShortDate(day(4))}: sem registro de bem-estar`);
  await expect(items.last()).toHaveAttribute("aria-current", "date");
  await expect(card.getByRole("list", { name: "Destaques de bem-estar" })).toContainText("Humor em 6 de 7 dias");
  const cross = card.getByTestId("wellbeing-cross");
  await expect(cross).toContainText("Nos dias com mais sono, seu humor foi melhor em média.");
  await expect(cross).toContainText("Com 7 h ou mais de sono: humor 3,7 de 5 (3 dias) · com menos: 2,5 de 5 (2 dias)");
  await expect(cross).toContainText(
    "Leitura dos seus registros, sem relação de causa: humor e sono mudam por muitos motivos.",
  );
  expect(await card.textContent()).not.toMatch(CAUSAL);
  const paints = await card
    .locator(".wb-face svg circle, .wb-face svg path")
    .evaluateAll((els) => els.flatMap((el) => [getComputedStyle(el).fill, getComputedStyle(el).stroke]));
  const roses = await Promise.all(ROSE_TOKENS.map((token) => tokenColor(page, token)));
  expect(paints.length).toBeGreaterThan(0);
  for (const paint of paints) expect(roses).not.toContain(paint);

  await wbSheet.getByRole("group", { name: "Período dos gráficos diários" }).getByRole("button", { name: "28 dias" }).click();
  const heat = card.getByRole("list", { name: "Bem-estar e sono dos últimos 28 dias" });
  await expect(heat.getByRole("listitem")).toHaveCount(28);
  await expect(heat.locator('li[aria-current="date"]')).toHaveCount(1);
  await page.setViewportSize({ width: 320, height: 844 });
  await expect.poll(() => hasSideScroll(page)).toBe(false);
});

test("bem-estar com poucos dados e sem registro", async ({ page }) => {
  await seed(page, { ...stateFixture(), diary: [feelingEntry(day(4), "08:00", 4, 7), feelingEntry(day(5), "08:00", 3, 6)] });
  await openEvolucao(page);
  await openTool(page, "Humor e sono");
  const cross = page.getByTestId("wellbeing-cross");
  await expect(cross).toContainText("2 de 4 dias");
  await expect(cross).not.toContainText("Nos dias com");

  await seed(page, stateFixture());
  await openEvolucao(page);
  await openTool(page, "Humor e sono");
  const card = page.getByTestId("wellbeing-card");
  await expect(card).toContainText("Registre como você está para ver o humor e o sono aqui.");
  await expect(card.getByTestId("wellbeing-cross")).toHaveCount(0);
  await card.getByRole("button", { name: "Registrar bem-estar" }).click();
  await expect(page.getByRole("dialog", { name: "Registrar bem-estar" })).toBeVisible();
});

/* ---------- Sinais do app (chips de insight + folha) ---------- */

/** Bem-estar com um marcador de cansaço, estresse ou ansiedade. */
function tiredEntry(date: string, tag: string) {
  return diarySchema.parse({
    id: `cansaco-${date}`,
    userId: "seed",
    date,
    time: "21:00",
    createdAt: `${date}T21:00:00Z`,
    updatedAt: `${date}T21:00:00Z`,
    type: "bem_estar",
    title: "Bem-estar",
    description: "",
    rating: 3,
    tags: [tag],
  });
}

test("sinal do descanso: chip abaixo do cabeçalho, folha com a frase e a pergunta pronta, sem parágrafo na tela", async ({ page }) => {
  // Três dias com cansaço, estresse ou ansiedade nos últimos 7: "Cuidar do descanso".
  const state = { ...withJourney(), diary: [tiredEntry(day(6), "Cansaço"), tiredEntry(day(4), "Estresse"), tiredEntry(day(1), "Ansiedade")] };
  await seed(page, state);
  await openEvolucao(page);
  const chip = page.getByTestId("insight-chips").locator('[data-signal="sono-estresse"]');
  await expect(chip).toHaveText("Cuidar do descanso");
  await expect(page.locator("main")).not.toContainText(/rotina de sono|Observado nos seus registros/);
  await chip.click();
  const sheet = page.getByRole("dialog", { name: "Cuidar do descanso" });
  await expect(sheet.getByTestId("insight-sheet")).toContainText("rotina de sono");
  await expect(sheet).not.toContainText(CAUSAL);
  await expect(sheet.getByRole("button", { name: "Dispensar por 3 dias", exact: true })).toBeVisible();
  await sheet.getByRole("button", { name: "Descansar melhor", exact: true }).click();
  await expect(page.getByLabel("Mensagem para o agente")).toHaveValue(/descansar melhor/);
});
