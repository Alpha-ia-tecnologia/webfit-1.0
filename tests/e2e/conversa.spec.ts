import { test, expect, type Page } from "@playwright/test";
import { NEEDS_AI, SPEAK_REPLIES_KEY, VOICE_ERROR } from "../../src/lib/chat-view";
import { localDate } from "../../src/lib/domain";
import type { AppState, DiaryEntry, Profile } from "../../src/types";
import { stateFixture } from "../fixtures";
import { REPLY_META } from "../structured-fixtures";
import { goTab } from "./home-nav";

/**
 * A conversa por mensagens: o que é registro o app entende sozinho, sem IA; água e lembrete entram na hora, com
 * desfazer; refeição, peso e gosto esperam o "sim", sem prazo, na conversa e no Hoje. Só pergunta vai para o agente.
 */

const at = (time: string) => new Date(`${localDate()}T${time}:00`);
const AI_REPLY = { text: "Omelete com salada resolve bem o jantar.", meta: REPLY_META };

const EGGS = {
  id: "ovos-teste",
  name: "Ovos mexidos",
  category: "Ovos",
  caloriesPer100g: 180,
  proteinPer100g: 12,
  carbsPer100g: 1,
  fatPer100g: 14,
  source: "manual" as const,
};

async function mockAgent(page: Page) {
  const requests: { text: string; history: { sender: string; text: string }[] }[] = [];
  await page.route("**/api/status", (route) => route.fulfill({ json: { ready: true, token: "conversa-token" } }));
  await page.route("**/api/agent", (route) => {
    requests.push(route.request().postDataJSON());
    return route.fulfill({
      status: 200,
      contentType: "application/x-ndjson; charset=utf-8",
      body: `${JSON.stringify({ type: "result", reply: AI_REPLY })}\n`,
    });
  });
  return requests;
}

function readyState(changes: Partial<Profile> = {}): AppState {
  const state = stateFixture();
  const profile = { ...state.profile!, remindersEnabled: true, ...changes };
  return { ...state, profile, goalHistory: [{ date: localDate(), profile }] };
}
/** A conversa como fica depois de "comi dois ovos mexidos": a pergunta aberta, com a hora em que foi contado. */
function eggsTold(state: AppState, time: string): AppState {
  const timestamp = at(time).toISOString();
  return {
    ...state,
    messages: [
      { id: "contou", sender: "user", text: "comi dois ovos mexidos", timestamp, status: "sent" },
      {
        id: "pergunta",
        sender: "ai",
        text: "Ovos mexidos no almoço?",
        timestamp,
        turn: {
          ask: {
            kind: "refeicao",
            status: "open",
            date: localDate(),
            time,
            category: "Almoço",
            items: [{ food: EGGS, grams: 100, said: "ovos mexidos" }],
            missing: [],
          },
        },
      },
    ],
  };
}

async function seed(page: Page, state: AppState) {
  await page.goto("/");
  await expect(page.getByRole("button").first()).toBeVisible();
  await page.evaluate(
    (value) =>
      new Promise<void>((resolve, reject) => {
        const req = indexedDB.open("webfit-personal-v1", 2);
        req.onerror = () => reject(req.error);
        req.onsuccess = () => {
          const db = req.result;
          const tx = db.transaction("state", "readwrite");
          tx.objectStore("state").put(value, "current");
          tx.oncomplete = () => {
            db.close();
            resolve();
          };
          tx.onerror = () => reject(tx.error);
        };
      }),
    state,
  );
  await Promise.all([page.waitForResponse("**/api/status"), page.reload()]);
  await expect(page.getByRole("heading", { name: "Olá, Pessoa.", exact: true })).toBeAttached();
}
const saved = (page: Page): Promise<AppState> =>
  page.evaluate(
    () =>
      new Promise<AppState>((resolve, reject) => {
        const req = indexedDB.open("webfit-personal-v1", 2);
        req.onerror = () => reject(req.error);
        req.onsuccess = () => {
          const db = req.result;
          const value = db.transaction("state", "readonly").objectStore("state").get("current");
          value.onsuccess = () => {
            db.close();
            resolve(value.result as AppState);
          };
          value.onerror = () => reject(value.error);
        };
      }),
  );
const diary = async (page: Page, type: DiaryEntry["type"]) => (await saved(page)).diary.filter((e) => e.type === type);

const field = (page: Page) => page.getByLabel("Mensagem para o agente");
const tab = (page: Page, name: string) => goTab(page, name);
async function tell(page: Page, text: string) {
  await field(page).fill(text);
  await page.getByRole("button", { name: "Enviar mensagem", exact: true }).click();
  await expect(field(page)).toHaveValue("");
}
const button = (page: Page, name: string | RegExp) =>
  page.getByRole("button", typeof name === "string" ? { name, exact: true } : { name });

test.use({ viewport: { width: 390, height: 844 } });

test("água entra na hora com desfazer; os ovos esperam o sim; nada passa pela IA", async ({ page }) => {
  const requests = await mockAgent(page);
  await page.clock.setFixedTime(at("12:31"));
  await seed(page, readyState());
  await tab(page, "Meu agente");
  await tell(page, "Comi dois ovos mexidos e bebi 400 ml.");

  expect(await diary(page, "agua")).toMatchObject([{ amountMl: 400, time: "12:31" }]);
  expect(await diary(page, "refeicao")).toHaveLength(0);
  await expect(page.getByText("Ovos mexidos no almoço?", { exact: true })).toBeVisible();
  // Com a pergunta esperando, os atalhos de assunto novo saem do caminho.
  await expect(page.getByRole("group", { name: "Sugestões" })).toHaveCount(0);

  await button(page, "Anotar").click();
  await expect(button(page, "Desfazer refeição, Almoço, 12:31")).toBeVisible();
  const [meal] = await diary(page, "refeicao");
  expect(meal).toMatchObject({ categoryTag: "Almoço", time: "12:31" });
  expect(meal!.items![0]!.grams).toBe(100);

  await button(page, "Desfazer água, 400 ml").click();
  await expect(page.getByText("Desfeito", { exact: true })).toBeVisible();
  expect(await diary(page, "agua")).toHaveLength(0);
  expect(requests).toHaveLength(0);
});

test("horas depois, a pergunta continua no Hoje e o registro fica com a hora em que foi contado", async ({ page }) => {
  await mockAgent(page);
  await page.clock.setFixedTime(at("15:50"));
  await seed(page, eggsTold(readyState(), "12:31"));
  // A pergunta está no balão e a comida já espera no prato.
  await expect(page.getByTestId("table-talk")).toContainText("Ovos mexidos no almoço?");
  await expect(page.getByRole("group", { name: "Almoço no prato" }).getByRole("button", { name: /^Ovos mexidos/ })).toBeVisible();
  await expect(page.getByTestId("start-card")).toHaveCount(0);

  await page.getByRole("button", { name: "Anotar almoço", exact: true }).click();
  await expect.poll(async () => (await diary(page, "refeicao")).length).toBe(1);
  expect(await diary(page, "refeicao")).toMatchObject([{ time: "12:31", categoryTag: "Almoço" }]);
  await button(page, "Desfazer").click();
  await expect.poll(async () => (await diary(page, "refeicao")).length).toBe(0);
});

test("a correção é feita no próprio prato: porção, alimento e refeição", async ({ page }) => {
  await mockAgent(page);
  await page.clock.setFixedTime(at("12:31"));
  await seed(page, readyState());
  await tab(page, "Meu agente");
  await tell(page, "comi arroz e 2 ovos");

  // O arroz é o palpite: já vem escolhido.
  const plate = page.getByRole("group", { name: "No prato" });
  await expect(plate.getByRole("button", { name: /^Arroz branco/ })).toHaveAttribute("aria-pressed", "true");
  const ring = page.getByRole("slider", { name: "Porção de Arroz branco" });
  const before = await ring.getAttribute("aria-valuetext");
  expect(before).toContain("≈");
  await ring.press("ArrowRight");
  await ring.press("ArrowRight");
  await expect(ring).not.toHaveAttribute("aria-valuetext", /≈/);

  await button(page, "Arroz branco").click();
  await page.getByRole("group", { name: "Trocar Arroz branco" }).getByRole("button", { name: /integral/i }).first().click();
  await expect(page.getByText(/^Arroz integral.* e ovos no almoço\?$/)).toBeVisible();

  await plate.getByRole("button", { name: /^Ovo/ }).click();
  await button(page, /^Tirar Ovo/).click();
  await expect(plate.getByRole("button")).toHaveCount(1);

  await button(page, "Almoço, 12:31").click();
  await page.getByRole("group", { name: "Qual refeição" }).getByRole("button", { name: "Lanche da manhã", exact: true }).click();
  await button(page, "Anotar").click();
  await expect(button(page, /^Desfazer refeição, Lanche da manhã/)).toBeVisible();
  const [meal] = await diary(page, "refeicao");
  expect(meal!.items).toHaveLength(1);
  expect(meal!.items![0]!.food.name).toMatch(/integral/i);
});

test("peso com menos e mais; gosto que é alergia leva à anamnese", async ({ page }) => {
  await mockAgent(page);
  await page.clock.setFixedTime(at("08:00"));
  await seed(page, readyState());
  await tab(page, "Meu agente");
  await tell(page, "pesei 81,4 kg");
  await button(page, "Diminuir").click();
  await button(page, "Diminuir").click();
  await button(page, "Anotar").click();
  await expect(button(page, /^Desfazer peso, 81,2/)).toBeVisible();
  expect((await saved(page)).measurements.find((m) => m.date === localDate())?.weight).toBe(81.2);

  const avoided = (await saved(page)).profile!.avoidedFoods;
  await tell(page, "não gosto de atum");
  await button(page, "É alergia").click();
  await button(page, "Abrir alergias").click();
  await expect(page.getByRole("radiogroup", { name: /^Alergias/ })).toBeVisible();
  expect((await saved(page)).profile!.avoidedFoods).toBe(avoided);
});

test("pergunta vai para a IA depois do que o app já anotou; sem autorização, fica no campo com o motivo", async ({ page }) => {
  const requests = await mockAgent(page);
  await page.clock.setFixedTime(at("18:00"));
  await seed(page, readyState({ consentAi: true }));
  await tab(page, "Meu agente");
  await tell(page, "Bebi 300 ml. O que eu janto hoje?");
  await expect(page.getByText(AI_REPLY.text)).toBeVisible();
  expect(requests).toHaveLength(1);
  expect((await saved(page)).messages.map(({ sender }) => sender)).toEqual(["user", "ai", "ai"]);
  expect((await saved(page)).messages[2]!.text).toBe(AI_REPLY.text);

  await seed(page, readyState({ consentAi: false }));
  await tab(page, "Meu agente");
  await field(page).fill("O que eu janto hoje?");
  await button(page, "Enviar mensagem").click();
  await expect(page.getByText(NEEDS_AI.consent)).toBeVisible();
  await expect(field(page)).toHaveValue("O que eu janto hoje?");
  expect((await saved(page)).messages).toHaveLength(0);
  await button(page, "Autorizar").click();
  await expect(page.getByRole("heading", { name: "Meu espaço", exact: true })).toBeAttached();
});

test("sintoma urgente: ligar para o 192, sem registro, sem IA e sem atalhos", async ({ page }) => {
  const requests = await mockAgent(page);
  await seed(page, readyState({ consentAi: true }));
  await tab(page, "Meu agente");
  await tell(page, "estou com dor no peito e bebi 200 ml");
  await expect(page.getByRole("link", { name: "Ligar 192" })).toHaveAttribute("href", "tel:192");
  await expect(page.getByRole("group", { name: "Sugestões" })).toHaveCount(0);
  expect(await diary(page, "agua")).toHaveLength(0);
  expect(requests).toHaveLength(0);
});

/** Um reconhecimento de fala de mentira, comandado pelo teste em `window.fala`. */
const fakeVoice = (page: Page) =>
  page.addInitScript(() => {
    class Fake {
      onresult: ((e: unknown) => void) | null = null;
      onerror: ((e: unknown) => void) | null = null;
      onend: (() => void) | null = null;
      start() {
        Object.assign(window, {
          fala: {
            ouve: (text: string) => this.onresult?.({ results: [[{ transcript: text }]] }),
            para: () => this.onend?.(),
            erra: (error: string) => {
              this.onerror?.({ error });
              this.onend?.();
            },
          },
        });
      }
      stop() {
        this.onend?.();
      }
      abort() {
        this.onend?.();
      }
    }
    const spoken: string[] = [];
    Object.assign(window, { SpeechRecognition: Fake, webkitSpeechRecognition: Fake, lidas: spoken });
    Object.defineProperty(window, "speechSynthesis", {
      value: { cancel: () => undefined, speak: (u: SpeechSynthesisUtterance) => spoken.push(u.text) },
    });
  });
type Voice = { ouve: (text: string) => void; para: () => void; erra: (error: string) => void };
const voice = (page: Page, act: keyof Voice, text = "") =>
  page.evaluate(([name, value]) => (window as unknown as { fala: Voice }).fala[name as keyof Voice](value!), [act, text]);

test("a fala aparece enquanto a pessoa fala e vai sozinha quando ela para; cancelar não envia", async ({ page }) => {
  await fakeVoice(page);
  await mockAgent(page);
  await seed(page, readyState());
  await tab(page, "Meu agente");

  await button(page, "Ditar mensagem").click();
  await expect(page.getByText("Ouvindo", { exact: true })).toBeVisible();
  await voice(page, "ouve", "bebi trezentos");
  await expect(page.getByText("bebi trezentos", { exact: true })).toBeVisible();
  await voice(page, "ouve", "bebi 300 ml");
  await voice(page, "para");
  await expect(button(page, "Desfazer água, 300 ml")).toBeVisible();
  expect((await saved(page)).messages[0]).toMatchObject({ text: "bebi 300 ml", turn: { isVoice: true } });

  // Logo depois de enviar, o mesmo lugar vira microfone: um toque duplo não abre o ditado.
  await page.waitForTimeout(800);
  await button(page, "Ditar mensagem").click();
  await voice(page, "ouve", "bebi 900 ml");
  await button(page, "Cancelar ditado").click();
  await expect(field(page)).toHaveValue("");
  expect(await diary(page, "agua")).toHaveLength(1);

  // Caiu no meio: o que deu para ouvir fica no campo, para a pessoa conferir.
  await button(page, "Ditar mensagem").click();
  await voice(page, "ouve", "bebi 200");
  await voice(page, "erra", "network");
  await expect(page.getByText(VOICE_ERROR)).toBeVisible();
  await expect(field(page)).toHaveValue("bebi 200");
  expect(await diary(page, "agua")).toHaveLength(1);
});

test("as respostas em voz alta nascem desligadas e a escolha fica no aparelho", async ({ page }) => {
  await fakeVoice(page);
  await mockAgent(page);
  await page.clock.setFixedTime(at("12:31"));
  await seed(page, readyState());
  await tab(page, "Meu agente");
  const sound = button(page, "Ouvir as respostas");
  const read = () => page.evaluate(() => (window as unknown as { lidas: string[] }).lidas);
  await expect(sound).toHaveAttribute("aria-pressed", "false");
  await tell(page, "bebi 200 ml");
  expect(await read()).toEqual([]);
  await sound.click();
  await tell(page, "bebi 300 ml");
  expect(await read()).toEqual(["Anotei 300 ml de água."]);
  expect(await page.evaluate((key) => localStorage.getItem(key), SPEAK_REPLIES_KEY)).toBe("sim");
});
