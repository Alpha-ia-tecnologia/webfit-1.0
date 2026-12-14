// Verificação do lote "acabamento B" (espelho do sistema visual do web no app) no export web, a 390 px:
// aviso v2 (mini anel na água, nunca em refeições; vermelho só na falha ao gravar),
// estados vazios ilustrados (Diário, Combinados, refeições), esqueleto de abertura, validade da Despensa
// (pílula curta de ok e perto do fim, vencido sem pílula e com o texto completo; laranja "warn" e nunca
// vermelho, desde a Onda 2 · Lote 7), campo de busca único ("Limpar busca"), o miolo do prato inteiro dentro
// do anel, o desenho de cada aba do prato, alvos de toque de 44 px sem hitSlop e nenhuma celebração
// ao excluir um combinado pendente. Fotografa as telas na pasta indicada.
// Uso (na pasta mobile):
//   node node_modules/expo/bin/cli export --platform web --output-dir dist/acab-b
//   node --import tsx scripts/acab-b-check.mjs dist/acab-b [pasta-das-fotos]
import { createServer } from "node:http";
import { readFileSync, existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { chromium, expect as baseExpect } from "@playwright/test";
import { arcDash } from "../../src/lib/charts.ts";
import { localDate, mealTotals, shiftDate } from "../../src/lib/domain.ts";
import { expiryStatus } from "../../src/lib/pantry.ts";
import { expiryPill } from "../../src/lib/pantry-view.ts";
import { domainTone, mesa, palette, semantic } from "../../src/design/tokens.ts";
import { diarySchema } from "../../src/types.ts";
import { stateFixture } from "../../tests/fixtures.ts";
import { closeRest, goTab, openQuick, openRest } from "./home-nav.mjs";

const target = path.resolve(process.argv[2] ?? "dist/acab-b");
const shots = path.resolve(process.argv[3] ?? path.join(target, "..", "acab-b-shots"));
mkdirSync(shots, { recursive: true });
const seedsDir = mkdtempSync(path.join(os.tmpdir(), "acab-b-seed-"));
const PORT = 3234;
const WIDTH = 390;
const url = `http://127.0.0.1:${PORT}`;
const mime = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".css": "text/css",
  ".wasm": "application/wasm",
  ".ttf": "font/ttf",
  ".png": "image/png",
  ".ico": "image/x-icon",
};
const server = createServer((req, res) => {
  res.setHeader("Cross-Origin-Opener-Policy", "same-origin");
  res.setHeader("Cross-Origin-Embedder-Policy", "require-corp");
  if (req.url === "/__blank") {
    res.setHeader("Content-Type", "text/html");
    res.end("<!doctype html><title>Test setup</title>");
    return;
  }
  let file = path.resolve(target, "." + decodeURIComponent(req.url.split("?")[0]));
  if (!file.startsWith(target + path.sep) || !existsSync(file)) file = path.join(target, "index.html");
  try {
    res.setHeader("Content-Type", mime[path.extname(file)] ?? "application/octet-stream");
    res.end(readFileSync(file));
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise((resolve) => server.listen(PORT, "127.0.0.1", resolve));
const expect = baseExpect.configure({ timeout: 15000 });
const browser = await chromium.launch({ channel: "chrome" });
const today = localDate();
const taco = JSON.parse(readFileSync(new URL("../../src/data/foods.json", import.meta.url), "utf8"));
const food = (name) => {
  const found = taco.find((f) => f.name === name);
  if (!found) throw Error(`sem ${name} na TACO`);
  return found;
};
const ARROZ = food("Arroz, integral, cozido");
const FEIJAO = food("Feijão, carioca, cozido");
const PAO = food("Pão, trigo, francês");
const OVO = food("Ovo, de galinha, inteiro, cozido/10minutos");

function entry(fields) {
  return diarySchema.parse({
    userId: "local",
    createdAt: `${fields.date}T${fields.time}:00.000Z`,
    updatedAt: `${fields.date}T${fields.time}:00.000Z`,
    description: "",
    ...fields,
  });
}
const meal = (id, time, category, items) =>
  entry({ id, date: today, time, type: "refeicao", title: category, categoryTag: category, items, ...mealTotals(items) });
const water = (id, time, amountMl) => entry({ id, date: today, time, type: "agua", title: "Água", amountMl });
const habit = (id, title, done) => ({
  id,
  title,
  timeOfDay: "13:00",
  createdDate: shiftDate(today, -10),
  completedDates: done ? [today] : [],
});
const WALK = "Caminhar depois do almoço";
const TEA = "Tomar um chá à noite";

/** Café e almoço hoje, 750 ml de água e os combinados pedidos (um pendente, por padrão). */
function baseState({ habits = [habit("h1", WALK, false)], diary = true, extra = {} } = {}) {
  const state = stateFixture();
  const entries = diary
    ? [
        meal("cafe", "07:30", "Café da manhã", [
          { food: PAO, grams: 50 },
          { food: OVO, grams: 50 },
        ]),
        meal("almoco", "12:00", "Almoço", [
          { food: ARROZ, grams: 100 },
          { food: FEIJAO, grams: 100 },
        ]),
        water("agua-1", "08:00", 250),
        water("agua-2", "09:00", 500),
      ].map((e) => ({ ...e, userId: state.userId }))
    : [];
  return { ...state, diary: entries, habits, ...extra };
}

let passed = 0;
let failed = 0;
async function check(name, fn) {
  try {
    await fn();
    passed++;
    console.log(`PASS: ${name}`);
  } catch (error) {
    failed++;
    console.log(`FAIL: ${name}\n  ${String(error?.message ?? error).split("\n").slice(0, 6).join("\n  ")}`);
  }
}

/** Grava `bytes` no arquivo SQLite do expo-sqlite (OPFS), mantendo o cabeçalho de 4 KB. */
async function writeSqlite(page, bytes) {
  await page.evaluate(async (data) => {
    const dir = await (await navigator.storage.getDirectory()).getDirectoryHandle("expo-sqlite");
    for await (const handle of dir.values()) {
      if (handle.kind !== "file") continue;
      const content = new Uint8Array(await (await handle.getFile()).arrayBuffer());
      if (!new TextDecoder().decode(content.slice(0, 512)).split("\0")[0].endsWith("/ExpoSQLiteStorage")) continue;
      const writer = await handle.createWritable();
      const next = new Uint8Array(4096 + data.length);
      next.set(content.slice(0, 4096));
      next.set(data, 4096);
      await writer.write(next);
      await writer.close();
      return;
    }
    throw Error("Arquivo SQLite de teste não encontrado");
  }, bytes);
}

const hojeReady = (page) => page.getByTestId("one-stage");
const diaryReady = (page) => page.getByRole("heading", { name: "Diário", exact: true });

let seeds = 0;
/**
 * Abre o app com o estado gravado no SQLite do navegador e vai para a rota pedida. `beforeRoute` roda
 * depois da semente e antes da navegação final (ex.: atrasar o banco para ver o esqueleto).
 */
async function open(state, { route = "/", ready, beforeRoute } = {}) {
  const seedFile = path.join(seedsDir, `seed-${++seeds}.sqlite`);
  const db = new DatabaseSync(seedFile);
  db.exec("DROP TABLE IF EXISTS storage; CREATE TABLE storage (key TEXT PRIMARY KEY NOT NULL, value TEXT); PRAGMA user_version=1;");
  db.prepare("INSERT INTO storage VALUES (?, ?)").run("webfit-personal-v1", JSON.stringify(state));
  db.close();
  // 2x: as fotos servem para julgar detalhes pequenos (anel do aviso, desenhos dos estados vazios).
  const context = await browser.newContext({ viewport: { width: WIDTH, height: 844 }, deviceScaleFactor: 2 });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error" && !/Failed to load resource/.test(message.text())) errors.push(message.text());
  });
  await page.route("**/api/**", (r) => r.abort("connectionrefused"));
  await page.goto(url);
  await expect(page.getByRole("button", { name: "Personalizar alimentação", exact: true })).toBeVisible({ timeout: 30000 });
  await page.goto(url + "/__blank");
  await writeSqlite(page, [...readFileSync(seedFile)]);
  if (beforeRoute) await beforeRoute(context, page);
  await page.goto(url + route);
  if (ready !== null) await expect(ready ? ready(page) : hojeReady(page)).toBeVisible({ timeout: 30000 });
  await page.waitForTimeout(600);
  return { page, context, errors };
}

const sheetTitle = (page, title) => page.getByRole("heading", { name: title, exact: true });
const toastWith = (page, message) => page.getByText(message, { exact: true }).locator("xpath=..");
/** Aberta a folha dos combinados, "+" no fim dos círculos. */
async function openDeals(page) {
  await openRest(page);
  await page.getByRole("button", { name: "Combinados: criar ou excluir", exact: true }).click();
  await expect(page.getByLabel("Nome do combinado", { exact: true })).toBeVisible();
  await page.waitForTimeout(450);
}
const rgb = (hex) => {
  const n = parseInt(hex.slice(1), 16);
  return `rgb(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255})`;
};
async function shoot(page, file, locator) {
  // Avisos e painéis entram com esmaecimento: a foto espera a animação terminar.
  await page.waitForTimeout(450);
  if (locator) await locator.screenshot({ path: path.join(shots, file) });
  else await page.screenshot({ path: path.join(shots, file) });
}
/** Alvo de toque com pelo menos 44 × 44 px de verdade (o react-native-web ignora hitSlop). */
async function touch44(locator, name) {
  const box = await locator.boundingBox();
  if (!box) throw Error(`${name}: sem caixa`);
  if (box.width < 44 - 0.5 || box.height < 44 - 0.5) throw Error(`${name}: ${box.width.toFixed(1)}×${box.height.toFixed(1)}`);
}
/** Sem rolagem lateral: nenhum elemento visível passa da largura da tela. */
async function noSideScroll(page) {
  const problem = await page.evaluate(() => {
    const doc = document.documentElement.scrollWidth - window.innerWidth;
    if (doc > 0) return `documento ${doc}px`;
    for (const el of document.querySelectorAll("body *")) {
      const rect = el.getBoundingClientRect();
      if (!rect.width || !rect.height) continue;
      const style = getComputedStyle(el);
      if (style.visibility === "hidden" || style.opacity === "0") continue;
      if (rect.right > window.innerWidth + 1 || rect.left < -1)
        return `${el.tagName} ${(el.getAttribute("aria-label") ?? el.textContent ?? "").slice(0, 40)} ${Math.round(rect.left)}..${Math.round(rect.right)}`;
    }
    return "";
  });
  if (problem) throw Error(`rolagem lateral: ${problem}`);
}
/** Menor fonte de texto visível na página (px), ignorando o texto só para leitores de tela. */
async function smallestText(page) {
  return page.evaluate(() => {
    let min = Infinity;
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (!node.textContent?.trim()) continue;
      const el = node.parentElement;
      const rect = el?.getBoundingClientRect();
      if (!el || !rect || rect.width <= 1 || rect.height <= 1) continue;
      const style = getComputedStyle(el);
      if (style.opacity === "0" || style.visibility === "hidden" || el.closest("svg")) continue;
      min = Math.min(min, parseFloat(style.fontSize));
    }
    return min;
  });
}
/** Cor do traço do mini anel do aviso e o dasharray do arco. */
async function toastRing(toast) {
  return toast.getByTestId("toast-ring").evaluate((el) => {
    const arc = el.querySelector("path");
    return arc ? { stroke: getComputedStyle(arc).stroke, dash: arc.getAttribute("stroke-dasharray") } : null;
  });
}

// ---------- Esqueleto de abertura ----------
{
  const { page, context, errors } = await open(baseState(), {
    ready: null,
    // O banco abre num worker: atrasá-lo deixa a tela de abertura à vista por um instante.
    beforeRoute: (ctx) =>
      ctx.route(/worker-.*\.js$/, async (r) => {
        await new Promise((resolve) => setTimeout(resolve, 2500));
        await r.continue();
      }),
  });
  await check("abertura: esqueleto com três blocos e o status para o leitor de tela", async () => {
    const boot = page.getByTestId("app-skeleton");
    await expect(boot).toBeVisible({ timeout: 5000 });
    // A foto vem primeiro: o banco atrasado só segura a abertura por uns 2,5 s.
    await page.screenshot({ path: path.join(shots, "390-abertura-esqueleto.png") });
    await expect(boot).toHaveAttribute("aria-busy", "true");
    await expect(boot.getByRole("status")).toHaveText("Abrindo seu espaço…");
    // Texto só para o leitor de tela (.sr-only): 1 px e transparente, fora da vista.
    const box = await boot.getByRole("status").boundingBox();
    if (!box || box.width > 1.5 || box.height > 1.5) throw Error(`status à vista: ${JSON.stringify(box)}`);
    // Três blocos depois do logo e do status: título, número grande e linhas (ou barras), sem moldura.
    const blocks = await boot.evaluate((el) => [...el.children].filter((c) => c.getAttribute("role") !== "status" && c.children.length >= 3 && c.getBoundingClientRect().height > 60).length);
    if (blocks !== 3) throw Error(`${blocks} blocos`);
    await expect(boot).toBeVisible();
  });
  await check("abertura: o esqueleto dá lugar ao Hoje", async () => {
    await expect(hojeReady(page)).toBeVisible({ timeout: 30000 });
    await expect(page.getByTestId("app-skeleton")).toHaveCount(0);
  });
  await check("abertura: sem erros de página nem de console", async () => {
    if (errors.length) throw Error(errors.join(" | "));
  });
  await context.close();
}

// ---------- Hoje: aviso v2, anel, alvos de 44 px e celebração ----------
{
  const { page, context, errors } = await open(baseState({ habits: [habit("h1", WALK, true), habit("h2", TEA, false)] }));
  await check("copo: no Hoje o agente comenta e o \"Desfazer\" fica no fio do dia, com 44 px, sem faixa sobre a mesa", async () => {
    await page.getByTestId("day-cup").click();
    await touch44(page.getByTestId("thread-undo"), "Desfazer");
    await expect(page.getByRole("button", { name: "Fechar mensagem", exact: true })).toHaveCount(0);
    await page.getByTestId("thread-undo").click();
    await expect(page.getByTestId("thread-undo")).toHaveCount(0);
  });
  await goTab(page, "Diário");
  await check('aviso: um copo anotado no Diário mostra o mini anel azul em 50% no lugar do ícone', async () => {
    await page.getByRole("button", { name: "Adicionar 250 ml de água", exact: true }).click();
    const toast = toastWith(page, "+250 ml registrados.");
    await expect(toast).toBeVisible();
    await expect(toast).toHaveAttribute("data-testid", "toast-success");
    await expect(toast.getByRole("button", { name: "Desfazer", exact: true })).toBeVisible();
    const arc = await toastRing(toast);
    if (!arc) throw Error("sem arco no anel");
    if (arc.stroke !== rgb(mesa.waterDeep)) throw Error(`traço ${arc.stroke}`);
    if (arc.dash?.replace(/,/g, " ") !== arcDash(9, 50)) throw Error(`dasharray ${arc.dash} (esperado ${arcDash(9, 50)})`);
    const box = await toast.getByTestId("toast-ring").boundingBox();
    if (Math.round(box.width) !== 24 || Math.round(box.height) !== 24) throw Error(`anel ${box.width}×${box.height}`);
    await shoot(page, "390-aviso-agua.png", toast);
  });
  await check('aviso: "Desfazer" e "Fechar mensagem" com 44 × 44 px', async () => {
    const toast = toastWith(page, "+250 ml registrados.");
    await touch44(toast.getByRole("button", { name: "Desfazer", exact: true }), "Desfazer");
    await touch44(toast.getByRole("button", { name: "Fechar mensagem", exact: true }), "Fechar mensagem");
    await toast.getByRole("button", { name: "Fechar mensagem", exact: true }).click();
    await expect(page.getByText("+250 ml registrados.", { exact: true })).toHaveCount(0);
  });
  await goTab(page, "Hoje");
  await check("toque de 44 px: o copo, os alimentos em volta, a barra, a gaveta e as ferramentas da folha de água", async () => {
    await touch44(page.getByTestId("day-cup"), "copo");
    await touch44(page.getByTestId("orb").first(), "alimento em volta do prato");
    await touch44(page.getByTestId("day-thread").getByRole("button").first(), "ponto do fio");
    for (const button of await page.getByTestId("dock").getByRole("button").all()) await touch44(button, "barra da mesa");
    await touch44(page.getByTestId("rest-handle"), "alça da gaveta");
    await openRest(page);
    await touch44(page.getByRole("button", { name: "Combinados: criar ou excluir", exact: true }), "Combinados");
    await closeRest(page);
    await openQuick(page);
    await page.getByRole("button", { name: "Água", exact: true }).click();
    await expect(sheetTitle(page, "Registrar água")).toBeVisible();
    for (const name of [/^Data e horário: /, /^Observações$/, /^Diminuir 50 ml$/, /^Aumentar 50 ml$/])
      await touch44(page.getByRole("button", { name }), String(name));
    await sheetTitle(page, "Registrar água").locator("xpath=..").getByRole("button", { name: "Fechar", exact: true }).click();
    await expect(sheetTitle(page, "Registrar água")).toHaveCount(0);
  });
  await check('escala: "Como calculamos" com números da escala (32 px) e rótulos de 12 px, sem rolagem lateral', async () => {
    await page.getByRole("button", { name: "Minha meta", exact: true }).click();
    await page.getByRole("button", { name: "Como calculamos", exact: true }).click();
    await expect(sheetTitle(page, "Como calculamos")).toBeVisible();
    await noSideScroll(page);
    const small = await smallestText(page);
    if (small < 12) throw Error(`texto de ${small} px`);
    await shoot(page, "390-como-calculamos.png");
    await sheetTitle(page, "Como calculamos").locator("xpath=..").getByRole("button", { name: "Fechar", exact: true }).click();
    await expect(sheetTitle(page, "Como calculamos")).toHaveCount(0);
    await page.getByRole("button", { name: "Voltar à mesa", exact: true }).click();
  });
  await check('prato: "faltam", o número e "kcal" cabem inteiros dentro do anel', async () => {
    const geometry = await page.getByTestId("plate-center").evaluate((el) => {
      const texts = [...el.querySelectorAll("*")].filter((n) => n.childNodes[0]?.nodeType === 3 && n.textContent.trim());
      const arc = document.querySelector('[data-testid="day-plate"] svg circle');
      return { texts: texts.map((n) => n.getBoundingClientRect().toJSON()), ring: arc.getBoundingClientRect().toJSON() };
    });
    if (geometry.texts.length < 3) throw Error(`${geometry.texts.length} textos no miolo`);
    const radius = geometry.ring.width / 2 - 4;
    const center = { x: geometry.ring.left + geometry.ring.width / 2, y: geometry.ring.top + geometry.ring.height / 2 };
    for (const box of geometry.texts)
      for (const x of [box.left, box.right]) for (const y of [box.top, box.bottom]) {
        const distance = Math.hypot(x - center.x, y - center.y);
        if (distance > radius) throw Error(`texto a ${distance.toFixed(1)} px do centro (anel: ${radius.toFixed(1)})`);
      }
  });
  await check("celebração: excluir o combinado pendente fecha o dia sem brilho", async () => {
    await openDeals(page);
    await page.getByRole("button", { name: `Excluir combinado ${TEA}`, exact: true }).click();
    await expect(page.getByRole("button", { name: `Excluir combinado ${TEA}`, exact: true })).toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(page.getByLabel("Nome do combinado", { exact: true })).toHaveCount(0);
    await expect(page.getByTestId("deals").getByTestId("celebration-glow")).toHaveCount(0);
    await closeRest(page);
  });
  await check("celebração: desfazer e marcar o combinado acende o brilho (controle)", async () => {
    await toastWith(page, "Combinado excluído.").getByRole("button", { name: "Desfazer", exact: true }).click();
    await openRest(page);
    const habit = page.getByRole("checkbox", { name: new RegExp(`^${TEA}, `) });
    await expect(habit).toHaveAttribute("aria-checked", "false");
    await habit.click();
    await expect(page.getByTestId("deals").getByTestId("celebration-glow")).toHaveCount(1);
  });
  await check("Hoje: sem erros de página nem de console", async () => {
    if (errors.length) throw Error(errors.join(" | "));
  });
  await context.close();
}

// ---------- Refeição: aviso sem anel (seria uma pista de calorias) ----------
{
  const { page, context, errors } = await open(baseState(), { route: "/diario", ready: diaryReady });
  await check('aviso: "Repetir agora" de uma refeição mostra o ícone, nunca o anel', async () => {
    await page.getByTestId("diary-entry-cafe").getByRole("button", { name: /^Café da manhã, 07:30, / }).click();
    await page.getByRole("button", { name: /^Repetir agora/ }).click();
    const message = page.getByText(/^Refeição registrada: .+, hoje às \d{2}:\d{2}\.$/);
    await expect(message).toBeVisible();
    const toast = message.locator("xpath=..");
    await expect(toast).toHaveAttribute("data-testid", "toast-success");
    await expect(toast.getByTestId("toast-ring")).toHaveCount(0);
    await expect(toast.locator("svg")).toHaveCount(2); // ícone de sucesso e o X de fechar
    await shoot(page, "390-aviso-refeicao.png", toast);
  });
  await check('busca: SearchField com lupa; "Limpar busca" (44 px) esvazia e devolve o foco', async () => {
    await page.getByRole("button", { name: "Buscar no diário", exact: true }).click();
    const field = page.getByLabel("Buscar em todo o diário", { exact: true });
    await expect(field).toBeFocused();
    await expect(page.getByRole("button", { name: "Limpar busca", exact: true })).toHaveCount(0);
    await field.fill("arroz");
    const clear = page.getByRole("button", { name: "Limpar busca", exact: true });
    await expect(clear).toBeVisible();
    await touch44(clear, "Limpar busca");
    await shoot(page, "390-busca-diario.png");
    await clear.click();
    await expect(field).toHaveValue("");
    await expect(field).toBeFocused();
    await expect(clear).toHaveCount(0);
  });
  await check("Diário: sem erros de página nem de console", async () => {
    if (errors.length) throw Error(errors.join(" | "));
  });
  await context.close();
}

// ---------- Falha ao gravar: aviso vermelho (rose-800) ----------
{
  const hundred = Array.from({ length: 100 }, (_, i) => habit(`hh${i}`, `Combinado ${i + 1}`, false));
  const { page, context, errors } = await open(baseState({ habits: hundred }));
  await check("aviso de erro: gravar além do limite mostra o aviso rose-800 com alerta", async () => {
    await openDeals(page);
    await page.getByLabel("Nome do combinado", { exact: true }).fill("Alongar pela manhã");
    await page.getByRole("button", { name: "Salvar combinado", exact: true }).click();
    const toast = page.getByTestId("toast-error");
    await expect(toast).toBeVisible();
    await expect(toast).toHaveAttribute("role", "alert");
    // O erro do esquema não vira JSON na tela: a frase é a genérica.
    await expect(toast).toContainText("Não foi possível salvar.");
    const background = await toast.evaluate((el) => getComputedStyle(el).backgroundColor);
    if (background !== rgb(palette.rose800)) throw Error(`fundo ${background}`);
    await expect(toast.getByTestId("toast-ring")).toHaveCount(0);
    await shoot(page, "390-aviso-erro.png", toast);
  });
  await check("falha: sem erros de página", async () => {
    // O console pode registrar o erro de validação; a página não pode quebrar.
    const pageErrors = errors.filter((e) => !/stateSchema|ZodError|too_big|Too big/i.test(e));
    if (pageErrors.length) throw Error(pageErrors.join(" | "));
  });
  await context.close();
}

// ---------- Estados vazios ilustrados ----------
{
  const { page, context, errors } = await open(baseState({ habits: [], diary: false }));
  await check("vazio: sem combinados, três sugestões com o desenho; um toque já combina", async () => {
    await openRest(page);
    const ideas = page.getByRole("button", { name: /^Combinar: .+, às \d{2}:\d{2}$/ });
    await expect(ideas).toHaveCount(3);
    for (const idea of await ideas.all()) await expect(idea.locator("svg").first()).toBeVisible();
    await shoot(page, "390-vazio-combinados.png", page.getByTestId("deals"));
    const title = /^Combinar: (.+), às/.exec(await ideas.first().getAttribute("aria-label"))[1];
    await ideas.first().click();
    await expect(page.getByRole("checkbox", { name: new RegExp(`^${title}, `) })).toBeVisible();
  });
  await check("vazio: Hoje sem erros de página nem de console", async () => {
    if (errors.length) throw Error(errors.join(" | "));
  });
  await context.close();
}
{
  const { page, context, errors } = await open(baseState({ habits: [], diary: false }), { route: "/diario", ready: diaryReady });
  await check("vazio: dia sem registros no Diário com a frase e as refeições por registrar", async () => {
    await expect(page.getByText("Nada registrado neste dia", { exact: true })).toBeVisible();
    for (const name of ["Adicionar café da manhã", "Adicionar almoço", "Adicionar jantar"])
      await expect(page.getByRole("button", { name, exact: true })).toBeVisible();
    await shoot(page, "390-vazio-diario.png");
  });
  await check("vazio: Diário sem erros de página nem de console", async () => {
    if (errors.length) throw Error(errors.join(" | "));
  });
  await context.close();
}

// ---------- Seringa e dose: escala tipográfica (antes 9–11,5 px) ----------
{
  const pen = { weightLossPen: "sim", weightLossPenName: "Semaglutida", weightLossPenDose: "0,5 mg", weightLossPenPerMonth: 4 };
  const state = baseState();
  const { page, context, errors } = await open({ ...state, profile: { ...state.profile, ...pen } }, {
    route: "/injecao",
    ready: (p) => p.getByTestId("injection-body-map"),
  });
  await check("escala: Seringa e dose sem texto abaixo de 12 px nem rolagem lateral", async () => {
    await noSideScroll(page);
    const small = await smallestText(page);
    if (small < 12) throw Error(`texto de ${small} px`);
    await shoot(page, "390-seringa-topo.png");
    await page.getByTestId("injection-body-map").scrollIntoViewIfNeeded();
    await noSideScroll(page);
    await shoot(page, "390-seringa-local.png");
  });
  await check("Seringa e dose: sem erros de página nem de console", async () => {
    if (errors.length) throw Error(errors.join(" | "));
  });
  await context.close();
}

// ---------- Despensa: validade ----------
{
  const item = (id, name, days) => ({
    id,
    name,
    quantity: 1,
    unit: "un",
    location: "despensa",
    expiresOn: shiftDate(today, days),
    notes: "",
    source: "manual",
    updatedAt: new Date().toISOString(),
  });
  const pantry = [item("p-ok", "Arroz", 20), item("p-soon", "Iogurte", 2), item("p-old", "Pão de forma", -1)];
  const { page, context, errors } = await open(baseState({ extra: { pantry } }), {
    route: "/despensa",
    ready: (p) => p.getByText("Meus alimentos", { exact: true }),
  });
  await check("validade: pílula compacta (completa no aria-label); vencido com a frase inteira no aria-label e \"Ainda está bom?\"", async () => {
    for (const p of pantry.filter((i) => expiryStatus(i.expiresOn, today).tone !== "expired")) {
      const pill = expiryPill(p.expiresOn, today);
      const badge = page.getByTestId(`pantry-expiry-${pill.tone}`);
      await expect(badge).toHaveText(pill.compact);
      await expect(badge).toHaveAttribute("aria-label", pill.full);
    }
    await expect(page.getByTestId("pantry-expiry-expired")).toHaveCount(0);
    await expect(page.getByTestId("pantry-expired-pill")).toHaveAttribute("aria-label", /— não usado nas receitas$/);
    await expect(page.getByTestId("pantry-expired-meta")).toContainText("Ainda está bom?");
  });
  // Mesa limpa: aviso em amarelo claro com texto em tinta (perto do fim e vencido); em dia, só o texto apagado. Nunca vermelho.
  await check("validade: perto do fim e vencido no fundo de aviso, em dia só o texto; nada em vermelho", async () => {
    const look = async (locator) =>
      locator.evaluate((el) => {
        const text = el.childNodes[0]?.nodeType === 3 ? el : [...el.querySelectorAll("*")].find((n) => n.childNodes[0]?.nodeType === 3);
        return { color: getComputedStyle(text).color, background: getComputedStyle(el).backgroundColor };
      });
    const soon = await look(page.getByTestId("pantry-expiry-soon"));
    if (soon.color !== rgb(mesa.ink)) throw Error(`soon: cor ${soon.color}`);
    if (soon.background !== rgb(mesa.sunWash)) throw Error(`soon: fundo ${soon.background}`);
    const expired = await look(page.getByTestId("pantry-expired-pill"));
    if (expired.color !== rgb(mesa.ink) || expired.background !== rgb(mesa.sunWash)) throw Error(`vencido: ${JSON.stringify(expired)}`);
    const ok = await look(page.getByTestId("pantry-expiry-ok"));
    if (ok.color !== rgb(mesa.ink2) || ok.background !== "rgba(0, 0, 0, 0)") throw Error(`ok: ${JSON.stringify(ok)}`);
    const reds = [palette.rose600, palette.rose700, palette.rose800].map(rgb);
    const all = await page
      .locator('[data-testid^="pantry-expiry-"] *, [data-testid="pantry-expired-meta"] *')
      .evaluateAll((els) => els.map((el) => getComputedStyle(el).color));
    if (all.some((c) => reds.includes(c))) throw Error(`vermelho na validade: ${all.join(" ")}`);
    await shoot(page, "390-despensa-validade.png", page.getByTestId("pantry-expired-meta").locator("xpath=ancestor::*[@data-testid='pantry-row'][1]"));
  });
  await check("Despensa: sem erros de página nem de console", async () => {
    if (errors.length) throw Error(errors.join(" | "));
  });
  await context.close();
}

await browser.close();
server.close();
rmSync(seedsDir, { recursive: true, force: true });
console.log(`${passed} de ${passed + failed} verificações passaram`);
if (failed) process.exit(1);
