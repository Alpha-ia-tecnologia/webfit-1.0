import { test, expect, type Page } from "@playwright/test";
import { stateFixture } from "../fixtures";
import { localDate, mealTotals, shiftDate } from "../../src/lib/domain";
import { diarySchema, type AppState, type FoodItem } from "../../src/types";
import { goTab, openPastDay, openQuick } from "./home-nav";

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
const today = localDate();
const olderDate = shiftDate(today, -3);

function meal(id: string, date: string, time: string, category: string, grams: number) {
  const items = [{ food: rice, grams }];
  return diarySchema.parse({
    id,
    userId: "local",
    date,
    time,
    createdAt: `${date}T${time}:00Z`,
    updatedAt: `${date}T${time}:00Z`,
    type: "refeicao",
    title: category,
    categoryTag: category,
    description: `Arroz do teste (${grams} g)`,
    items,
    ...mealTotals(items),
  });
}
function seedState(): AppState {
  const state = stateFixture();
  state.diary = [
    meal("cafe", today, "07:30", "Café da manhã", 40),
    meal("almoco-1", today, "12:00", "Almoço", 100),
    meal("almoco-2", today, "12:40", "Almoço", 50),
    meal("jantar-antigo", olderDate, "20:00", "Jantar", 80),
  ].map((entry) => ({ ...entry, userId: state.userId }));
  return state;
}
async function seed(page: Page, state: AppState) {
  await page.route("**/api/status", (route) => route.fulfill({ json: { ready: false, token: "test-token" } }));
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Personalizar alimentação", exact: true })).toBeVisible();
  await page.evaluate(async (value) => {
    await new Promise<void>((resolve, reject) => {
      const request = indexedDB.open("webfit-personal-v1", 2);
      request.onupgradeneeded = () => {
        // v2 (storage.ts): o estado e os anexos (fotos, exames) em depósitos separados.
        if (!request.result.objectStoreNames.contains("state")) request.result.createObjectStore("state");
        if (!request.result.objectStoreNames.contains("files")) request.result.createObjectStore("files");
      };
      request.onsuccess = () => {
        const db = request.result;
        const tx = db.transaction("state", "readwrite");
        tx.objectStore("state").put(value, "current");
        tx.oncomplete = () => {
          db.close();
          resolve();
        };
        tx.onerror = () => reject(tx.error);
      };
    });
  }, state);
  await page.reload();
}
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
const openDiary = (page: Page) =>
  goTab(page, "Diário");

test("diário em linhas: uma refeição por linha, subtotal com 2 registros e as que faltam na ordem do dia", async ({
  page,
}) => {
  await seed(page, seedState());
  await openDiary(page);
  // Almoço tem 2 registros (128 + 64 kcal): o nome com o subtotal e uma linha para cada.
  const lunch = page.locator(".diary-group");
  await expect(lunch).toHaveCount(1);
  await expect(lunch.locator(".diary-group-head")).toHaveText("Almoço192 kcal");
  await expect(lunch.locator(".diary-line .table-line-kcal")).toHaveText(["128 kcal", "64 kcal"]);
  // Café da manhã tem um só: a linha é a refeição.
  const breakfast = page.getByRole("button", { name: "Café da manhã, 07:30, Arroz do teste, 51 kcal", exact: true });
  await expect(breakfast).toHaveAttribute("aria-expanded", "false");
  // Tocar abre o horário e o que dá para fazer; tocar de novo fecha.
  await breakfast.click();
  await expect(breakfast).toHaveAttribute("aria-expanded", "true");
  await expect(page.locator(".diary-panel")).toContainText("07:30");
  await expect(page.locator(".diary-panel").getByRole("button")).toHaveText(["Editar", "Repetir", "Excluir", "Adicionar"]);
  await breakfast.click();
  await expect(page.locator(".diary-panel")).toHaveCount(0);
  // Só as refeições sem registro no dia ganham o atalho.
  await expect(page.getByRole("button", { name: "Adicionar almoço", exact: true })).toHaveCount(0);
  // Perfil que ainda não marcou lanches: o Diário oferece os dois, cada um com o nome inteiro, no lugar deles no dia.
  await expect(page.locator(".diary-section").first().getByRole("heading", { level: 3 })).toHaveText([/Café da manhã/, "Almoço"]);
  await expect(page.locator(".diary-line.is-open .table-line-name")).toContainText(["Lanche da manhã", "Lanche da tarde", "Jantar"]);
  for (const snack of ["manhã", "tarde"]) {
    await expect(page.getByRole("button", { name: `Adicionar lanche da ${snack}`, exact: true })).toBeVisible();
    const title = page.locator(".diary-line.is-open").getByText(`Lanche da ${snack}`, { exact: true });
    expect(await title.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  }
  await page.getByRole("button", { name: "Adicionar jantar", exact: true }).click();
  await expect(page.getByRole("button", { name: /^Jantar, Hoje, \d{2}:\d{2}/ })).toBeVisible();
});

test("a lupa busca em todo o histórico e abre o dia do registro escolhido", async ({ page }) => {
  await seed(page, seedState());
  await openDiary(page);
  await page.getByRole("button", { name: "Buscar no diário", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Buscar no diário" });
  await dialog.getByLabel("Buscar em todo o diário", { exact: true }).fill("jantar arroz");
  await expect(dialog.getByRole("status")).toHaveText("1 resultado");
  await dialog.getByRole("button", { name: /Jantar/ }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByLabel("Data dos registros")).toHaveValue(olderDate);
  await expect(page.getByRole("heading", { name: /^Jantar, / })).toBeVisible();
});

test("registro rápido no desktop: popover sem o '+' flutuante, peso ±0,1 kg e repetir com Desfazer", async ({
  page,
}) => {
  await seed(page, seedState());
  await expect(page.locator(".quick-fab")).toBeHidden();
  await openQuick(page);
  await expect(page.getByRole("dialog", { name: "Registro rápido" })).toBeVisible();
  // Sem caneta, a grade não oferece "Aplicação".
  await expect(page.getByRole("button", { name: "Aplicação", exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "Peso", exact: true }).click();
  const weight = page.getByLabel("Peso em kg", { exact: true });
  await expect(weight).toHaveValue("72");
  await page.getByRole("button", { name: "Aumentar 0,1 kg", exact: true }).click();
  await expect(weight).toHaveValue("72,1");
  await page.getByRole("button", { name: "Salvar peso", exact: true }).click();
  await expect(page.getByText("Peso salvo: 72,1 kg.", { exact: true })).toBeVisible();
  await expect.poll(async () => (await saved(page)).measurements.at(-1)?.weight).toBe(72.1);
  await page.getByRole("button", { name: "Desfazer", exact: true }).click();
  await expect.poll(async () => (await saved(page)).measurements.at(-1)?.weight).toBe(72);

  await openQuick(page);
  await page.getByRole("button", { name: /^Repetir agora: Almoço/ }).first().click();
  await expect.poll(async () => (await saved(page)).diary.length).toBe(5);
  await page.getByRole("button", { name: "Desfazer", exact: true }).click();
  await expect.poll(async () => (await saved(page)).diary.length).toBe(4);
});

test("dia em branco no Hoje: 'Comece seu dia' registra água em um toque e a semana leva ao Diário", async ({
  page,
}) => {
  const state = seedState();
  state.diary = state.diary.filter((entry) => entry.date !== today);
  await seed(page, state);
  // Na tela, só o cumprimento no balão; tocar nele abre os três registros de um toque.
  const start = page.getByTestId("start-card");
  await expect(start.getByRole("heading", { name: /^(Bom dia|Boa tarde|Boa noite), Pessoa\.$/ })).toBeVisible();
  await expect(page.getByTestId("water-total")).toHaveText("0 ml");
  await expect(page.locator("main")).not.toContainText(/ainda não comeu/i);
  await start.getByRole("button").click();
  await page.getByRole("dialog", { name: "Comece seu dia" }).getByRole("button", { name: "Registrar 250 ml de água", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByTestId("water-total")).toHaveText("250 ml");
  // Com um registro, o dia deixa de estar em branco e a frase do dia volta.
  await expect(start).toHaveCount(0);
  await expect(page.getByTestId("next-step")).toBeVisible();
  // Na semana, o dia escolhido abre o Diário nele.
  await openPastDay(page, 1);
  await expect(page.getByLabel("Data dos registros")).toHaveValue(shiftDate(today, -1));
  // Um dia antigo pela faixa do próprio Diário.
  await page
    .locator(".header-strip")
    .getByRole("button", { name: new RegExp(`\\b${Number(olderDate.slice(8))} de `) })
    .click();
  await expect(page.getByLabel("Data dos registros")).toHaveValue(olderDate);
  // De volta ao Hoje, o registro rápido registra hoje (não no dia que estava aberto no Diário).
  await goTab(page, "Hoje");
  await openQuick(page);
  await page.getByRole("button", { name: "Água", exact: true }).click();
  // Data e horário ficam atrás do relógio ao lado de "Salvar".
  await page.getByRole("button", { name: "Data e horário: Hoje · agora", exact: true }).click();
  await expect(page.getByLabel("Data", { exact: true })).toHaveValue(today);
});

/** Nome do elemento focado ("BODY" quando o foco caiu no <body>). */
const focusedName = (page: Page) =>
  page.evaluate(() => {
    const active = document.activeElement;
    if (!active || active === document.body) return "BODY";
    return active.getAttribute("aria-label") ?? active.textContent?.trim() ?? active.tagName;
  });
/** Espera alguns quadros: o efeito da tela, o aviso e a volta ao título já rodaram. */
const settleFrames = (page: Page) =>
  page.evaluate(
    () => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))),
  );

test("linha aberta da refeição: Excluir leva o foco ao Desfazer e Editar ao título da tela, nunca ao <body>", async ({
  page,
}) => {
  await seed(page, seedState());
  await openDiary(page);
  await page.getByRole("button", { name: /^12:40, / }).click();
  await page.getByRole("button", { name: "Excluir Almoço das 12:40", exact: true }).click();
  await expect.poll(async () => (await saved(page)).diary.map((entry) => entry.id)).not.toContain("almoco-2");
  await expect(page.getByText("Registro excluído; totais atualizados.", { exact: true })).toBeVisible();
  await settleFrames(page);
  expect(await focusedName(page)).toBe("Desfazer");

  // Pelo teclado: Enter abre a linha e o Tab seguinte já é "Editar".
  await page.getByRole("button", { name: /^Café da manhã, 07:30/ }).focus();
  await page.keyboard.press("Enter");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "Editar Café da manhã das 07:30", exact: true })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { name: "Editar refeição", exact: true })).toBeVisible();
  await settleFrames(page);
  await expect(page.getByRole("heading", { name: "Editar refeição", exact: true })).toBeFocused();
});

test("com calorias ocultas, o Diário não mostra kcal nem a equação do balanço", async ({ page }) => {
  const state = seedState();
  state.profile = { ...state.profile!, hideCalories: true };
  await seed(page, state);
  await openDiary(page);
  await expect(page.getByRole("heading", { name: "Almoço", exact: true })).toBeVisible();
  await expect(page.locator("main")).not.toContainText(/kcal|caloria/i);
  await expect(page.getByRole("button", { name: "Como calculamos" })).toHaveCount(0);
});

test("ajuste da meta: na folha da frase do Hoje e escrito no Diário, e os dois levam a \"Como calculamos\"", async ({ page }) => {
  const state = seedState();
  // Metas automáticas (o ajuste não vale para metas manuais), vigentes desde antes de ontem.
  const profile = { ...state.profile!, manualCalories: null, manualProtein: null, manualCarbs: null, manualFat: null };
  state.profile = profile;
  state.goalHistory = [{ date: shiftDate(today, -10), profile }];
  // Ontem bem acima da meta-base (duas refeições grandes): hoje a meta fica um pouco menor.
  const yesterday = shiftDate(today, -1);
  state.diary = [
    ...state.diary,
    meal("ontem-1", yesterday, "12:00", "Almoço", 1200),
    meal("ontem-2", yesterday, "19:00", "Jantar", 1200),
  ].map((entry) => ({ ...entry, userId: state.userId }));
  await seed(page, state);

  // Hoje: o ajuste é uma das linhas da folha da frase; a folha dele traz o porquê e leva a "Como calculamos".
  await expect(page.locator("main")).not.toContainText(/Hoje a meta está|[+−]\d+ kcal/);
  await page.getByTestId("next-step").getByRole("button").click();
  const reason = page.getByTestId("say-sheet").locator('[data-chip="adjust"]');
  await expect(reason).toHaveText(/^↓ −[\d.]+ kcal hoje$/);
  await reason.click();
  const sheet = page.getByRole("dialog", { name: "Meta um pouco menor hoje" });
  await expect(sheet).toContainText("para equilibrar ontem");
  await sheet.getByRole("button", { name: "Como calculamos", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Como calculamos" })).toBeVisible();
  await page.keyboard.press("Escape");

  // Diário: o delta embaixo da barra, sem parágrafo; tocar no número abre "Como calculamos".
  await openDiary(page);
  const delta = page.getByTestId("balance-delta");
  await expect(delta).toHaveText(/^↓ −[\d.]+ kcal · para equilibrar ontem$/);
  await expect(page.locator(".diary-balance")).not.toContainText(/Hoje a meta está/);
  await page.getByRole("button", { name: /kcal restantes de .*Como calculamos$/ }).click();
  await expect(page.getByRole("dialog", { name: "Como calculamos" })).toBeVisible();
});

test("no celular os 7 dias do Diário cabem na tela e o calendário fica no cabeçalho, sem rolar de lado", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 844 });
  await seed(page, seedState());
  await openDiary(page);
  const calendar = page
    .locator(".app-header .header-actions")
    .getByRole("button", { name: "Escolher data no calendário", exact: true });
  await expect(calendar).toBeVisible();
  for (const width of [320, 360, 390]) {
    await page.setViewportSize({ width, height: 844 });
    await settleFrames(page);
    const layout = await page.evaluate(() => {
      const chips = Array.from(document.querySelectorAll<HTMLElement>(".header-strip .week-chip"));
      const rects = chips.map((chip) => chip.getBoundingClientRect());
      return {
        chips: chips.length,
        firstLeft: Math.min(...rects.map((r) => r.left)),
        lastRight: Math.max(...rects.map((r) => r.right)),
        viewport: document.documentElement.clientWidth,
        sideScroll: document.documentElement.scrollWidth > document.documentElement.clientWidth,
      };
    });
    expect(layout.chips, `${width} px`).toBe(7);
    expect(layout.firstLeft, `${width} px`).toBeGreaterThanOrEqual(0);
    expect(layout.lastRight, `${width} px`).toBeLessThanOrEqual(layout.viewport);
    expect(layout.sideScroll, `${width} px`).toBe(false);
  }
});
