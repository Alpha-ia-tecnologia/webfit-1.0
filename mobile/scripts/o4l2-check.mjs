// Verificação da Onda 4 · Lote 2 (Evolução e semana) no export web do app, a 390 px (e 360/320 onde indicado):
// o número do dia, a média do período e "Como calculamos" (EVOL-06), bem-estar e sono com leitura cruzada
// (EVOL-07), o atalho "Semana" no Hoje (só às segundas) e na Evolução, os stories
// de 5 partes e o compartilhamento do resumo em texto (EVOL-05 + SIS-13). Só o export web pode ser testado aqui.
// Uso (na pasta mobile; nunca junto com outra verificação na mesma porta):
//   node node_modules/expo/bin/cli export --platform web --output-dir dist/o4l2
//   node --import tsx scripts/o4l2-check.mjs dist/o4l2 [pasta-das-fotos]
import { createServer } from "node:http";
import { readFileSync, existsSync, mkdirSync, mkdtempSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { chromium, expect as baseExpect } from "@playwright/test";
import { weekdayOf } from "../../src/lib/dates.ts";
import { localDate, mealTotals, shiftDate } from "../../src/lib/domain.ts";
import { fmtShortDate } from "../../src/lib/format.ts";
import { lastCompleteWeek } from "../../src/lib/week-recap.ts";
import { diarySchema, stateSchema } from "../../src/types.ts";
import { stateFixture } from "../../tests/fixtures.ts";
import { EVOLUCAO_TITLE } from "../../src/lib/copy.ts";
import { openRest } from "./home-nav.mjs";

const target = path.resolve(process.argv[2] ?? "dist/o4l2");
const shots = path.resolve(process.argv[3] ?? path.join(target, "..", "o4l2-shots"));
mkdirSync(shots, { recursive: true });
const seedsDir = mkdtempSync(path.join(os.tmpdir(), "o4l2-seed-"));
const PORT = 3235;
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
/** Próxima segunda a partir de hoje (hoje, se já for segunda): o relógio da página fica nela. */
const MONDAY = shiftDate(today, (8 - weekdayOf(today)) % 7);
/** W(0) = segunda da semana resumida … W(6) = domingo. */
const W = (i) => shiftDate(MONDAY, i - 7);
const AT_MONDAY = `${MONDAY}T10:00:00`;
const AT_TUESDAY = `${shiftDate(MONDAY, 1)}T10:00:00`;

const taco = JSON.parse(readFileSync(new URL("../../src/data/foods.json", import.meta.url), "utf8"));
const ARROZ = taco.find((f) => f.name === "Arroz, integral, cozido");
if (!ARROZ) throw Error("sem arroz na TACO");
const NO_STREAK = /sequ[eê]ncia|seguid|streak|recorde|perdeu|falhou|quebr|melhor semana/i;
const CAUSAL = /porque|por causa|causou|faz bem|faz mal|melhora|piora|deveria|você deve|precisa|recomend|diagn|depress|insôni|distúrbio|transtorno|tratamento/i;
const SHARE_UNSAFE = /kcal|calori|\bkg\b|peso|pesagem|dose|\bmg\b|humor|sono/i;
const NOTE = "Leitura dos seus registros, sem relação de causa: humor e sono mudam por muitos motivos.";
const MOVED = "Ausência de registro não significa ausência de consumo.";

// ---------- Estados ----------
let seq = 0;
function entry(date, type, extra = {}, time = "12:00") {
  seq += 1;
  return diarySchema.parse({
    id: `d-${seq}`,
    userId: "local",
    date,
    time,
    createdAt: `${date}T${time}:00.000Z`,
    updatedAt: `${date}T${time}:00.000Z`,
    type,
    title: type === "agua" ? "Água" : type === "bem_estar" ? "Bem-estar" : "Almoço",
    description: "",
    ...(type === "refeicao"
      ? { categoryTag: "Almoço", items: [{ food: ARROZ, grams: 100 }], ...mealTotals([{ food: ARROZ, grams: 100 }]) }
      : {}),
    ...extra,
  });
}
const meal = (date, time = "12:00") => entry(date, "refeicao", {}, time);
const water = (date, amountMl) => entry(date, "agua", { amountMl });
const feeling = (date, rating, sleepHours, time = "12:00") =>
  entry(date, "bem_estar", { rating, ...(sleepHours === undefined ? {} : { sleepHours }) }, time);
/** Registros do usuário da semente; valida como o app faria ao abrir (falha cedo com a semente errada). */
const valid = (state) => stateSchema.parse({ ...state, diary: state.diary.map((e) => ({ ...e, userId: state.userId })) });

/** §6.3-7: água [2000,1500,0,1750,2000,2250,1750] de hoje−6 a hoje e refeições em 6 dias; meta 2 L há 30 dias. */
function insightsState(change = {}) {
  const state = stateFixture();
  const profile = { ...state.profile, ...change };
  const days = Array.from({ length: 7 }, (_, i) => shiftDate(today, i - 6));
  const waters = [2000, 1500, 0, 1750, 2000, 2250, 1750];
  const diary = days.flatMap((d, i) => [...(waters[i] ? [water(d, waters[i])] : []), ...(i === 2 ? [] : [meal(d)])]);
  return valid({ ...state, profile, goalHistory: [{ date: shiftDate(today, -30), profile }], diary });
}

/** Semente do bem-estar (§3.5, 22–28 set) deslocada para hoje−6 … hoje. */
function wellbeingState(empty = false) {
  const state = stateFixture();
  const d = (i) => shiftDate(today, i - 6);
  const diary = empty
    ? [meal(d(4))]
    : [
        feeling(d(0), 4, 8, "08:00"),
        feeling(d(1), 2, 5.5),
        feeling(d(2), 5, 7.5),
        feeling(d(3), 3, 6),
        meal(d(4)),
        feeling(d(5), 4, undefined, "20:00"),
        feeling(d(6), 4, 7, "09:00"),
        feeling(d(6), 2, undefined, "21:00"),
        feeling(shiftDate(today, -7), 1, 3),
      ];
  return valid({ ...state, diary });
}

const weighIn = (base, id, date, weight) => ({ ...base, id, date, weight, height: 165, waist: null, hip: null, bodyFat: null, method: "Balança em casa" });
const habit = (id, timeOfDay, createdDate, completedDates) => ({ id, title: `Combinado ${id}`, timeOfDay, createdDate, completedDates });
/** Fixture do resumo (§3.5) deslocada para a semana W(0)…W(6); `onlyW1` deixa registros só em W(1). */
function recapState(change = {}, { onlyW1 = false } = {}) {
  const state = stateFixture();
  const profile = { ...state.profile, ...change };
  const base = state.measurements[0];
  const diary = onlyW1
    ? [meal(W(1)), water(W(1), 1500)]
    : [
        meal(W(0)),
        meal(W(1), "12:00"),
        meal(W(1), "19:00"),
        meal(W(2)),
        meal(W(4)),
        meal(W(5)),
        water(W(0), 2000),
        water(W(1), 1500),
        water(W(2), 2500),
        water(W(3), 1000),
        water(W(4), 2000),
        water(W(5), 1800),
        feeling(W(1), 4, 7),
        feeling(W(3), 3, 6.5),
        feeling(W(5), 5),
        water(MONDAY, 500),
        meal(shiftDate(W(0), -1)),
      ];
  return valid({
    ...state,
    profile,
    goalHistory: [{ date: shiftDate(MONDAY, -30), profile }],
    measurements: [
      weighIn(base, "m1", shiftDate(MONDAY, -21), 74),
      weighIn(base, "m2", shiftDate(MONDAY, -14), 73.4),
      weighIn(base, "m3", W(3), 72.6),
    ],
    diary,
    habits: onlyW1
      ? []
      : [habit("h1", "08:00", shiftDate(MONDAY, -27), [W(0), W(1), W(2), W(4)]), habit("h2", "09:00", W(3), [W(2), W(3), W(5)])],
  });
}

// ---------- Harness (o3l3-check) ----------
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

let seeds = 0;
/**
 * Abre o app com o estado (e linhas extras da chave-valor) no SQLite do navegador e vai para a rota pedida.
 * `clock` fixa a data da página (o app lê a data local); `initScript` roda antes do app em cada página.
 */
async function open(state, { width = 390, route = "/", ready, reducedMotion, clock, initScript } = {}) {
  const seedFile = path.join(seedsDir, `seed-${++seeds}.sqlite`);
  const db = new DatabaseSync(seedFile);
  db.exec("DROP TABLE IF EXISTS storage; CREATE TABLE storage (key TEXT PRIMARY KEY NOT NULL, value TEXT); PRAGMA user_version=1;");
  db.prepare("INSERT INTO storage VALUES (?, ?)").run("webfit-personal-v1", JSON.stringify(state));
  db.close();
  const context = await browser.newContext({ viewport: { width, height: 844 }, reducedMotion });
  if (initScript) await context.addInitScript(initScript);
  const page = await context.newPage();
  if (clock) await page.clock.setFixedTime(clock);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error" && !/Failed to load resource/.test(message.text())) errors.push(message.text());
  });
  await page.route("**/api/**", (r) => r.abort("connectionrefused"));
  await page.goto(url);
  await expect(page.getByRole("button", { name: "Personalizar alimentação", exact: true })).toBeVisible({ timeout: 30000 });
  await page.goto(url + "/__blank");
  await page.evaluate(async (bytes) => {
    const dir = await (await navigator.storage.getDirectory()).getDirectoryHandle("expo-sqlite");
    for await (const handle of dir.values()) {
      if (handle.kind !== "file") continue;
      const content = new Uint8Array(await (await handle.getFile()).arrayBuffer());
      if (!new TextDecoder().decode(content.slice(0, 512)).split("\0")[0].endsWith("/ExpoSQLiteStorage")) continue;
      const writer = await handle.createWritable();
      const data = new Uint8Array(4096 + bytes.length);
      data.set(content.slice(0, 4096));
      data.set(bytes, 4096);
      await writer.write(data);
      await writer.close();
      return;
    }
    throw Error("Arquivo SQLite de teste não encontrado");
  }, [...readFileSync(seedFile)]);
  await page.goto(url + route);
  await expect((ready ?? hojeReady)(page)).toBeVisible({ timeout: 30000 });
  await page.waitForTimeout(600);
  return { page, context, errors };
}
/** A faixa de dias do Hoje: os últimos 7. */
const hojeReady = (page) => page.getByTestId("one-stage");
const evolucaoReady = (page) => page.getByRole("heading", { name: EVOLUCAO_TITLE, exact: true });

/** Sem rolagem lateral: nenhum elemento visível passa da janela. */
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
/** Menor fonte de texto visível (px) dentro de `selector` (o último que casar), ignorando SVG e texto só para leitores de tela. */
async function smallestText(page, selector = "body") {
  return page.evaluate((sel) => {
    let min = Infinity;
    const all = document.querySelectorAll(sel);
    const root = all[all.length - 1];
    if (!root) return -1;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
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
  }, selector);
}
async function touch44(locator, name) {
  const box = await locator.boundingBox();
  if (!box) throw Error(`${name}: sem caixa`);
  if (box.width < 44 - 0.5 || box.height < 44 - 0.5) throw Error(`${name}: ${box.width.toFixed(1)}×${box.height.toFixed(1)}`);
}
async function shoot(page, file, locator) {
  await page.waitForTimeout(450);
  if (locator) await locator.screenshot({ path: path.join(shots, file) });
  else await page.screenshot({ path: path.join(shots, file), fullPage: false });
}
const button = (page, name) => page.getByRole("button", { name, exact: true });
const heading = (page, name) => page.getByRole("heading", { name, exact: true });
const part = (page, n, title) => page.getByRole("group", { name: `${n} de 5: ${title}`, exact: true });
/** O atalho "Semana" do Hoje, só às segundas. */
const recapTool = (page) => page.getByTestId("tool-week");
/** "Ver sua semana, <semana>": o atalho do Hoje e o ícone da Evolução. */
const weekButton = (page) => page.getByRole("button", { name: /^Ver sua semana/ });
const noErrors = (errors) => {
  if (errors.length) throw Error(errors.join(" | "));
};
/** Arrasta na horizontal sobre `locator` (dx < 0 = para a esquerda), com o mouse (como o o2l4-check). */
async function swipe(page, locator, dx) {
  const box = await locator.boundingBox();
  const x = box.x + box.width / 2;
  const y = box.y + Math.min(box.height / 2, 120);
  await page.mouse.move(x, y);
  await page.mouse.down();
  for (let i = 1; i <= 10; i++) await page.mouse.move(x + (dx * i) / 10, y + 1);
  await page.mouse.up();
  await page.waitForTimeout(300);
}
/** Texto da parte à vista dos stories. */
const storyText = (page) => page.getByTestId("story-slide").innerText();
/** Volta o gráfico ao dia de hoje. */
async function chartEnd(page, name) {
  const chart = page.getByRole("slider", { name: `${name}: escolha o dia`, exact: true });
  await chart.focus();
  await chart.press("End");
}
/** Evolução: troca o assunto do gráfico e mostra a última semana. */
async function showWeek(page, name) {
  await button(page, name).click();
  await button(page, "Últimos 7 dias").click();
}

// ---------- (a) O número do dia, a média e "Como calculamos" ----------
{
  const { page, context, errors } = await open(insightsState(), { route: "/evolucao", ready: evolucaoReady });
  const value = page.getByTestId("stage-value");
  const read = page.getByTestId("stage-read");
  await check("(a) Água nos últimos 7 dias: hoje, a meta, a média e sete barras", async () => {
    await showWeek(page, "Água");
    await expect(value).toHaveText("1,75");
    await expect(read).toContainText("de 2");
    await expect(page.getByTestId("stage-aside")).toHaveText("média 1,88");
    await expect(page.getByTestId("stage-bar")).toHaveCount(7);
  });
  await check("(a) dia sem registro: travessão, sem contar como zero na média", async () => {
    const chart = page.getByRole("slider", { name: "Água: escolha o dia", exact: true });
    await chart.focus();
    for (let i = 0; i < 4; i++) await chart.press("ArrowLeft");
    await expect(value).toHaveText("—");
    await expect(read).toContainText("sem registro");
    await expect(page.getByTestId("stage-aside")).toHaveText("média 1,88");
  });
  await check("(a) Calorias com a meta e Proteína com a faixa de referência", async () => {
    await button(page, "Calorias").click();
    await chartEnd(page, "Calorias");
    await expect(read).toContainText("kcal");
    await expect(read).toContainText(/de [\d.]+/);
    await button(page, "Proteína").click();
    await expect(read).toContainText(/\d+–\d+/);
  });
  await shoot(page, "390-proteina.png", page.getByTestId("evol-stage"));
  await check('(a) "Como calculamos" (44 px) abre a folha com as regras das médias e dos dias com registro', async () => {
    await touch44(button(page, "Como calculamos"), "Como calculamos");
    await button(page, "Como calculamos").click();
    await expect(heading(page, "Como calculamos")).toBeVisible();
    for (const title of ["Médias", "Dias com registro", "Peso de tendência", "Bem-estar e sono", "Sua semana"])
      await expect(heading(page, title).last()).toBeVisible();
    await expect(page.getByText(MOVED, { exact: true })).toBeVisible();
    await noSideScroll(page);
    const small = await smallestText(page);
    if (small < 12) throw Error(`texto de ${small} px`);
    await shoot(page, "390-como-calculamos.png");
    await heading(page, "Como calculamos").locator("xpath=..").getByRole("button", { name: "Fechar", exact: true }).click();
    await expect(heading(page, "Como calculamos")).toHaveCount(0);
  });
  await check("(a) sem erros de página", async () => noErrors(errors));
  await context.close();
}
{
  const { page, context, errors } = await open(insightsState({ hideCalories: true }), { route: "/evolucao", ready: evolucaoReady });
  await check("(a) calorias ocultas: Refeições no lugar de Calorias; tela e folha sem kcal", async () => {
    await button(page, "Refeições").click();
    await expect(button(page, "Calorias")).toHaveCount(0);
    const screen = await page.locator("body").innerText();
    if (/kcal|calori/i.test(screen)) throw Error(screen);
    await button(page, "Como calculamos").click();
    const sheet = await heading(page, "Como calculamos").locator("xpath=../..").innerText();
    if (/kcal|calori/i.test(sheet)) throw Error(sheet);
    await expect(heading(page, "Dias com registro")).toBeVisible();
  });
  await check("(a) calorias ocultas: sem erros de página", async () => noErrors(errors));
  await context.close();
}
{
  const { page, context, errors } = await open(insightsState({ eatingDisorder: "sim" }), { route: "/evolucao", ready: evolucaoReady });
  await check('(a) perfil calmo: Calorias sem meta; água com a dela; sem Proteína; "Como calculamos" sem peso, ritmo e proteína', async () => {
    const read = page.getByTestId("stage-read");
    await expect(button(page, "Proteína")).toHaveCount(0);
    await button(page, "Calorias").click();
    await expect(read).toContainText("kcal");
    await expect(read).not.toContainText(/de \d/);
    await button(page, "Água").click();
    await expect(read).toContainText("de 2");
    await button(page, "Como calculamos").click();
    await expect(heading(page, "Como calculamos")).toBeVisible();
    for (const title of ["Peso de tendência", "Ritmo", "Proteína"]) await expect(heading(page, title)).toHaveCount(0);
  });
  await check("(a) perfil calmo: sem erros de página", async () => noErrors(errors));
  await context.close();
}

// ---------- (b) Bem-estar e sono ----------
{
  const { page, context, errors } = await open(wellbeingState(), { route: "/evolucao", ready: evolucaoReady });
  const card = page.getByTestId("wellbeing-card");
  const week = card.getByRole("list", { name: "Bem-estar e sono dos últimos 7 dias", exact: true });
  await check('(b) "Humor e sono" abre a folha com o cartão', async () => {
    await expect(card).toHaveCount(0);
    await button(page, "Humor e sono").click();
    await expect(heading(page, "Humor e sono")).toBeVisible();
    await expect(card).toBeVisible();
  });
  await check("(b) 7 dias com rótulos por dia; hoje com aria-current", async () => {
    await expect(week.getByRole("listitem")).toHaveCount(7);
    await expect(week.getByRole("listitem").first()).toHaveAttribute("aria-label", `${fmtShortDate(shiftDate(today, -6))}: humor Bem, sono 8 h`);
    await expect(week.getByRole("listitem").nth(4)).toHaveAttribute("aria-label", `${fmtShortDate(shiftDate(today, -2))}: sem registro de bem-estar`);
    await expect(week.getByRole("listitem").nth(5)).toHaveAttribute("aria-label", `${fmtShortDate(shiftDate(today, -1))}: humor Bem, sono não informado`);
    await expect(week.getByRole("listitem").last()).toHaveAttribute("aria-current", "date");
    await expect(week.getByRole("listitem").last()).toHaveAttribute("aria-label", `${fmtShortDate(today)}: humor Mal, sono 7 h`);
  });
  await check('(b) destaques "Humor em 6 de 7 dias" · "Sono médio 6,8 h"', async () => {
    const stats = card.getByRole("list", { name: "Destaques de bem-estar", exact: true });
    await expect(stats).toContainText("Humor em 6 de 7 dias");
    await expect(stats).toContainText("Sono médio 6,8 h");
  });
  await check("(b) leitura cruzada descritiva com o aviso; nada causal", async () => {
    const cross = card.getByTestId("wellbeing-cross");
    await expect(cross).toContainText("Nos dias com mais sono, seu humor foi melhor em média.");
    await expect(cross).toContainText("Com 7 h ou mais de sono: humor 3,7 de 5 (3 dias) · com menos: 2,5 de 5 (2 dias)");
    await expect(cross).toContainText(NOTE);
    const content = await card.innerText();
    if (CAUSAL.test(content)) throw Error(content.match(CAUSAL)[0]);
  });
  await shoot(page, "390-bem-estar.png", card);
  await check('(b) "28 dias": mapa com 28 dias', async () => {
    await page.getByRole("tab", { name: "28 dias", exact: true }).click();
    const heat = card.getByRole("list", { name: "Bem-estar e sono dos últimos 28 dias", exact: true });
    await expect(heat.getByRole("listitem")).toHaveCount(28);
    await expect(heat.getByRole("listitem").last()).toHaveAttribute("aria-current", "date");
  });
  await shoot(page, "390-bem-estar-28.png", card);
  await check("(b) sem erros de página", async () => noErrors(errors));
  await context.close();
}
for (const width of [360, 320]) {
  const { page, context, errors } = await open(wellbeingState(), { width, route: "/evolucao", ready: evolucaoReady });
  await check(`(b) ${width} px: bem-estar sem rolagem lateral e texto de 12 px ou mais`, async () => {
    await touch44(button(page, "Como calculamos"), "Como calculamos");
    await button(page, "Humor e sono").click();
    await page.getByTestId("wellbeing-card").scrollIntoViewIfNeeded();
    await noSideScroll(page);
    const small = await smallestText(page, '[data-testid="wellbeing-card"]');
    if (small < 12) throw Error(`texto de ${small} px`);
  });
  if (width === 320) await shoot(page, "320-bem-estar.png", page.getByTestId("wellbeing-card"));
  await check(`(b) ${width} px: sem erros de página`, async () => noErrors(errors));
  await context.close();
}
{
  const { page, context, errors } = await open(wellbeingState(true), { route: "/evolucao", ready: evolucaoReady });
  await check('(b) vazio: "Registrar bem-estar" abre a folha de bem-estar', async () => {
    await button(page, "Humor e sono").click();
    const card = page.getByTestId("wellbeing-card");
    await expect(card).toContainText("Registre como você está para ver o humor e o sono aqui.");
    await expect(card.getByRole("list")).toHaveCount(0);
    await touch44(button(page, "Registrar bem-estar"), "Registrar bem-estar");
    await button(page, "Registrar bem-estar").click();
    await expect(heading(page, "Registrar bem-estar")).toBeVisible();
  });
  await check("(b) vazio: sem erros de página", async () => noErrors(errors));
  await context.close();
}

// ---------- (c) Hoje às segundas: o atalho "Semana" ----------
{
  const { page, context, errors } = await open(recapState(), { clock: AT_MONDAY });
  await check('(c) segunda: "Semana" é o primeiro atalho do Hoje, com o período no nome', async () => {
    const { label } = lastCompleteWeek(MONDAY);
    await openRest(page);
    await expect(page.getByTestId("home-tools").getByRole("button").first()).toHaveAttribute("data-testid", "tool-week");
    await expect(recapTool(page)).toHaveText("Semana");
    await expect(recapTool(page)).toHaveAttribute("aria-label", `Ver sua semana, ${label}`);
    await touch44(recapTool(page), "Semana");
  });
  await shoot(page, "390-hoje-semana.png", page.getByTestId("home-tools"));
  await check("(c) sem erros de página", async () => noErrors(errors));
  await context.close();
}
{
  const { page, context, errors } = await open(recapState(), { clock: AT_TUESDAY });
  await check('(c) terça: sem o atalho no Hoje; a Evolução mantém "Semana"', async () => {
    await openRest(page);
    await expect(recapTool(page)).toHaveCount(0);
    await page.goto(url + "/evolucao");
    await expect(evolucaoReady(page)).toBeVisible({ timeout: 30000 });
    await expect(page.getByRole("button", { name: /^Ver sua semana, / })).toBeVisible();
  });
  await check("(c) terça: sem erros de página", async () => noErrors(errors));
  await context.close();
}

// ---------- (d) Stories ----------
{
  const { page, context, errors } = await open(recapState(), { route: "/evolucao", ready: evolucaoReady, clock: AT_MONDAY, reducedMotion: "reduce" });
  await check('(d) movimento reduzido: "Semana" abre "Sua semana" na parte 1, sem pausar', async () => {
    await page.getByRole("button", { name: /^Ver sua semana, / }).click();
    await expect(heading(page, "Sua semana")).toBeVisible();
    await expect(part(page, 1, "Sua semana")).toBeVisible();
    await expect(part(page, 1, "Sua semana")).toContainText("6 de 7");
    await expect(button(page, "Pausar avanço automático")).toHaveCount(0);
    await expect(button(page, "Anterior")).toBeDisabled();
  });
  await shoot(page, "390-stories-1.png");
  await check('(d) "Próximo" → parte 2 com as refeições; "Anterior" → parte 1', async () => {
    await button(page, "Próximo").click();
    await expect(part(page, 2, "Água e refeições")).toBeVisible();
    await expect(part(page, 2, "Água e refeições")).toContainText("6 refeições registradas em 5 dias");
    await expect(part(page, 2, "Água e refeições").getByRole("img")).toHaveAttribute("aria-label", /^Água por dia de .+: Seg 2\.000 ml, Ter 1\.500 ml/);
    await button(page, "Anterior").click();
    await expect(part(page, 1, "Sua semana")).toBeVisible();
  });
  await check("(d) arrastar para a esquerda (−150 px) vai para a parte 2", async () => {
    await swipe(page, part(page, 1, "Sua semana"), -150);
    await expect(part(page, 2, "Água e refeições")).toBeVisible();
  });
  await check("(d) partes 3 a 5: bem-estar, combinados e peso, conquistas gentis (4)", async () => {
    await button(page, "Próximo").click();
    await expect(part(page, 3, "Bem-estar e sono")).toBeVisible();
    await expect(page.getByTestId("story-slide").getByTestId("wellbeing-cross")).toBeVisible();
    await button(page, "Próximo").click();
    await expect(part(page, 4, "Combinados e peso")).toBeVisible();
    for (const text of ["6 de 11 combinados cumpridos", "Combinado h1", "4 de 7 dias", "Combinado h2", "2 de 4 dias", "73,0 kg", "−0,7 kg na semana"])
      await expect(part(page, 4, "Combinados e peso")).toContainText(text);
    await button(page, "Próximo").click();
    const wins = part(page, 5, "Conquistas gentis").getByRole("list", { name: "Conquistas gentis", exact: true }).getByRole("listitem");
    await expect(wins).toHaveCount(4);
    const texts = (await wins.allInnerTexts()).map((t) => t.trim());
    const expected = ["Refeições registradas em 5 dias", "Água registrada em 6 dias", "Meta de água alcançada em 3 dias", "6 combinados cumpridos"];
    if (texts.join("|") !== expected.join("|")) throw Error(texts.join(" | "));
    await expect(button(page, "Próximo")).toHaveCount(0);
  });
  await shoot(page, "390-stories-5.png");
  await check('(d) sem dias seguidos nem calorias; "Concluir" fecha', async () => {
    const content = await page.getByRole("dialog").last().innerText();
    if (NO_STREAK.test(content) || /kcal|calori/i.test(content)) throw Error(content);
    await touch44(button(page, "Concluir"), "Concluir");
    await touch44(button(page, "Fechar"), "Fechar");
    await touch44(button(page, "Compartilhar resumo"), "Compartilhar resumo");
    await button(page, "Concluir").click();
    await expect(heading(page, "Sua semana")).toHaveCount(0);
    await expect(weekButton(page)).toBeVisible();
  });
  await check("(d) movimento reduzido: sem erros de página", async () => noErrors(errors));
  await context.close();
}
{
  const { page, context, errors } = await open(recapState(), { route: "/evolucao", ready: evolucaoReady, clock: AT_MONDAY });
  await check('(d) movimento normal: "Pausar avanço automático" alterna para "Retomar avanço automático"', async () => {
    await weekButton(page).click();
    await expect(part(page, 1, "Sua semana")).toBeVisible();
    await touch44(button(page, "Pausar avanço automático"), "Pausar avanço automático");
    await button(page, "Pausar avanço automático").click();
    await expect(button(page, "Retomar avanço automático")).toBeVisible();
    await page.waitForTimeout(1500);
    await expect(part(page, 1, "Sua semana")).toBeVisible();
    await button(page, "Retomar avanço automático").click();
    await expect(button(page, "Pausar avanço automático")).toBeVisible();
  });
  await check("(d) movimento normal: avança sozinho para a parte 2 (6 s por parte)", async () => {
    await expect(part(page, 2, "Água e refeições")).toBeVisible({ timeout: 9000 });
  });
  await check("(d) movimento normal: sem erros de página", async () => noErrors(errors));
  await context.close();
}

// ---------- (e) Compartilhar em texto ----------
/** Vai até a parte 5 e abre "Compartilhar resumo". */
async function openShare(page) {
  await weekButton(page).click();
  for (let i = 0; i < 4; i++) await button(page, "Próximo").click();
  await button(page, "Compartilhar resumo").click();
  await expect(heading(page, "Compartilhar resumo")).toBeVisible();
}
{
  const stub = () => {
    window.__shared = [];
    navigator.share = (data) => {
      window.__shared.push(data);
      return Promise.resolve();
    };
  };
  const { page, context, errors } = await open(recapState(), { route: "/evolucao", ready: evolucaoReady, clock: AT_MONDAY, reducedMotion: "reduce", initScript: stub });
  await check('(e) "Compartilhar" envia o texto seguro da semana (sem peso, humor, sono ou calorias)', async () => {
    await openShare(page);
    await expect(page.getByText("Minha semana no WebFit (", { exact: false }).last()).toBeVisible();
    await touch44(button(page, "Compartilhar"), "Compartilhar");
    await button(page, "Compartilhar").click();
    await expect.poll(() => page.evaluate(() => window.__shared.length)).toBe(1);
    const shared = await page.evaluate(() => window.__shared[0]);
    if (!shared.text.startsWith("Minha semana no WebFit (")) throw Error(shared.text);
    if (SHARE_UNSAFE.test(shared.text)) throw Error(shared.text.match(SHARE_UNSAFE)[0]);
    if (shared.title !== "Minha semana no WebFit") throw Error(shared.title);
    for (const line of ["• 6 de 7 dias com registro", "• 6 de 11 combinados cumpridos", "Gerado no meu aparelho pelo WebFit."])
      if (!shared.text.includes(line)) throw Error(`sem "${line}"`);
    await expect(heading(page, "Compartilhar resumo")).toHaveCount(0);
  });
  await shoot(page, "390-compartilhado.png");
  await check("(e) sem erros de página", async () => noErrors(errors));
  await context.close();
}
{
  const unsupported = () => {
    Object.defineProperty(navigator, "share", { value: undefined, configurable: true });
  };
  const { page, context, errors } = await open(recapState(), { route: "/evolucao", ready: evolucaoReady, clock: AT_MONDAY, reducedMotion: "reduce", initScript: unsupported });
  await check("(e) sem compartilhamento no navegador: aviso de que não foi possível", async () => {
    await openShare(page);
    await shoot(page, "390-compartilhar.png");
    await button(page, "Compartilhar").click();
    await expect(page.getByTestId("toast-warning")).toContainText("Não foi possível abrir o compartilhamento neste aparelho.");
    await expect(heading(page, "Compartilhar resumo")).toBeVisible();
  });
  await check("(e) sem compartilhamento: sem erros de página", async () => noErrors(errors));
  await context.close();
}

// ---------- (f) Perfil calmo ----------
{
  const { page, context, errors } = await open(recapState({ eatingDisorder: "sim" }), { clock: AT_MONDAY, reducedMotion: "reduce" });
  await check("(f) calmo: o atalho não fala de peso", async () => {
    await openRest(page);
    await expect(recapTool(page)).toBeVisible();
    await expect(recapTool(page)).not.toHaveAttribute("aria-label", /peso|kg/i);
  });
  await check('(f) calmo: parte 4 "Combinados", parte 5 "Sua semana em registros"; nada de kg nem meta', async () => {
    await weekButton(page).click();
    const seen = [];
    for (let i = 1; i <= 5; i++) {
      seen.push(await storyText(page));
      if (i < 5) await button(page, "Próximo").click();
    }
    await expect(part(page, 5, "Sua semana em registros")).toBeVisible();
    await button(page, "Anterior").click();
    await expect(part(page, 4, "Combinados")).toBeVisible();
    const all = seen.join("\n");
    if (/\bkg\b|meta|pesagem/i.test(all)) throw Error(all.match(/\bkg\b|meta|pesagem/i)[0]);
  });
  await check("(f) calmo: sem erros de página", async () => noErrors(errors));
  await context.close();
}

// ---------- (g) Poucos registros ----------
{
  const { page, context, errors } = await open(recapState({}, { onlyW1: true }), { clock: AT_MONDAY });
  await check("(g) só 1 dia com registro na semana: sem o atalho no Hoje nem o ícone na Evolução", async () => {
    await openRest(page);
    await expect(recapTool(page)).toHaveCount(0);
    await page.goto(url + "/evolucao");
    await expect(evolucaoReady(page)).toBeVisible({ timeout: 30000 });
    await page.waitForTimeout(600);
    await expect(weekButton(page)).toHaveCount(0);
  });
  await check("(g) sem erros de página", async () => noErrors(errors));
  await context.close();
}

// ---------- (h) 360 e 320 px ----------
for (const width of [360, 320]) {
  const { page, context, errors } = await open(recapState(), { width, clock: AT_MONDAY, reducedMotion: "reduce" });
  await check(`(h) ${width} px: atalhos sem rolagem lateral, com 44 px e texto de 12 px ou mais`, async () => {
    await openRest(page);
    await recapTool(page).scrollIntoViewIfNeeded();
    await noSideScroll(page);
    await touch44(recapTool(page), "Semana");
    const small = await smallestText(page, '[data-testid="home-tools"]');
    if (small < 12) throw Error(`texto de ${small} px`);
  });
  if (width === 320) await shoot(page, "320-hoje-semana.png", page.getByTestId("home-tools"));
  await check(`(h) ${width} px: stories sem rolagem lateral em todas as partes, controles de 44 px`, async () => {
    await weekButton(page).click();
    for (let i = 1; i <= 5; i++) {
      await page.waitForTimeout(250);
      await noSideScroll(page);
      const small = await smallestText(page, '[data-testid="story-slide"]');
      if (small < 12) throw Error(`parte ${i}: texto de ${small} px`);
      await touch44(button(page, "Anterior"), "Anterior");
      // O último: na primeira parte, a gaveta de onde se veio ainda pode estar saindo da tela.
      await touch44(button(page, "Fechar").last(), "Fechar");
      if (width === 320) await shoot(page, `320-stories-${i}.png`);
      if (i < 5) {
        await touch44(button(page, "Próximo"), "Próximo");
        await button(page, "Próximo").click();
      }
    }
    await touch44(button(page, "Compartilhar resumo"), "Compartilhar resumo");
  });
  await check(`(h) ${width} px: sem erros de página`, async () => noErrors(errors));
  await context.close();
}

await browser.close();
server.close();
console.log(`${passed} de ${passed + failed} verificações passaram`);
if (failed) process.exit(1);
