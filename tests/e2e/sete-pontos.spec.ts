import { readFileSync } from "node:fs";
import { test, expect, type Page } from "@playwright/test";
import { stateFixture } from "../fixtures";
import { localDate, mealTotals, shiftDate } from "../../src/lib/domain";
import { diarySchema, type AppState, type FoodItem, type Profile } from "../../src/types";
import { goTab, openQuick } from "./home-nav";

/**
 * Os sete pontos pedidos em 12/2026, pela tela: altura digitada ou arrastada, HYROX, lanche da manhã e da
 * tarde, ovos mexidos, "Meta, Consumido e Restam" (ou o motivo), água e o relógio separado da meta. A água no
 * Hoje está em hoje.spec.ts.
 */
const today = localDate();
const extraFoods = JSON.parse(readFileSync("src/data/extra-foods.json", "utf8")) as FoodItem[];
const eggs = extraFoods.find((food) => food.id === "tbca-BRC0065J")!;
const AUTO_GOALS = { manualCalories: null, manualProtein: null, manualCarbs: null, manualFat: null };

function seedState(patch: Partial<Profile> = {}): AppState {
  const state = stateFixture();
  state.profile = { ...state.profile!, ...patch };
  // A meta do dia vem do perfil em vigor no histórico: o ajuste do teste vale também lá.
  state.goalHistory = [{ date: shiftDate(today, -10), profile: state.profile }];
  const items = [{ food: eggs, grams: 100 }];
  state.diary = [
    diarySchema.parse({
      id: "cafe",
      userId: state.userId,
      date: today,
      time: "07:30",
      createdAt: `${today}T07:30:00Z`,
      updatedAt: `${today}T07:30:00Z`,
      type: "refeicao",
      title: "Café da manhã",
      categoryTag: "Café da manhã",
      description: "Ovos mexidos",
      items,
      ...mealTotals(items),
    }),
  ];
  return state;
}
async function seed(page: Page, state: AppState) {
  await page.route("**/api/status", (route) => route.fulfill({ json: { ready: false, token: "test-token" } }));
  await page.goto("/");
  await expect(page.getByRole("button").first()).toBeVisible();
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

/** Meu espaço → "Suas respostas" → seção → "Editar esta seção". */
async function editSection(page: Page, title: string) {
  await goTab(page, "Meu espaço");
  await page.getByRole("button", { name: /^Suas respostas/ }).click();
  await page.getByRole("dialog", { name: "Suas respostas" }).getByRole("button", { name: title, exact: true }).click();
  await page.getByRole("dialog", { name: title }).getByRole("button", { name: "Editar esta seção" }).click();
  await expect(page.getByText("Editar seção", { exact: true })).toBeVisible();
}
const saveSection = (page: Page) => page.getByRole("button", { name: "Salvar alterações", exact: true }).click();

test("altura: digitar com decimais, ajustar e arrastar; o número à vista é o que fica salvo", async ({ page }) => {
  await seed(page, seedState());
  await editSection(page, "Seu ponto de partida");
  const height = page.getByRole("textbox", { name: "Digitar Altura (cm)", exact: true });
  await height.fill("172,5");
  await height.blur();
  await expect(height).toHaveValue("172,5");
  const block = page.locator('[data-field="height"]');
  await block.getByRole("button", { name: /^Aumentar .* cm$/ }).click();
  await expect(height).not.toHaveValue("172,5");
  // Fora da faixa: avisa e não salva um número estranho.
  await height.fill("17");
  await height.blur();
  await expect(block.getByRole("alert")).toBeVisible();
  await height.fill("172,5");
  await height.blur();
  await saveSection(page);
  await expect.poll(async () => (await saved(page)).profile?.height).toBe(172.5);

  await editSection(page, "Seu ponto de partida");
  await expect(height).toHaveValue("172,5");
  const track = block.locator(".ruler-scroll");
  await track.scrollIntoViewIfNeeded();
  const box = (await track.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 - 60, box.y + box.height / 2, { steps: 6 });
  await page.mouse.up();
  await expect(height).not.toHaveValue("172,5");
  // Salvar logo depois de soltar: vale o número que estava na tela.
  const shown = await height.inputValue();
  await saveSection(page);
  await expect.poll(async () => (await saved(page)).profile?.height).toBe(Number(shown.replace(",", ".")));
});

test("HYROX é uma opção direta de atividade física", async ({ page }) => {
  await seed(page, seedState());
  await editSection(page, "Sono, movimento e bem-estar");
  await page.getByRole("button", { name: /HYROX/ }).or(page.getByRole("checkbox", { name: /HYROX/ })).first().click();
  await saveSection(page);
  await expect.poll(async () => (await saved(page)).profile?.exerciseType).toContain("HYROX");
});

test("lanches: ligar manhã e tarde leva cada um, com horário, ao Hoje e ao Diário", async ({ page }) => {
  await page.clock.setFixedTime(`${today}T09:00:00`);
  await seed(page, seedState());
  await editSection(page, "Sono, movimento e bem-estar");
  const snacks = page.getByRole("group", { name: "Você faz lanches?" });
  for (const name of ["Lanche da manhã", "Lanche da tarde"]) {
    const snack = snacks.getByRole("button", { name, exact: true });
    await expect(snack).toHaveAttribute("aria-pressed", "false");
    await snack.click();
    await expect(snack).toHaveAttribute("aria-pressed", "true");
  }
  await saveSection(page);
  await expect.poll(async () => (await saved(page)).profile?.morningSnackTime).toMatch(/^\d{2}:\d{2}$/);
  const { morningSnackTime, afternoonSnackTime } = (await saved(page)).profile!;
  expect(afternoonSnackTime > morningSnackTime).toBe(true);

  await goTab(page, "Hoje");
  for (const [time, name] of [
    [morningSnackTime, "lanche da manhã"],
    [afternoonSnackTime, "lanche da tarde"],
  ] as const) {
    await page.clock.setFixedTime(`${today}T${time}:00`);
    await page.reload();
    await expect(page.getByRole("group", { name: `Pôr no prato, ${name}`, exact: true })).toBeVisible();
  }
  await goTab(page, "Diário");
  await expect(page.getByRole("button", { name: "Adicionar lanche da manhã", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Adicionar lanche da tarde", exact: true })).toBeVisible();
});

test("ovos mexidos: preparo próprio na busca, com a fonte e os valores da TBCA", async ({ page }) => {
  await seed(page, { ...seedState(), diary: [] });
  await openQuick(page);
  await page.getByRole("button", { name: /^Refeição/ }).first().click();
  await page.getByLabel("Buscar alimento").fill("ovos mexidos");
  await page.getByRole("button", { name: "Adicionar Ovos mexidos, sem óleo", exact: true }).click();
  await page.getByRole("button", { name: /^Salvar refeição/ }).first().click();
  await expect.poll(async () => (await saved(page)).diary[0]?.items?.[0]?.food).toMatchObject({
    id: eggs.id,
    caloriesPer100g: 146,
    proteinPer100g: 12.2,
  });
});

test("Hoje mostra no prato quanto resta da meta", async ({ page }) => {
  await seed(page, seedState());
  await expect(page.locator(".plate-core")).toContainText(/^faltam\s*1\.654\s*kcal$/);
});

test("a meta sai sempre da anamnese, com condição de saúde ou resposta em branco", async ({ page }) => {
  const changes: Parameters<typeof seedState>[0][] = [
    { sex: "nao_informado" },
    { conditionTags: ["doenca_renal"] },
    { pregnancy: "gestacao" },
  ];
  for (const change of changes) {
    await seed(page, seedState({ ...AUTO_GOALS, ...change }));
    await expect(page.locator(".plate-core")).toContainText(/faltam\s*[\d.]+\s*kcal/);
    await expect(page.locator("main")).not.toContainText(/Sem meta de kcal|avaliação individual/);
  }
});

test("relógio: uma leitura por dia, que troca em vez de somar e não mexe na meta", async ({ page }) => {
  await seed(page, seedState());
  const row = page.locator('[data-tool="activity"]');
  const plate = page.locator(".plate-core");
  const before = await plate.textContent();
  const log = async (open: RegExp, kcal: string) => {
    await expect(row).toHaveAccessibleName(open);
    await row.click();
    await page.getByLabel("Kcal ativas no dia").fill(kcal);
    await page.getByRole("button", { name: "Salvar leitura", exact: true }).click();
  };
  await log(/^Registrar a leitura do relógio$/, "0");
  await expect(page.getByRole("dialog")).toContainText("Digite um número inteiro entre 1 e 5.000.");
  await page.getByLabel("Kcal ativas no dia").fill("370");
  await page.getByRole("button", { name: "Salvar leitura", exact: true }).click();
  await expect(row).toHaveText("370 kcal");
  await log(/^Editar a leitura do relógio: 370 kcal ativas hoje/, "420");
  await expect(row).toHaveText("420 kcal");
  await expect.poll(async () => (await saved(page)).activityReadings).toMatchObject([{ date: today, activeKcal: 420 }]);
  expect(await plate.textContent()).toBe(before);

  await row.click();
  await page.getByRole("button", { name: "Excluir leitura", exact: true }).click();
  await expect(row).toHaveAccessibleName("Registrar a leitura do relógio");
  await page.getByRole("button", { name: "Desfazer", exact: true }).click();
  await expect(row).toHaveText("420 kcal");
});

for (const [label, patch] of [
  ["com calorias ocultas", { hideCalories: true }],
  ["com transtorno alimentar informado", { eatingDisorder: "sim" }],
] as const)
  test(`relógio não aparece ${label}, nem em Editar Hoje`, async ({ page }) => {
    await seed(page, seedState(patch));
    await expect(page.getByRole("group", { name: "Atalhos" })).toBeVisible();
    await expect(page.locator('[data-tool="activity"]')).toHaveCount(0);
    await page.getByRole("button", { name: "Editar Hoje", exact: true }).click();
    await expect(page.getByRole("checkbox", { name: "Mostrar Combinados" })).toBeVisible();
    await expect(page.getByRole("checkbox", { name: "Mostrar Relógio" })).toHaveCount(0);
  });
