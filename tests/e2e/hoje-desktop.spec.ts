import { test, expect, type Page } from "@playwright/test";
import { stateFixture } from "../fixtures";
import { localDate, mealTotals } from "../../src/lib/domain";
import { diarySchema, type AppState, type FoodItem } from "../../src/types";

/**
 * O Hoje em cada largura: no computador, a mesa à esquerda e o resto do dia à direita; no celular, uma mesa só, na
 * altura da tela, com o resto numa gaveta. E a tecla N para o "Registro rápido".
 */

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

function seedState(homeLayout = ""): AppState {
  const state = stateFixture();
  state.profile = { ...state.profile!, homeLayout };
  const items = [{ food: rice, grams: 150 }];
  state.diary = [
    diarySchema.parse({
      id: "almoco",
      userId: state.userId,
      date: today,
      time: "12:00",
      createdAt: `${today}T12:00:00Z`,
      updatedAt: `${today}T12:00:00Z`,
      type: "refeicao",
      title: "Almoço",
      categoryTag: "Almoço",
      description: "Arroz do teste (150 g)",
      items,
      ...mealTotals(items),
    }),
  ];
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
  await expect(page.getByRole("region", { name: "Sua mesa" })).toBeVisible();
  await animationsDone(page);
}
/** Os cartões entram com um leve deslize (stagger): mede só depois que ele termina. */
const animationsDone = (page: Page) =>
  page.evaluate(() =>
    Promise.all(
      document
        .getAnimations()
        .filter((animation) => Number.isFinite(Number(animation.effect?.getComputedTiming().endTime)))
        .map((animation) => animation.finished.catch(() => undefined)),
    ),
  );

type Box = { x: number; y: number; width: number; height: number };
const box = async (page: Page, selector: string): Promise<Box> => {
  const found = await page.locator(selector).first().boundingBox();
  if (!found) throw new Error(`sem caixa: ${selector}`);
  return found;
};
/** Espera dois quadros: dá tempo de o React desenhar antes de afirmar que algo NÃO abriu. */
const settle = (page: Page) =>
  page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
const hasSideScroll = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);

const hasDownScroll = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollHeight > document.documentElement.clientHeight + 1);

for (const width of [1024, 1365, 1440])
  test(`a ${width} px a mesa fica à esquerda e o resto à direita, sem rolar`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await seed(page, seedState());
    const stage = await box(page, ".one-stage");
    let last = 0;
    for (const part of [".deals", ".home-tools", ".rest-foot"]) {
      const at = await box(page, part);
      expect(at.x, part).toBeGreaterThan(stage.x + stage.width);
      expect(at.y, part).toBeGreaterThan(last);
      last = at.y;
    }
    await expect(page.locator(".rest-handle")).toHaveCount(0);
    expect(await hasDownScroll(page)).toBe(false);
    expect(await hasSideScroll(page)).toBe(false);
  });

test("no desktop o registro rápido fica na barra lateral, com a dica N fora do nome", async ({ page }) => {
  await seed(page, seedState());
  const add = page.getByRole("button", { name: "Registro rápido", exact: true });
  await expect(add).toHaveCount(1);
  await expect(add).toHaveAttribute("aria-keyshortcuts", "N");
  await expect(add.locator("kbd")).toHaveText("N");
  await expect(add.locator("kbd")).toHaveAttribute("aria-hidden", "true");
});

test("a tecla N abre o registro rápido; nunca com modificadores, em diálogos ou digitando", async ({ page }) => {
  await seed(page, seedState());
  const quick = page.getByRole("dialog", { name: "Registro rápido" });

  await page.keyboard.press("n");
  await expect(quick).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(quick).toHaveCount(0);

  await page.keyboard.press("Shift+N");
  await expect(quick).toBeVisible();
  // Outra letra N com a folha aberta não fecha nem duplica.
  await page.keyboard.press("n");
  await settle(page);
  await expect(page.getByRole("dialog")).toHaveCount(1);
  await page.keyboard.press("Escape");
  await expect(quick).toHaveCount(0);

  await page.keyboard.press("Alt+n");
  await settle(page);
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.keyboard.press("Control+n");
  await settle(page);
  await expect(page.getByRole("dialog")).toHaveCount(0);

  // Com outro diálogo aberto, a letra fica com ele.
  await page.getByRole("button", { name: "Editar Hoje", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Editar Hoje" })).toBeVisible();
  await page.keyboard.press("n");
  await settle(page);
  await expect(page.getByRole("dialog")).toHaveCount(1);
  await expect(quick).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);

  // Digitando na conversa com o agente, "n" é só uma letra.
  await page.getByRole("navigation").getByRole("button", { name: "Meu agente", exact: true }).click();
  const message = page.getByLabel("Mensagem para o agente");
  await message.focus();
  await page.keyboard.press("n");
  await expect(message).toHaveValue("n");
  await settle(page);
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

for (const [label, layout, tools, dealsFirst] of [
  ["padrão", "", ["activity", "diet", "pantry"], true],
  ["salva em Editar Hoje", "pantry,mood,habits,-activity", ["pantry", "mood", "diet"], false],
] as const)
  test(`a ordem ${label} decide a ordem dos ícones e se os combinados vêm antes`, async ({ page }) => {
    await seed(page, seedState(layout));
    const order = await page
      .locator(".home-tools button")
      .evaluateAll((all) => all.map((el) => el.getAttribute("data-tool")));
    expect(order).toEqual(tools);
    expect((await box(page, ".deals")).y < (await box(page, ".home-tools")).y).toBe(dealsFirst);
  });

for (const [width, height] of [
  [390, 844],
  [360, 740],
  [320, 640],
] as const)
  test(`no celular (${width} × ${height}) é uma mesa só, na altura da tela, com o resto na gaveta`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await seed(page, seedState());
    let last = -1;
    for (const part of [".app-header", ".one-say", ".one-stage", ".dock"]) {
      const at = await box(page, part);
      expect(at.y, part).toBeGreaterThan(last);
      last = at.y + at.height - 1;
    }
    expect(last).toBeLessThanOrEqual(height);
    const stage = await box(page, ".one-stage");
    expect([stage.x, stage.width]).toEqual([0, width]);
    expect(await hasDownScroll(page)).toBe(false);
    expect(await hasSideScroll(page)).toBe(false);
    await expect(page.getByRole("navigation")).toBeHidden();
    await page.locator(".rest-handle").click();
    const drawer = page.getByRole("dialog", { name: "O resto do dia" });
    for (const name of ["Diário", "Registro", "Editar Hoje"]) await expect(drawer.getByRole("button", { name, exact: true })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(drawer).toHaveCount(0);
  });

test("sem rolagem lateral no Hoje em 320, 360, 768, 1024, 1365 e 1440 px", async ({ page }) => {
  await seed(page, seedState());
  for (const width of [320, 360, 768, 1024, 1365, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await settle(page);
    expect(await hasSideScroll(page), `${width} px`).toBe(false);
  }
});

test("atalhos e botões nunca se atropelam, do celular ao computador", async ({ page }) => {
  await seed(page, seedState());
  for (const width of [320, 390, 1024, 1180, 1319, 1320, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await settle(page);
    const tight = await page.locator(".home-tools button, .rest-foot button, .deals button").evaluateAll((cells) =>
      cells.flatMap((cell) => {
        const range = document.createRange();
        range.selectNodeContents(cell);
        const over = range.getBoundingClientRect().right - cell.getBoundingClientRect().right;
        return over > 1 ? [`${cell.textContent} passa ${Math.round(over)} px`] : [];
      }),
    );
    expect(tight, `${width} px`).toEqual([]);
  }
});

test("a 320 px os alvos da mesa têm tamanho de dedo e cabem na tela", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 844 });
  await seed(page, seedState());
  const sizes = (selector: string) =>
    page.locator(selector).evaluateAll((all) =>
      all.map((el) => {
        const { left, right } = el.getBoundingClientRect();
        return { width: (el as HTMLElement).offsetWidth, height: (el as HTMLElement).offsetHeight, left, right };
      }),
    );
  for (const spot of await sizes(".orb, .ideas-button, .one-cup, .dock button, .rest-handle")) {
    expect(Math.min(spot.width, spot.height)).toBeGreaterThanOrEqual(44);
    expect(spot.left).toBeGreaterThanOrEqual(0);
    expect(spot.right).toBeLessThanOrEqual(320);
  }
  expect(await hasSideScroll(page)).toBe(false);
});
