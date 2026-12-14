import { test, expect, type Page, type Route } from "@playwright/test";
import { stateFixture } from "../fixtures";
import { REPLY_META } from "../structured-fixtures";
import { DAILY_COMMENT_KEY, DAILY_COMMENT_PREFIX } from "../../src/lib/daily-comment";
import { localDate, shiftDate } from "../../src/lib/domain";
import type { AgentReply, AppState, DiaryEntry, Profile } from "../../src/types";
import { goTab } from "./home-nav";

/**
 * IA proativa: o recado do dia (uma vez por dia, ao abrir o Hoje, pelo envio do chat; vira o título
 * do Resumo, com a folha para abrir a conversa ou dispensar) e os sinais do app (chips com folha por
 * tela, dispensáveis por 3 dias). /api/status e /api/agent são simulados; nenhuma chamada real.
 */

type AgentRequest = { mode: string; text: string };

/** O recado: um bloco "texto" de uma frase (≤ 90), como o pedido exige. */
const COMMENT_TEXT = "Inclua uma fruta e proteína no lanche da tarde.";
const COMMENT_REPLY: AgentReply = {
  text: COMMENT_TEXT,
  meta: REPLY_META,
  structured: { kind: "chat", sections: [{ papel: null, blocos: [{ tipo: "texto", texto: COMMENT_TEXT }] }] },
};
/** Qualquer forma do recado na tela: título do Resumo, chip do dia em branco ou chip do cartão. */
const COMMENT_ON_SCREEN = '[data-source="comment"], [data-signal="comment"], [data-chip="comment"]';

/** /api/status pronto e /api/agent em NDJSON (ou com erro), com os pedidos contados. */
async function mockApi(page: Page, { fail = false } = {}) {
  const requests: AgentRequest[] = [];
  await page.route("**/api/status", (route) => route.fulfill({ json: { ready: true, token: "proativa-e2e-token" } }));
  await page.route("**/api/agent", (route: Route) => {
    requests.push(route.request().postDataJSON() as AgentRequest);
    if (fail) return route.fulfill({ status: 502, json: { error: "Provedor indisponível." } });
    return route.fulfill({
      status: 200,
      contentType: "application/x-ndjson; charset=utf-8",
      body: `${JSON.stringify({ type: "stage", stage: "contexto", attempt: 1 })}\n${JSON.stringify({ type: "result", reply: COMMENT_REPLY })}\n`,
    });
  });
  return requests;
}

async function writeState(page: Page, state: AppState) {
  await page.evaluate(async (value) => {
    await new Promise<void>((resolve, reject) => {
      const request = indexedDB.open("webfit-personal-v1", 2);
      request.onupgradeneeded = () => {
        // v2 (storage.ts): o estado e os anexos (fotos, exames) em depósitos separados.
        if (!request.result.objectStoreNames.contains("state")) request.result.createObjectStore("state");
        if (!request.result.objectStoreNames.contains("files")) request.result.createObjectStore("files");
      };
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const db = request.result;
        const tx = db.transaction("state", "readwrite");
        tx.objectStore("state").put(value, "current");
        tx.oncomplete = () => {
          db.close();
          resolve();
        };
        tx.onabort = tx.onerror = () => {
          db.close();
          reject(tx.error);
        };
      };
    });
  }, state);
}

async function savedState(page: Page): Promise<AppState> {
  return page.evaluate(
    () =>
      new Promise<AppState>((resolve, reject) => {
        const request = indexedDB.open("webfit-personal-v1", 2);
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const db = request.result;
          const tx = db.transaction("state", "readonly");
          const value = tx.objectStore("state").get("current");
          tx.oncomplete = () => {
            db.close();
            resolve(value.result as AppState);
          };
        };
      }),
  );
}

const hoje = (page: Page) => page.getByRole("heading", { name: "Olá, Pessoa.", exact: true });

async function seed(page: Page, state: AppState) {
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Personalizar alimentação", exact: true }).or(hoje(page))).toBeVisible();
  await writeState(page, state);
  await Promise.all([page.waitForResponse("**/api/status"), page.reload()]);
  await expect(hoje(page)).toBeVisible();
}

const today = localDate();
const day = (n: number) => shiftDate(today, -n);

/** Estado com a meta vigente desde antes dos últimos dias (os sinais olham dias passados). */
function stateWith(changes: Partial<Profile> = {}, extra: Partial<AppState> = {}): AppState {
  const state = stateFixture();
  const profile = { ...state.profile!, ...changes };
  const diary = (extra.diary ?? []).map((e) => ({ ...e, userId: state.userId }));
  // stateFixture desliga o comentário do dia; aqui ele volta ao padrão (ligado).
  return { ...state, aiDailyComment: true, profile, goalHistory: [{ date: day(30), profile }], ...extra, diary };
}

const FOOD = {
  id: "taco-arroz",
  name: "Arroz, tipo 1, cozido",
  category: "Cereais e derivados",
  caloriesPer100g: 128,
  proteinPer100g: 2.5,
  carbsPer100g: 28.1,
  fatPer100g: 0.2,
  source: "TACO 4ª edição",
};
function entry(date: string, time: string, fields: Partial<DiaryEntry>): DiaryEntry {
  return {
    id: `${date}-${time}-${fields.type ?? "refeicao"}`,
    userId: "",
    date,
    time,
    createdAt: `${date}T${time}:00.000Z`,
    updatedAt: `${date}T${time}:00.000Z`,
    type: "refeicao",
    title: "Almoço",
    description: "",
    ...fields,
  };
}
const meal = (date: string, time: string, calories: number): DiaryEntry =>
  entry(date, time, { calories, macros: { protein: 30, carbs: 100, fat: 20 }, items: [{ food: FOOD, grams: 200 }] });
const water = (date: string, ml: number): DiaryEntry => entry(date, "10:00", { type: "agua", title: "Água", amountMl: ml });

test("recado do dia: roda uma vez ao abrir o Hoje, vira a frase do dia e aviso na conversa", async ({ page }) => {
  const requests = await mockApi(page);
  // Um registro hoje: a frase do dia (e não o cumprimento) é a voz do Hoje.
  await seed(page, stateWith({ consentAi: true }, { diary: [meal(today, "08:00", 400)] }));

  await expect.poll(() => requests.length).toBe(1);
  expect(requests[0].mode).toBe("chat");
  expect(requests[0].text.startsWith(DAILY_COMMENT_PREFIX)).toBe(true);
  expect(requests[0].text).toMatch(/exatamente um bloco de texto/);
  const card = page.getByTestId("next-step");
  await expect(card).toHaveAttribute("data-source", "comment");
  // Na tela, só a frase; quem falou, a que horas e o resto ficam na folha.
  const title = card.getByRole("button", { name: COMMENT_TEXT });
  await expect(title).toBeVisible();
  await expect(card).toHaveText(COMMENT_TEXT);
  await expect.poll(async () => (await savedState(page)).aiDailyCommentDate).toBe(today);

  // A folha do recado: a mesma frase, "Abrir a conversa" e dispensar.
  await title.click();
  const sheet = page.getByRole("dialog", { name: "Recado do seu agente" });
  await expect(sheet.locator(".say-kicker").first()).toHaveText(/^Seu agente · \d{2}:\d{2}$/);
  await expect(sheet.getByTestId("say-sheet")).toContainText(COMMENT_TEXT);
  await expect(sheet).toContainText("Resposta de IA");
  await sheet.getByRole("button", { name: "Abrir a conversa", exact: true }).click();
  // Na conversa: o pedido técnico vira o aviso; a resposta aparece.
  await expect(page.getByTestId("daily-request")).toContainText(/Recado do dia · \d{2}:\d{2}/);
  // A nota traz só a frase: o nome e a hora ficam no aviso acima (sem "Recado do dia" repetido).
  await expect(page.getByTestId("daily-note")).not.toContainText("Recado do dia");
  await expect(page.getByText(COMMENT_TEXT).first()).toBeVisible();
  await expect(page.getByText(DAILY_COMMENT_PREFIX, { exact: false })).toHaveCount(0);

  // De volta ao Hoje e depois de recarregar: nenhum pedido novo no mesmo dia.
  await goTab(page, "Hoje");
  await Promise.all([page.waitForResponse("**/api/status"), page.reload()]);
  await expect(hoje(page)).toBeVisible();
  await expect(page.getByTestId("next-step")).toHaveAttribute("data-source", "comment");
  expect(requests).toHaveLength(1);

  // Dispensar (na folha) tira o recado do Hoje; a conversa continua.
  await page.getByTestId("next-step").getByRole("button", { name: COMMENT_TEXT }).click();
  await page.getByRole("button", { name: "Dispensar o recado de hoje", exact: true }).click();
  await expect(page.locator(COMMENT_ON_SCREEN)).toHaveCount(0);
  await expect(page.getByTestId("next-step")).not.toContainText(COMMENT_TEXT);
  await expect.poll(async () => (await savedState(page)).signalDismissals[DAILY_COMMENT_KEY]).toBe(today);
  expect((await savedState(page)).messages).toHaveLength(2);
});

test("recado do dia: não roda com a preferência desligada, sem consentimento ou em perfil calmo", async ({ page }) => {
  const requests = await mockApi(page);
  for (const state of [
    stateWith({ consentAi: true }, { aiDailyComment: false }),
    stateWith({ consentAi: false }),
    stateWith({ consentAi: true, eatingDisorder: "sim" }),
    stateWith({ consentAi: true }, { aiDailyCommentDate: today }),
  ]) {
    await seed(page, state);
    // Um ciclo completo do Hoje com o agente pronto: nada sai.
    await page.waitForTimeout(500);
    expect(requests).toHaveLength(0);
    await expect(page.locator(COMMENT_ON_SCREEN)).toHaveCount(0);
  }
});

test("recado do dia: falha em silêncio, sem nova tentativa no mesmo dia", async ({ page }) => {
  const requests = await mockApi(page, { fail: true });
  await seed(page, stateWith({ consentAi: true }));
  await expect.poll(() => requests.length).toBe(1);
  await expect.poll(async () => (await savedState(page)).aiDailyCommentDate).toBe(today);
  await expect(page.locator(COMMENT_ON_SCREEN)).toHaveCount(0);
  await expect(page.getByText("Provedor indisponível.")).toHaveCount(0);
  expect((await savedState(page)).messages).toHaveLength(0);
  await Promise.all([page.waitForResponse("**/api/status"), page.reload()]);
  await expect(hoje(page)).toBeVisible();
  await page.waitForTimeout(500);
  expect(requests).toHaveLength(1);
});

test("sinais: na folha da frase do Hoje e no Diário, com a pergunta pronta para o agente e pausa de 3 dias", async ({ page }) => {
  await mockApi(page);
  const diary = [1, 2, 3].flatMap((n) => [water(day(n), 500), meal(day(n), "08:00", 1100), meal(day(n), "13:00", 1100)]);
  // Sem consentimento: só os sinais (nenhum recado automático).
  await seed(page, stateWith({ consentAi: false }, { diary }));

  // Hoje em branco: na tela só o cumprimento; o sinal é uma linha da folha que ele abre.
  await expect(page.locator("main")).not.toContainText(/garrafa à vista|Pouca água nestes dias/);
  const start = page.getByTestId("start-card").getByRole("button");
  await start.click();
  const hojeNote = page.getByTestId("say-sheet").locator('[data-chip="agua-baixa"]');
  await expect(hojeNote).toHaveText("Pouca água nestes dias");
  await hojeNote.click();
  const sheet = page.getByRole("dialog", { name: "Pouca água nestes dias" });
  await expect(sheet).toContainText("3 dos últimos 5 dias");
  await expect(sheet.getByRole("button", { name: "Lembrar da água", exact: true })).toBeVisible();
  await sheet.getByRole("button", { name: "Dispensar por 3 dias", exact: true }).click();
  await expect(page.locator('[data-chip="agua-baixa"]')).toHaveCount(0);
  await expect.poll(async () => (await savedState(page)).signalDismissals["agua-baixa"]).toBe(today);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);

  // Diário (hoje): três dias acima da meta; a ação da folha abre o agente com a pergunta pronta.
  await goTab(page, "Diário");
  const diaryChip = page.locator('[data-signal="energia-acima"]');
  await expect(diaryChip).toHaveText("3 dias acima da meta");
  await diaryChip.click();
  const diarySheet = page.getByRole("dialog", { name: "3 dias acima da meta" });
  await expect(diarySheet).toContainText("fibras e proteína");
  await diarySheet.getByRole("button", { name: "Ideias que saciam", exact: true }).click();
  await expect(page.getByLabel("Mensagem para o agente")).toHaveValue(/sem pular refeições/);
});

test("sinais: nada de energia com calorias ocultas e nada para perfil calmo", async ({ page }) => {
  await mockApi(page);
  const diary = [1, 2, 3].flatMap((n) => [water(day(n), 500), meal(day(n), "08:00", 1100), meal(day(n), "13:00", 1100)]);
  await seed(page, stateWith({ hideCalories: true }, { diary }));
  await goTab(page, "Diário");
  await expect(page.getByRole("heading", { name: "Diário", exact: true, level: 1 })).toBeVisible();
  await expect(page.locator('[data-signal="energia-acima"]')).toHaveCount(0);

  await seed(page, stateWith({ pregnancy: "gestacao" }, { diary }));
  await expect(page.getByTestId("insight-chips")).toHaveCount(0);
});

test("comentário do dia: com a cópia no servidor ligada, espera a comparação antes de rodar", async ({ page }) => {
  const requests: AgentRequest[] = [];
  await page.route("**/api/status", (route) =>
    route.fulfill({ json: { ready: true, sync: true, token: "proativa-e2e-token" } }),
  );
  await page.route("**/api/agent", (route: Route) => {
    requests.push(route.request().postDataJSON() as AgentRequest);
    return route.fulfill({
      status: 200,
      contentType: "application/x-ndjson; charset=utf-8",
      body: `${JSON.stringify({ type: "result", reply: COMMENT_REPLY })}\n`,
    });
  });
  // A comparação fica pendente até o teste responder (a cópia do servidor ainda não chegou).
  let answer: (revision: number) => void = () => undefined;
  const serverRevision = new Promise<number>((resolve) => (answer = resolve));
  await page.route("**/api/sync/status**", async (route) =>
    route.fulfill({ json: { configured: true, revision: await serverRevision } }),
  );
  await page.route("**/api/sync", (route) => route.fulfill({ status: 409, json: { error: "conflito" } }));
  // Aparelho com o estado de ontem (o outro aparelho pode já ter rodado o comentário de hoje).
  const state = stateWith({ consentAi: true }, { serverSync: true, aiDailyCommentDate: day(1) });
  await seed(page, state);
  await page.waitForTimeout(800);
  expect(requests).toHaveLength(0);
  // Servidor à frente (conflito): continua sem pedido até a pessoa escolher a versão.
  answer(state.revision + 1);
  await page.waitForTimeout(800);
  expect(requests).toHaveLength(0);
  await expect(page.locator(COMMENT_ON_SCREEN)).toHaveCount(0);
});

test("comentário do dia: cópia no servidor igual à do aparelho libera o pedido", async ({ page }) => {
  const requests: AgentRequest[] = [];
  await page.route("**/api/status", (route) =>
    route.fulfill({ json: { ready: true, sync: true, token: "proativa-e2e-token" } }),
  );
  await page.route("**/api/agent", (route: Route) => {
    requests.push(route.request().postDataJSON() as AgentRequest);
    return route.fulfill({
      status: 200,
      contentType: "application/x-ndjson; charset=utf-8",
      body: `${JSON.stringify({ type: "result", reply: COMMENT_REPLY })}\n`,
    });
  });
  const state = stateWith({ consentAi: true }, { serverSync: true, aiDailyCommentDate: day(1) });
  await page.route("**/api/sync/status**", (route) =>
    route.fulfill({ json: { configured: true, revision: state.revision } }),
  );
  await page.route("**/api/sync", (route) => route.fulfill({ json: { revision: state.revision + 1, updatedAt: new Date().toISOString() } }));
  await seed(page, state);
  await expect.poll(() => requests.length).toBe(1);
  // Dia em branco: o recado é uma linha da folha do cumprimento, com a frase na folha dele.
  await page.getByTestId("start-card").getByRole("button").click();
  const chip = page.locator('[data-chip="comment"]');
  await expect(chip).toHaveText(COMMENT_TEXT);
  await chip.click();
  await expect(page.getByRole("dialog", { name: "Recado do seu agente" })).toContainText(COMMENT_TEXT);
});
