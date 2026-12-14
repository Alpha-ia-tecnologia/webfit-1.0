import { test, expect, type Page, type Request } from "@playwright/test";
import { stateFixture } from "../fixtures";
import { SETTINGS_TAB } from "../../src/lib/copy";
import { SERVER_SYNC_COPY } from "../../src/lib/server-sync";
import type { AppState } from "../../src/types";
import { goTab } from "./home-nav";

/**
 * Cópia no servidor (PostgreSQL) em Meu espaço › Ajustes: ligar, enviar, conflito, restaurar do servidor e
 * excluir tudo junto com a cópia. /api/status e /api/sync* são simulados (o banco real é coberto por
 * tests/state-sync.integration.ts).
 */

const TOKEN = "copia-e2e-token";
const SWITCH = "Guardar uma cópia no servidor";
const SYNC_ROUTE = /\/api\/sync(\/|\?|$)/;
type SyncCall = { method: string; path: string; search: string; token: string | null; body: AppState | null };
type SyncServer = {
  /** Revisão guardada no servidor (null: sem cópia). Os envios aceitos a avançam; o teste pode mudá-la. */
  revision?: number | null;
  /** updatedAt do estado guardado (padrão: o da `copy`). */
  updatedAt?: string | null;
  /** Estado devolvido por GET /api/sync/state. */
  copy?: AppState | null;
  deleteStatus?: number;
};

async function mockStatus(page: Page, { sync = true }: { sync?: boolean } = {}) {
  await page.route("**/api/status", (route) => route.fulfill({ json: { ready: false, token: TOKEN, sync } }));
}

/**
 * Simula /api/sync como server/db/state-repo.ts: a revisão é do servidor (+1 a cada envio aceito) e o envio só
 * grava se `base` ainda for a revisão guardada (ou com force, ou sem cópia). Guarda cada pedido (método,
 * caminho, token e corpo). `server` é o estado do servidor: o teste o muda para simular outro aparelho.
 */
async function mockSync(page: Page, server: SyncServer = {}) {
  const calls: SyncCall[] = [];
  server.revision ??= null;
  server.updatedAt ??= server.copy?.updatedAt ?? null;
  await page.route(SYNC_ROUTE, (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const raw = request.postData();
    const body = raw ? (JSON.parse(raw) as AppState) : null;
    calls.push({
      method: request.method(),
      path: url.pathname,
      search: url.search,
      token: request.headers()["x-webfit-token"] ?? null,
      body,
    });
    if (url.pathname === "/api/sync/status")
      return route.fulfill({ json: { configured: true, revision: server.revision, updatedAt: server.updatedAt } });
    if (url.pathname === "/api/sync/state")
      return server.copy
        ? route.fulfill({ json: { state: server.copy } })
        : route.fulfill({ status: 404, json: { error: "sem cópia" } });
    if (request.method() === "DELETE") return route.fulfill({ status: server.deleteStatus ?? 200, json: { deleted: true } });
    const force = url.searchParams.get("force") === "1";
    const rawBase = url.searchParams.get("base") ?? "";
    const base = /^\d{1,9}$/.test(rawBase) ? Number(rawBase) : null;
    if (body && (force || server.revision === null || server.revision === base)) {
      server.revision = (server.revision ?? 0) + 1;
      server.updatedAt = body.updatedAt;
      return route.fulfill({ json: { revision: server.revision } });
    }
    return route.fulfill({
      status: 409,
      json: { error: "conflito", serverRevision: server.revision, serverUpdatedAt: server.updatedAt },
    });
  });
  return calls;
}

async function putState(page: Page, state: AppState) {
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
}

async function savedState(page: Page): Promise<AppState> {
  return page.evaluate(
    () =>
      new Promise<AppState>((resolve, reject) => {
        const req = indexedDB.open("webfit-personal-v1", 2);
        req.onerror = () => reject(req.error);
        req.onsuccess = () => {
          const get = req.result.transaction("state").objectStore("state").get("current");
          get.onsuccess = () => {
            req.result.close();
            resolve(get.result as AppState);
          };
          get.onerror = () => reject(get.error);
        };
      }),
  );
}

/** Grava o estado, recarrega e abre Meu espaço › Ajustes. */
async function openSettings(page: Page, state: AppState) {
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Personalizar alimentação", exact: true })).toBeVisible();
  await putState(page, state);
  await reopenSettings(page);
}

/** Recarrega a página (como abrir o app de novo) e volta a Meu espaço › Ajustes. */
async function reopenSettings(page: Page) {
  await page.reload();
  await expect(page.getByRole("heading", { name: "Olá, Pessoa.", exact: true })).toBeVisible();
  await goTab(page, "Meu espaço");
  await page.getByRole("button", { name: SETTINGS_TAB.ariaLabel, exact: true }).click();
  await expect(page.getByRole("heading", { name: SERVER_SYNC_COPY.title, exact: true })).toBeVisible();
}

const syncCard = (page: Page) => page.locator(".sync-card");
const isPut = (request: Request) => request.url().includes("/api/sync") && request.method() === "PUT";

test("desligada por padrão; ao ligar, envia o estado com o token e mostra o código de restauração", async ({ page }) => {
  const state = stateFixture();
  await mockStatus(page);
  const calls = await mockSync(page);
  await openSettings(page, state);
  const toggle = page.getByRole("switch", { name: SWITCH });
  await expect(toggle).not.toBeChecked();
  await expect(syncCard(page).getByRole("status")).toHaveText("Desligada");
  await expect(page.getByText("Tudo fica neste navegador: sem conta, sem nuvem.")).toBeVisible();
  expect(calls).toEqual([]);

  const put = page.waitForRequest(isPut, { timeout: 15_000 });
  await toggle.check();
  await put;
  await expect(syncCard(page).getByRole("status")).toHaveText(/^Atualizada às \d{2}:\d{2}$/);
  const sent = calls.find((call) => call.method === "PUT")!;
  expect(sent.token).toBe(TOKEN);
  expect(sent.body?.userId).toBe(state.userId);
  expect(sent.body?.serverSync).toBe(true);
  await expect(syncCard(page).locator("code")).toHaveText(state.userId);
  await expect(page.getByText(/numa cópia no banco de dados do servidor/)).toBeVisible();
  await expect(page.getByText(/Remove tudo deste navegador e a cópia no servidor\./)).toBeVisible();
  expect((await savedState(page)).serverSync).toBe(true);
});

test("servidor sem banco: o interruptor fica indisponível e nada é enviado", async ({ page }) => {
  await mockStatus(page, { sync: false });
  const calls = await mockSync(page);
  await openSettings(page, stateFixture());
  await expect(page.getByRole("switch", { name: SWITCH })).toBeDisabled();
  await expect(syncCard(page).getByText(SERVER_SYNC_COPY.unavailable)).toBeVisible();
  await expect(syncCard(page).getByRole("button", { name: SERVER_SYNC_COPY.restore })).toHaveCount(0);
  expect(calls).toEqual([]);
});

test("conflito: servidor mais novo não é sobrescrito; restaurar dele traz a cópia e a reenvia por cima", async ({
  page,
}) => {
  const local = { ...stateFixture(), serverSync: true, revision: 3 };
  const remote: AppState = {
    ...local,
    revision: 9,
    // Outro conteúdo, gravado depois: o mesmo updatedAt valeria como a mesma cópia.
    updatedAt: "2026-11-23T18:00:00.000Z",
    profile: local.profile ? { ...local.profile, name: "Pessoa Remota", consentAi: true } : null,
  };
  await mockStatus(page);
  const calls = await mockSync(page, { revision: 9, copy: remote });
  await openSettings(page, local);
  await expect(syncCard(page).getByRole("status")).toHaveText("Servidor mais novo");
  await expect(syncCard(page).getByRole("alert")).toContainText(SERVER_SYNC_COPY.conflict);
  expect(calls.filter((call) => call.method === "PUT")).toEqual([]);

  await syncCard(page).getByRole("alert").getByRole("button", { name: SERVER_SYNC_COPY.restore }).click();
  const dialog = page.getByRole("dialog", { name: SERVER_SYNC_COPY.restore });
  await expect(dialog.getByRole("textbox", { name: SERVER_SYNC_COPY.codeLabel })).toHaveValue(local.userId);
  const forced = page.waitForRequest((request) => isPut(request) && request.url().includes("force=1"));
  await dialog.getByRole("button", { name: "Substituir dados e restaurar" }).click();
  await expect(page.getByText(SERVER_SYNC_COPY.restored)).toBeVisible();
  await forced;
  const saved = await savedState(page);
  expect(saved.profile?.name).toBe("Pessoa Remota");
  // Como no backup em arquivo: a IA volta desligada e o aparelho mantém o próprio código.
  expect(saved.profile?.consentAi).toBe(false);
  expect(saved.userId).toBe(local.userId);
});

test("outro aparelho da conta enviou depois: ao abrir, conflito em vez de sobrescrever; 'Enviar a deste aparelho' grava por cima", async ({
  page,
}) => {
  // Este aparelho tem mais gravações (revisão 7) que a cópia do servidor terá: pela regra antiga (comparar a
  // revisão do aparelho com a do servidor), ele enviaria por cima do outro aparelho sem perguntar.
  const state = { ...stateFixture(), revision: 7 };
  const server: SyncServer = {};
  await mockStatus(page);
  const calls = await mockSync(page, server);
  await openSettings(page, state);
  const put = page.waitForRequest(isPut, { timeout: 15_000 });
  await page.getByRole("switch", { name: SWITCH }).check();
  await put;
  await expect(syncCard(page).getByRole("status")).toHaveText(/^Atualizada às \d{2}:\d{2}$/);
  // Primeiro envio deste aparelho: sem base, cria a cópia na revisão 1 do servidor.
  expect(calls.find((call) => call.method === "PUT")?.search).toBe("");
  expect(server.revision).toBe(1);

  // Outro aparelho da mesma conta envia a versão dele.
  server.revision = 2;
  server.updatedAt = "2026-11-23T18:00:00.000Z";
  await reopenSettings(page);
  await expect(syncCard(page).getByRole("status")).toHaveText("Servidor mais novo");
  await expect(syncCard(page).getByRole("alert")).toContainText(SERVER_SYNC_COPY.conflict);
  expect(calls.filter((call) => call.method === "PUT")).toHaveLength(1);
  expect(server.revision).toBe(2);

  // A pessoa escolhe a deste aparelho: envia com force a partir da base (revisão 1) e a cópia vai à 3.
  const forced = page.waitForRequest((request) => isPut(request) && request.url().includes("force=1"));
  await syncCard(page).getByRole("alert").getByRole("button", { name: SERVER_SYNC_COPY.sendMine }).click();
  expect(new URL((await forced).url()).searchParams.get("base")).toBe("1");
  await expect(syncCard(page).getByRole("status")).toHaveText(/^Atualizada às \d{2}:\d{2}$/);
  expect(server.revision).toBe(3);
});

test("código inválido ou sem cópia: avisa e não muda nada", async ({ page }) => {
  const state = stateFixture();
  await mockStatus(page);
  await mockSync(page, { copy: null });
  await openSettings(page, state);
  await syncCard(page).getByRole("button", { name: SERVER_SYNC_COPY.restore }).click();
  const dialog = page.getByRole("dialog", { name: SERVER_SYNC_COPY.restore });
  const code = dialog.getByRole("textbox", { name: SERVER_SYNC_COPY.codeLabel });
  await code.fill("1234");
  await dialog.getByRole("button", { name: "Substituir dados e restaurar" }).click();
  await expect(page.getByText(SERVER_SYNC_COPY.invalidCode)).toBeVisible();
  await code.fill(crypto.randomUUID());
  await dialog.getByRole("button", { name: "Substituir dados e restaurar" }).click();
  await expect(page.getByText(SERVER_SYNC_COPY.notFound)).toBeVisible();
  expect((await savedState(page)).revision).toBe(state.revision);
});

test("excluir tudo apaga antes a cópia no servidor; se ela não sai, nada é excluído", async ({ page }) => {
  const state = { ...stateFixture(), serverSync: true };
  await mockStatus(page);
  const failing = await mockSync(page, { revision: state.revision, deleteStatus: 503 });
  await openSettings(page, state);
  await page.getByRole("button", { name: "Excluir todos os meus dados" }).click();
  const dialog = page.getByRole("dialog", { name: "Excluir todos os dados locais" });
  await expect(dialog).toContainText("e também a cópia no servidor");
  await dialog.getByRole("textbox").fill("EXCLUIR");
  await dialog.getByRole("button", { name: "Excluir e recomeçar" }).click();
  await expect(page.getByText(SERVER_SYNC_COPY.deleteFailed)).toBeVisible();
  expect(failing.some((call) => call.method === "DELETE" && call.search === `?userId=${state.userId}`)).toBe(true);
  expect((await savedState(page)).profile).not.toBeNull();

  await page.unroute(SYNC_ROUTE);
  const calls = await mockSync(page, { revision: state.revision });
  await dialog.getByRole("button", { name: "Excluir e recomeçar" }).click();
  await expect(page.getByText("Dados locais excluídos.")).toBeVisible();
  expect(calls.filter((call) => call.method === "DELETE")).toHaveLength(1);
});
