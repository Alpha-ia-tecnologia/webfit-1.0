import { test, expect, type Locator, type Page } from "@playwright/test";
import { stateFixture } from "../fixtures";
import { goalsFor, localDate, mealTotals, shiftDate } from "../../src/lib/domain";
import { diarySchema, type AppState, type FoodItem } from "../../src/types";
import { contrastIssues } from "./contrast";
import { openPastDay, openWeek } from "./home-nav";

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

function seedState(): AppState {
  const state = stateFixture();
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

const plateCenter = (page: Page) => page.getByRole("button", { name: /Trocar o que o prato mostra$/ });
const cup = (page: Page) => page.locator(".one-scene .one-cup");
const dock = (page: Page) => page.getByRole("group", { name: "Ações da mesa" });
/** A conta da meta mora na própria meta: "Minha meta" e, ao lado da frase, "Como calculamos". */
async function openExplain(page: Page) {
  await dock(page).getByRole("button", { name: "Minha meta", exact: true }).click();
  await page.getByRole("button", { name: "Como calculamos", exact: true }).click();
}
/** "Registrar água" com outro volume ou horário, pelo registro rápido. */
async function openWaterSheet(page: Page) {
  await page.getByRole("button", { name: "Registro rápido", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: /^Água/ }).click();
  await expect(page.getByLabel("Volume (ml)")).toHaveValue("250");
}

test("o miolo do prato troca de assunto e a meta explica a conta", async ({ page }) => {
  await seed(page, seedState());
  const center = plateCenter(page);
  await expect(center).toContainText("faltam");
  await expect(center).toContainText("kcal");
  for (const word of ["proteína", "carboidrato", "gordura"]) {
    await center.click();
    await expect(center).toContainText(word);
  }
  await center.click();
  await expect(center).toContainText("kcal");
  await openExplain(page);
  await expect(page.getByRole("dialog", { name: "Como calculamos" })).toBeVisible();
});

test("tocar no copo soma 250 ml; segurar enche e soltar registra o que entrou, com Desfazer", async ({ page }) => {
  await seed(page, seedState());
  await cup(page).click();
  await expect(page.getByTestId("water-total")).toHaveText("250 ml");
  await expect(cup(page)).toHaveAccessibleName(/^Água: 250 de 2\.\d{3} ml\./);
  const spot = (await cup(page).boundingBox())!;
  await page.mouse.move(spot.x + spot.width / 2, spot.y + spot.height / 2);
  await page.mouse.down();
  await expect.poll(async () => Number((await cup(page).innerText()).match(/\d+/)![0])).toBeGreaterThan(80);
  // Enquanto segura, nada foi registrado.
  expect((await saved(page)).diary.filter((entry) => entry.type === "agua")).toHaveLength(1);
  await page.mouse.up();
  await expect.poll(async () => (await saved(page)).diary.filter((entry) => entry.type === "agua").length).toBe(2);
  const poured = (await saved(page)).diary.filter((entry) => entry.type === "agua").at(-1)!.amountMl!;
  expect(poured % 10).toBe(0);
  expect(poured).toBeGreaterThan(80);
  await expect(page.getByTestId("water-total")).toHaveText(`${250 + poured} ml`);
  // O balão já comenta: o "Desfazer" fica no fio do dia, ao lado da gota, e nenhuma faixa tampa o copo.
  const undo = page.getByRole("group", { name: "O que foi registrado hoje" }).getByRole("button", { name: "Desfazer", exact: true });
  await expect(page.locator(".toast")).toHaveCount(0);
  await undo.click();
  await expect(undo).toHaveCount(0);
  await expect(page.getByTestId("water-total")).toHaveText("250 ml");
  // No teclado, Enter soma um copo.
  await cup(page).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("water-total")).toHaveText("500 ml");
});

test("a folha de água soma com ±50 ml e diz o total antes de salvar", async ({ page }) => {
  await seed(page, seedState());
  await openWaterSheet(page);
  await page.getByRole("button", { name: "Aumentar 50 ml", exact: true }).click();
  await expect(page.getByLabel("Volume (ml)")).toHaveValue("300");
  await expect(page.getByRole("button", { name: "300 ml", exact: true })).toHaveAttribute("aria-pressed", "true");
  // O leitor de tela ouve o novo total do dia antes de salvar; sem volume, não há conta.
  const preview = page.getByTestId("water-preview");
  await expect(preview).toContainText(/300 de 2\.\d{3} ml/);
  await page.getByLabel("Volume (ml)").fill("");
  await expect(preview).toHaveText("");
  await page.getByLabel("Volume (ml)").fill("300");
  await page.getByRole("button", { name: "Salvar", exact: true }).click();
  await expect(page.getByTestId("water-total")).toHaveText("300 ml");
});

test("segurar o botão enche o copo; soltar para no volume alcançado", async ({ page }) => {
  await seed(page, seedState());
  await openWaterSheet(page);
  const volume = page.getByLabel("Volume (ml)");
  const hold = page.getByRole("button", { name: "Segure e encha", exact: true });
  // Um toque rápido não troca o volume escolhido.
  await hold.click();
  await expect(volume).toHaveValue("250");
  const box = (await hold.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await expect(page.getByRole("button", { name: "Solte para parar", exact: true })).toBeVisible();
  await expect.poll(async () => Number(await volume.inputValue())).toBeGreaterThanOrEqual(100);
  await page.mouse.up();
  await expect(hold).toBeVisible();
  const reached = Number(await volume.inputValue());
  expect(reached % 10).toBe(0);
  expect(reached).toBeLessThan(750);
  await page.waitForTimeout(300);
  await expect(volume).toHaveValue(String(reached));
  // No teclado, a barra de espaço faz o mesmo; o copo cheio para sozinho em 750 ml.
  await hold.focus();
  await page.keyboard.down("Space");
  await expect(volume).toHaveValue("750", { timeout: 10_000 });
  await page.keyboard.up("Space");
  await expect(page.getByRole("button", { name: "750 ml", exact: true })).toHaveAttribute("aria-pressed", "true");
});

test("o prato ocupa o meio da mesa em qualquer tela", async ({ page }) => {
  await seed(page, seedState());
  const stage = page.locator(".one-stage");
  const plate = page.locator(".one-plate");
  for (const [width, height] of [[390, 844], [360, 640], [320, 568], [820, 1100], [1365, 900]] as const) {
    await page.setViewportSize({ width, height });
    await expect(plate).toBeVisible();
    const around = (await stage.boundingBox())!;
    const box = (await plate.boundingBox())!;
    const side = Math.min(around.width, around.height);
    expect(box.width / side, `${width} × ${height}`).toBeGreaterThan(0.5);
    expect(box.width / side, `${width} × ${height}`).toBeLessThan(0.75);
    expect(box.width).toBeCloseTo(box.height, 0);
  }
});

test("as comidas em volta vão para o prato, a borda muda a porção e o botão da barra anota", async ({ page }) => {
  await page.clock.setFixedTime(`${today}T19:30:00`);
  await seed(page, seedState());
  const around = page.getByRole("group", { name: /^Pôr no prato, jantar/ });
  const first = around.getByRole("button").first();
  const name = (await first.getAttribute("aria-label"))!;
  await first.click();
  const plate = page.getByRole("group", { name: "Jantar no prato" });
  await expect(plate.getByRole("button")).toHaveCount(2); // o alimento e o "Tirar" dele
  const rim = page.getByRole("slider", { name: new RegExp(`^Porção de ${name}`) });
  const before = Number(await rim.getAttribute("aria-valuenow"));
  await rim.focus();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await expect.poll(async () => Number(await rim.getAttribute("aria-valuenow"))).toBeGreaterThan(before);
  // Nada foi anotado ainda: a comida só entra no dia com o "sim".
  expect((await saved(page)).diary).toHaveLength(1);
  await dock(page).getByRole("button", { name: "Anotar jantar", exact: true }).click();
  await expect.poll(async () => (await saved(page)).diary.length).toBe(2);
  expect((await saved(page)).diary.at(-1)).toMatchObject({ type: "refeicao", categoryTag: "Jantar", date: today });
  // O prato volta a mostrar o dia e a refeição vira um ponto no fio, em cima.
  await expect(plateCenter(page)).toBeVisible();
  await expect(page.getByRole("group", { name: "O que foi registrado hoje" }).getByRole("button", { name: /^Jantar, 19:30/ })).toBeVisible();
});

test("“Não é isso” esvazia o prato sem registrar; “Tirar” tira só aquele alimento", async ({ page }) => {
  await page.clock.setFixedTime(`${today}T19:30:00`);
  await seed(page, seedState());
  const around = page.getByRole("group", { name: /^Pôr no prato, jantar/ });
  await around.getByRole("button").nth(0).click();
  await around.getByRole("button").nth(1).click();
  const plate = page.getByRole("group", { name: "Jantar no prato" });
  await expect(plate.locator("[aria-pressed]")).toHaveCount(2);
  await plate.getByRole("button", { name: /^Tirar / }).click();
  await expect(plate.locator("[aria-pressed]")).toHaveCount(1);
  await dock(page).getByRole("button", { name: "Não é isso", exact: true }).click();
  await expect(plateCenter(page)).toBeVisible();
  expect((await saved(page)).diary).toHaveLength(1);
});

test("o fio do dia conta o que foi registrado e leva à edição", async ({ page }) => {
  await seed(page, seedState());
  await page.getByRole("group", { name: "O que foi registrado hoje" }).getByRole("button", { name: /^Almoço, 12:00/ }).click();
  await expect(page.getByTestId("table-talk")).toContainText("Almoço, 12:00");
  await page.getByRole("button", { name: "Editar este registro", exact: true }).click();
  await expect(page.getByRole("heading", { name: /^(Editar refeição|Almoço)/ }).first()).toBeAttached();
});

test("a semana são sete pratos no lugar do prato: as setas contam cada dia e abrem o Diário", async ({ page }) => {
  const yesterday = shiftDate(today, -1);
  const state = seedState();
  state.diary = [
    ...state.diary,
    { ...state.diary[0]!, id: "ontem", date: yesterday, items: [{ food: rice, grams: 80 }], ...mealTotals([{ food: rice, grams: 80 }]) },
  ];
  await seed(page, state);
  const week = await openWeek(page);
  await expect(week).toHaveAttribute("aria-valuemax", "7");
  await expect(week).toHaveAttribute("aria-valuenow", "7");
  await week.focus();
  await page.keyboard.press("ArrowLeft");
  await expect(week).toHaveAttribute("aria-valuenow", "6");
  await expect(page.getByTestId("table-talk")).toContainText("102 kcal");
  await dock(page).getByRole("button", { name: "Voltar à mesa", exact: true }).click();
  await expect(plateCenter(page)).toBeVisible();
  await openPastDay(page, 1);
  await expect(page.getByRole("group", { name: "Escolher o dia" })).toBeVisible();
  await expect(page.locator("main")).toContainText("Arroz do teste");
});

test("combinados em círculos: uma sugestão vira combinado num toque, marcar enche e a folha exclui", async ({ page }) => {
  const state = seedState();
  state.habits = [];
  await seed(page, state);
  await page.getByRole("button", { name: /^Combinar: Fazer uma pausa sem telas/ }).click();
  const habit = page.getByRole("checkbox", { name: /^Fazer uma pausa sem telas, às 15:00/ });
  await expect(habit).toBeVisible();
  await page.locator(".deal").first().click();
  await expect(page.getByRole("checkbox", { name: /^Fazer uma pausa sem telas, feito hoje/ })).toBeChecked();
  await page.getByRole("button", { name: "Combinados: criar ou excluir" }).click();
  const sheet = page.getByRole("dialog", { name: "Combinados" });
  await sheet.getByLabel("Nome do combinado").fill("Caminhar no parque");
  await sheet.getByLabel("Horário").fill("07:30");
  await sheet.getByRole("button", { name: "Salvar combinado" }).click();
  await expect(sheet).toHaveCount(0);
  await expect(page.getByRole("checkbox", { name: /^Caminhar no parque, às 07:30/ })).toBeVisible();
  await page.getByRole("button", { name: "Combinados: criar ou excluir" }).click();
  await sheet.getByRole("button", { name: "Excluir combinado Caminhar no parque" }).click();
  await expect.poll(async () => (await saved(page)).habits.map((item) => item.title)).toEqual(["Fazer uma pausa sem telas"]);
});

test("a cor do Hoje acompanha a hora e some nas outras telas", async ({ page }) => {
  const table = () => page.evaluate(() => document.documentElement.dataset.mesa ?? null);
  await seed(page, seedState());
  for (const [time, name] of [
    ["09:00", "manha"],
    ["15:00", "tarde"],
    ["20:00", "noite"],
  ] as const) {
    await page.clock.setFixedTime(`${today}T${time}:00`);
    await page.reload();
    await expect.poll(table).toBe(name);
    await expect.poll(() => contrastIssues(page), { message: name }).toEqual([]);
  }
  await page.getByRole("navigation").getByRole("button", { name: "Diário", exact: true }).click();
  await expect.poll(table).toBe("papel");
  await expect.poll(() => contrastIssues(page), { message: "papel" }).toEqual([]);
  await page.getByRole("navigation").getByRole("button", { name: "Evolução", exact: true }).click();
  await expect.poll(table).toBe("papel");
  await expect.poll(() => contrastIssues(page), { message: "Evolução" }).toEqual([]);
});

test("com restrição hídrica a água não tem o '+250 ml' de um toque, no Hoje nem no Diário", async ({ page }) => {
  const state = seedState();
  state.profile = { ...state.profile!, fluidRestriction: "sim" };
  await seed(page, state);
  const plus = page.getByRole("button", { name: /Adicionar 250 ml/ });
  await expect(plus).toHaveCount(0);
  // Segurar também não enche: o copo abre a folha, onde a pessoa digita o volume.
  await page.getByRole("button", { name: /^Água: .*Registrar$/ }).click({ delay: 600 });
  await expect(page.getByRole("dialog", { name: "Registrar água" })).toBeVisible();
  expect((await saved(page)).diary.filter((entry) => entry.type === "agua")).toHaveLength(0);
  await page.keyboard.press("Escape");
  await page.getByRole("navigation").getByRole("button", { name: "Diário", exact: true }).click();
  // No Diário, o "+" da água abre a folha em vez de registrar um copo.
  await page.getByRole("button", { name: "Registrar água", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Registrar água" })).toBeVisible();
  await expect(plus).toHaveCount(0);
});

test("bem-estar em rostos, sono em chips e marcadores; a busca do Diário acha o marcador", async ({ page }) => {
  await seed(page, seedState());
  await page.getByRole("button", { name: "Registro rápido", exact: true }).click();
  await page.getByRole("button", { name: "Bem-estar", exact: true }).click();
  // O toque é no rosto (rótulo do rádio).
  await page.getByRole("dialog").getByText("Muito bem", { exact: true }).click();
  await expect(page.getByRole("radio", { name: "Muito bem", exact: true })).toBeChecked();
  await page.getByRole("button", { name: "8 h", exact: true }).click();
  await page.getByRole("button", { name: "Náusea", exact: true }).click();
  await page.getByRole("button", { name: "Salvar registro", exact: true }).click();
  await expect.poll(async () => (await saved(page)).diary.find((e) => e.type === "bem_estar")).toMatchObject({
    rating: 5,
    sleepHours: 8,
    tags: ["Náusea"],
  });
  await page.getByRole("navigation").getByRole("button", { name: "Diário", exact: true }).click();
  await expect(page.locator("main")).toContainText("Náusea");
  await page.getByRole("button", { name: "Buscar no diário", exact: true }).click();
  await page.getByLabel("Buscar em todo o diário").fill("nausea");
  await expect(page.getByRole("dialog").getByRole("status")).toHaveText("1 resultado");
});

test("Editar Hoje reordena e mostra atalhos, e Desfazer devolve a ordem", async ({ page }) => {
  await seed(page, seedState());
  const mood = page.getByRole("group", { name: "Atalhos" }).getByRole("button", { name: "Registrar bem-estar" });
  // O bem-estar começa oculto; refeições e água já estão na mesa e não entram na lista.
  await expect(mood).toHaveCount(0);
  await page.getByRole("button", { name: "Editar Hoje", exact: true }).click();
  await expect(page.getByRole("checkbox", { name: /^Mostrar (Refeições|Água)/ })).toHaveCount(0);
  // Sem caneta e sem aplicações, a medicação não entra na lista.
  await expect(page.getByRole("checkbox", { name: "Mostrar Medicação injetável" })).toHaveCount(0);
  await expect(page.getByRole("checkbox", { name: "Mostrar Bem-estar", exact: true })).not.toBeChecked();
  await page.getByRole("button", { name: "Subir Bem-estar", exact: true }).click();
  await page.getByRole("checkbox", { name: "Mostrar Bem-estar", exact: true }).check();
  await page.getByRole("button", { name: "Salvar", exact: true }).click();
  await expect.poll(async () => (await saved(page)).profile?.homeLayout).toMatch(/(^|,)mood,pantry,/);
  await mood.click();
  await expect(page.getByRole("dialog", { name: "Registrar bem-estar" })).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Desfazer", exact: true }).click();
  await expect.poll(async () => (await saved(page)).profile?.homeLayout).toBe("");
  await expect(mood).toHaveCount(0);
});

test("com calorias ocultas, o prato conta refeições e o Diário mostra a rosca dos macros", async ({ page }) => {
  const state = seedState();
  state.profile = { ...state.profile!, hideCalories: true };
  await seed(page, state);
  await expect(page.getByRole("button", { name: /^1 refeição de 3\. Trocar/ })).toBeVisible();
  await expect(page.locator(".one-table")).not.toContainText(/kcal/i);
  await page.getByRole("navigation").getByRole("button", { name: "Diário", exact: true }).click();
  await expect(page.getByRole("img", { name: /^Distribuição dos macros no dia: Proteína \d+%/ })).toBeVisible();
  await expect(page.locator("main")).not.toContainText(/kcal|caloria/i);
});

test("com transtorno alimentar declarado, as calorias aparecem e a meta cobre todo o gasto", async ({ page }) => {
  const state = seedState();
  state.profile = { ...state.profile!, manualCalories: null, goal: "perder", eatingDisorder: "sim" };
  state.goalHistory = [{ date: today, profile: state.profile }];
  const goals = goalsFor(state.profile, today);
  expect(goals.calories).toBe(goals.expenditure);
  await seed(page, state);
  await expect(page.getByRole("button", { name: /kcal.*Trocar/ })).toBeVisible();
  await page.getByRole("button", { name: "Minha meta", exact: true }).click();
  await expect(page.locator(".one-table")).toContainText(goals.calories!.toLocaleString("pt-BR"));
  await expect(page.locator(".one-table")).toContainText("Sua meta segue as respostas da anamnese.");
  // O cuidado nunca cita a resposta: a tela fica à vista de quem estiver por perto.
  await expect(page.locator("main")).not.toContainText(/transtorno/i);
  await page.screenshot({ path: test.info().outputPath("meta-sem-corte.png") });
});

/** Quem usa caneta, com 3 dias anteriores de 2 refeições pequenas (pouca comida e pouca proteína). */
function penLowIntakeState(): AppState {
  const state = seedState();
  state.profile = {
    ...state.profile!,
    weightLossPen: "sim",
    weightLossPenName: "Caneta do teste",
    weightLossPenDose: "0,25 mg",
    weightLossPenPerMonth: 4,
  };
  // Perfil (com caneta) salvo há dez dias: os dias anteriores têm meta de proteína.
  state.goalHistory = [{ date: shiftDate(today, -10), profile: state.profile }];
  const items = [{ food: rice, grams: 150 }];
  const smallMeal = (date: string, time: string) =>
    diarySchema.parse({
      id: `${date}-${time}`,
      userId: state.userId,
      date,
      time,
      createdAt: `${date}T${time}:00Z`,
      updatedAt: `${date}T${time}:00Z`,
      type: "refeicao",
      title: "Refeição",
      description: "Arroz do teste (150 g)",
      items,
      ...mealTotals(items),
    });
  const past = [1, 2, 3].map((n) => shiftDate(today, -n));
  // Hoje já tem o café registrado: o Resumo aparece (dia em branco mostra "Comece seu dia").
  state.diary = [
    ...past.flatMap((date) => [smallMeal(date, "12:00"), smallMeal(date, "19:00")]),
    smallMeal(today, "07:10"),
  ];
  return state;
}

test("caneta: dias seguidos com pouca comida viram o título do Resumo, com a orientação calma na folha, sem números nem dose", async ({ page }) => {
  await page.clock.setFixedTime(`${today}T07:20:00`);
  await seed(page, penLowIntakeState());
  const card = page.getByTestId("next-step");
  await expect(card).toHaveAttribute("data-source", "alert");
  const title = card.getByRole("button", { name: "Você comeu pouco nos últimos dias" });
  // Na tela fica só a frase: a orientação está na folha, a um toque.
  await expect(card).toHaveText("Você comeu pouco nos últimos dias");
  await title.click();
  const sheet = page.getByRole("dialog", { name: "Você comeu pouco nos últimos dias" });
  await expect(sheet.getByTestId("say-sheet")).toContainText("refeições menores e mais frequentes");
  for (const text of await sheet.getByTestId("say-sheet").locator("> p").allTextContents()) expect(text).not.toMatch(/\d/);
  await expect(sheet).not.toContainText(/mg\b|dose|Dispensar/i);
  await expect(sheet.getByRole("button", { name: "Pedir ideias ao agente" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(sheet).toHaveCount(0);
});

test("caneta com calorias ocultas: o alerta fala só da proteína", async ({ page }) => {
  await page.clock.setFixedTime(`${today}T07:20:00`);
  const state = penLowIntakeState();
  state.profile = { ...state.profile!, hideCalories: true };
  await seed(page, state);
  const card = page.getByTestId("next-step");
  await expect(card).toHaveAttribute("data-source", "alert");
  await card.getByRole("button", { name: "Proteína abaixo do combinado" }).click();
  const sheet = page.getByRole("dialog", { name: "Proteína abaixo do combinado" });
  await expect(sheet.getByTestId("say-sheet")).toContainText("fonte de proteína em cada refeição");
  for (const text of await sheet.getByTestId("say-sheet").locator("> p").allTextContents()) expect(text).not.toMatch(/\d/);
  await expect(sheet).not.toContainText(/kcal|caloria/i);
  await page.keyboard.press("Escape");
  await expect(card).not.toContainText(/kcal|caloria/i);
});

/** Caneta + pressão alta e diabetes tipo 2 marcadas, metas automáticas para perder peso. */
function careNotesState(hideCalories: boolean): AppState {
  const state = penLowIntakeState();
  const profile = {
    ...state.profile!,
    goal: "perder" as const,
    manualCalories: null,
    conditionTags: ["hipertensao" as const, "diabetes_tipo_2" as const],
    hideCalories,
  };
  return { ...state, profile, goalHistory: [{ date: shiftDate(today, -10), profile }] };
}
/**
 * Chips "Pressão alta", "Glicose" e "Caneta" + o botão "Cuidados"; qualquer um abre a folha "Cuidados do seu
 * perfil" com uma frase curta por cuidado e o fechamento como rodapé, só texto (sem números nem dose).
 */
async function expectCareChips(page: Page, chips: Locator) {
  await expect(chips.getByRole("button")).toHaveText(["Pressão alta", "Glicose", "Caneta", "Cuidados"]);
  await expect(chips).not.toContainText(/\d/);
  await chips.getByRole("button", { name: "Glicose", exact: true }).click();
  const sheet = page.getByRole("dialog", { name: "Cuidados do seu perfil" });
  await expect(sheet.getByRole("listitem")).toHaveText([
    /^Pressão alta Prefira comida caseira/,
    /^Glicose Distribua os carboidratos/,
    /^Caneta O apetite tende a cair/,
  ]);
  await expect(sheet).toContainText("Confirme estas metas com quem acompanha você.");
  await expect(sheet).not.toContainText(/\d|kcal|mg\b|dose/i);
  await sheet.getByRole("button", { name: "Fechar" }).click();
  await expect(sheet).toHaveCount(0);
  // O botão-texto também abre a folha.
  await chips.getByRole("button", { name: "Cuidados", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Cuidados do seu perfil" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog", { name: "Cuidados do seu perfil" })).toHaveCount(0);
}

test("cuidados do perfil em 'Como calculamos': chips das condições e da caneta, folha só texto", async ({ page }) => {
  await seed(page, careNotesState(false));
  await openExplain(page);
  const explain = page.getByRole("dialog", { name: "Como calculamos" });
  await expectCareChips(page, explain.getByTestId("care-chips"));
  // A folha dos cuidados fecha sozinha; "Como calculamos" continua aberto.
  await expect(explain).toBeVisible();
});

test("cuidados do perfil com calorias ocultas continuam num ícone do Meu espaço", async ({ page }) => {
  await seed(page, careNotesState(true));
  await page.getByRole("button", { name: "Meu espaço", exact: true }).click();
  await page.getByTestId("space-facts").getByRole("button", { name: "Cuidados do seu perfil", exact: true }).click();
  const sheet = page.getByRole("dialog", { name: "Cuidados do seu perfil" });
  await expect(sheet.getByRole("listitem")).toHaveCount(3);
  await expect(sheet).not.toContainText(/\d|kcal|mg\b|dose/i);
});
