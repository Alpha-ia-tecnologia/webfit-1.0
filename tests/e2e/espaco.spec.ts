import { test, expect, type Page } from "@playwright/test";
import { stateFixture } from "../fixtures";
import type { AppState } from "../../src/types";
import { SETTINGS_TAB } from "../../src/lib/copy";
import { goTab } from "./home-nav";

async function seed(page: Page, state: AppState) {
  await page.goto("/");
  await expect(
    page.getByRole("button", { name: "Personalizar alimentação", exact: true }),
  ).toBeVisible();
  await page.evaluate(async (value) => {
    await new Promise<void>((resolve, reject) => {
      const req = indexedDB.open("webfit-personal-v1", 2);
      req.onupgradeneeded = () => {
        // v2 (storage.ts): o estado e os anexos (fotos, exames) em depósitos separados.
        if (!req.result.objectStoreNames.contains("state")) req.result.createObjectStore("state");
        if (!req.result.objectStoreNames.contains("files")) req.result.createObjectStore("files");
      };
      req.onerror = () => reject(req.error);
      req.onsuccess = () => {
        const db = req.result;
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
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Olá, Pessoa.", exact: true }),
  ).toBeVisible();
  await goTab(page, "Meu espaço");
}

test("meu espaço: identidade, metas visuais, backup lembrado e restauração comparada", async ({
  page,
}) => {
  const state = stateFixture();
  await seed(page, state);
  await expect(
    page.getByRole("heading", { name: "Pessoa Teste", exact: true }),
  ).toBeVisible();
  const goals = page.getByRole("region", { name: "Suas metas" });
  await expect(goals).toContainText("kcal por dia");
  await expect(goals.getByRole("slider")).toHaveCount(3);
  await goals.getByRole("button", { name: "Como calculamos?", exact: true }).click();
  const how = page.getByRole("dialog", { name: "Como calculamos?" });
  await expect(how.getByText("Definida por você", { exact: true })).toBeVisible();
  await expect(how.locator(".goal-ruler")).toContainText("Basal");
  await expect(how.locator(".goal-ruler")).toContainText("Gasto");
  await page.keyboard.press("Escape");

  await page
    .getByRole("button", { name: SETTINGS_TAB.ariaLabel, exact: true })
    .click();
  await expect(page.getByText("Nenhum backup exportado ainda")).toBeVisible();
  const download = page.waitForEvent("download");
  await page
    .getByRole("button", { name: "Exportar meus dados", exact: true })
    .click();
  await download;
  await expect(page.getByText("Último backup: hoje")).toBeVisible();

  await page.getByLabel("Arquivo de backup WebFit").setInputFiles({
    name: "backup.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(state)),
  });
  await expect(
    page.getByRole("heading", { name: "Conferir backup" }),
  ).toBeVisible();
  await expect(page.getByRole("row", { name: /Medições/ })).toBeVisible();
  await page.getByRole("button", { name: "Cancelar", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);

  await page.setViewportSize({ width: 360, height: 780 });
  const back = page.getByRole("button", { name: "Voltar para Meu espaço", exact: true });
  for (const part of [null, "Exames e consultas", SETTINGS_TAB.ariaLabel]) {
    // Voltar leva à frente da tela, com o foco no atalho que abriu a parte.
    if (await back.count()) await back.click();
    if (part) await page.getByRole("button", { name: part, exact: true }).click();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true);
  }
});

test("meu espaço com calorias ocultas mostra só água e gramas nas metas", async ({
  page,
}) => {
  const state = stateFixture();
  state.profile = { ...state.profile!, hideCalories: true };
  await seed(page, state);
  const goals = page.getByRole("region", { name: "Suas metas" });
  await expect(page.getByRole("slider", { name: "Meta de água" })).toBeVisible();
  await expect(goals).toContainText(/\d+ g/);
  await expect(goals).not.toContainText(/kcal|%/);
  await expect(goals.getByRole("slider").first()).toHaveAttribute("aria-valuetext", /gramas/);
  await goals.getByRole("button", { name: "Como calculamos?", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Como calculamos?" })).not.toContainText(/\d\s*kcal|%/);
});

test("digitar num formulário em modal mantém o foco no campo (letra a letra)", async ({
  page,
}) => {
  await seed(page, stateFixture());
  await page
    .getByRole("button", { name: "Exames e consultas", exact: true })
    .click();
  await page.getByRole("button", { name: "Registrar consulta" }).click();
  const field = page.getByLabel("Nome do profissional");
  await field.click();
  await page.keyboard.type("Dra. Ana", { delay: 20 });
  await expect(field).toHaveValue("Dra. Ana");
  await expect(field).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
});
