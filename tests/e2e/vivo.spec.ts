import { test, expect, type Page } from "@playwright/test";
import { createDietPlan } from "../../src/lib/diet";
import type { DietMeal, DietPlanV2 } from "../../src/lib/diet-plan";
import { localDate } from "../../src/lib/domain";
import type { AppState, Profile } from "../../src/types";
import { stateFixture } from "../fixtures";
import { DIET_PLAN_V2, DIET_REPLY } from "../structured-fixtures";
import { goTab } from "./home-nav";

/**
 * O agente ao longo do dia: o balão do Hoje pensa, digita a fala do momento com o cardápio do plano, espera a resposta
 * de um toque e comenta o que foi registrado. Em outra tela, só sai com um passo na hora.
 */

const at = (time: string) => new Date(`${localDate()}T${time}:00`);
const item = (alimento: string, gramas: number) => ({ alimento, medidaCaseira: "1 porção", gramas, trocas: [] });

const meal = (slot: DietMeal["slot"], horario: string, itens: DietMeal["itens"]): DietMeal => ({ slot, horario, itens });
const PLAN: DietPlanV2 = {
  ...DIET_PLAN_V2,
  refeicoes: [
    meal("cafe_da_manha", "07:30", [item("Pão francês", 50), item("Ovo de galinha cozido", 100)]),
    meal("almoco", "12:30", [item("Arroz branco cozido", 150), item("Feijão carioca cozido", 100), item("Peito de frango grelhado", 120)]),
    meal("jantar", "19:30", [item("Batata cozida", 150), item("Peito de frango grelhado", 120)]),
  ],
};

function planState(changes: Partial<Profile> = {}): AppState {
  const state = stateFixture();
  const profile = { ...state.profile!, manualWater: 2000, ...changes } as Profile;
  return {
    ...state,
    profile,
    habits: [],
    goalHistory: [{ date: localDate(), profile }],
    diary: [
      { id: "agua", userId: state.userId, date: localDate(), time: "11:50", type: "agua", title: "Água", description: "", amountMl: 1500, createdAt: at("11:50").toISOString(), updatedAt: at("11:50").toISOString() },
    ],
    dietPlan: { ...createDietPlan({ ...DIET_REPLY, structured: { kind: "diet", plan: PLAN } }, profile), createdAt: at("06:00").toISOString() },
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
  await page.reload();
  await expect(page.getByRole("heading", { name: "Olá, Pessoa.", exact: true })).toBeAttached();
}

/** O balão da mesa: com a comida esperando no prato, ele faz a pergunta dela; sem isso, conta o assunto da hora. */
const talk = (page: Page) => page.locator("#table-say, #next-step-title").first();

test("o balão digita a pergunta da hora; “Comi isso” anota a refeição do plano e o agente comenta", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.clock.setFixedTime(at("12:50"));
  await seed(page, planState());
  const balloon = talk(page);
  // Primeiro os três pontos, depois a frase. A comida do plano já espera no prato, apagada.
  await expect(balloon).toHaveAttribute("data-phase", /dots|typing/);
  await expect(page.getByRole("group", { name: "Almoço no prato" }).locator("[aria-pressed]")).toHaveCount(3);
  await expect(balloon).toHaveAttribute("data-phase", "done");
  await expect(balloon).toContainText("almoço");
  await page.getByRole("button", { name: "Comi isso", exact: true }).click();
  await expect(balloon).toContainText(/^Anotado: \d+ g de proteína\./);
  await expect(page.getByRole("group", { name: "O que foi registrado hoje" }).getByRole("button", { name: /^Almoço/ })).toBeVisible();
  // Passados alguns segundos, o assunto é outro.
  await expect(balloon).not.toContainText("Anotado", { timeout: 8000 });
  await expect(balloon).not.toContainText("almoço?");
});

test("“reduzir movimento”: a frase já aparece inteira, com as respostas", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.clock.setFixedTime(at("12:50"));
  await seed(page, planState());
  await expect(talk(page)).toHaveAttribute("data-phase", "done", { timeout: 1000 });
  await expect(page.getByRole("button", { name: "Comi isso", exact: true })).toBeVisible();
});

test("gestação: o comentário do registro não traz números", async ({ page }) => {
  await page.clock.setFixedTime(at("12:50"));
  await seed(page, planState({ pregnancy: "gestacao" }));
  await page.getByRole("button", { name: "Comi isso", exact: true }).click();
  await expect(talk(page)).toHaveText("Anotado. Bom apetite!");
});

test("em outra tela, o balão sai do ícone do agente na hora da refeição e leva ao Hoje", async ({ page }) => {
  await page.clock.install({ time: at("10:20") });
  await seed(page, planState());
  await goTab(page, "Evolução");
  await page.clock.runFor(5000);
  await expect(page.getByTestId("guide-peek")).toHaveCount(0);
  await page.clock.fastForward("02:30:00");
  await page.clock.runFor(35_000);
  const peek = page.getByTestId("guide-peek");
  if (!(await peek.count())) await page.clock.runFor(2000);
  await expect(peek).toContainText("Como foi o seu almoço?");
  await peek.getByRole("button", { name: "Como foi o seu almoço?" }).click();
  await expect(page.getByRole("heading", { name: "Olá, Pessoa.", exact: true })).toBeAttached();
  await expect(peek).toHaveCount(0);
});

test("dieta: tocar numa refeição da barra mostra as calorias e a proteína dela", async ({ page }) => {
  await page.clock.setFixedTime(at("12:50"));
  await seed(page, planState());
  await page.getByRole("button", { name: /dieta/i }).first().click();
  const bar = page.getByTestId("plan-energy-bar");
  const lunch = bar.getByRole("button", { name: /^Almoço: \d+ kcal, \d+ g de proteína$/ });
  await expect(page.locator(".plan-day-kcal")).toContainText("meta do dia");
  await lunch.click();
  await expect(lunch).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(".plan-day-kcal")).toContainText(/almoço, \d+ g de proteína/);
  await lunch.click();
  await expect(page.locator(".plan-day-kcal")).toContainText("meta do dia");
});

test("sem lugar vazio no celular: a fala encosta no cabeçalho e a barra, no fim da tela", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.clock.setFixedTime(at("12:50"));
  await seed(page, planState());
  const box = async (selector: string) => (await page.locator(selector).first().boundingBox())!;
  const header = await box(".app-header");
  const say = await box(".one-say");
  expect(say.y - (header.y + header.height)).toBeLessThanOrEqual(24);
  const stage = await box(".one-stage");
  expect(stage.y - (say.y + say.height)).toBeLessThanOrEqual(24);
  const dock = await box(".dock");
  expect(dock.y - (stage.y + stage.height)).toBeLessThanOrEqual(24);
  expect(844 - (dock.y + dock.height)).toBeLessThanOrEqual(40);
});
