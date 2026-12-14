// Verificação do lote "acabamento A" (espelho do web no app) no export web, a 390 px: a mesa do Hoje (o miolo do prato
// troca o assunto, o alimento abre a porção, o copo soma 250 ml ou enche enquanto se segura), calorias ocultas e a
// rosca P/C/G do Diário, folha de água (copo, ±50 ml, volumes comuns e o relógio com data e horário), folha de
// bem-estar (rostos em rádio, sono, marcadores, gravados no SQLite e mostrados no Diário), "Editar Hoje" (subir,
// ocultar, Desfazer, persistência e ordens antigas), celebração ao bater a meta, aria-selected na barra de abas e
// nenhum erro de página ou console. Fotografa as telas.
// Uso (na pasta mobile):
//   node node_modules/expo/bin/cli export --platform web --output-dir dist/acab-a
//   node --import tsx scripts/acab-a-check.mjs dist/acab-a [pasta-das-fotos]
import { createServer } from "node:http";
import { readFileSync, existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { chromium, expect as baseExpect } from "@playwright/test";
import { localDate, mealTotals, shiftDate } from "../../src/lib/domain.ts";
import { diarySchema } from "../../src/types.ts";
import { stateFixture } from "../../tests/fixtures.ts";
import { closeRest, goTab, openQuick, openRest, openWeek } from "./home-nav.mjs";

const target = path.resolve(process.argv[2] ?? "dist/acab-a");
const shots = path.resolve(process.argv[3] ?? path.join(target, "..", "acab-a-shots"));
mkdirSync(shots, { recursive: true });
const seedsDir = mkdtempSync(path.join(os.tmpdir(), "acab-a-seed-"));
const PORT = 3233;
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
const water = (id, time, amountMl, date = today) => entry({ id, date, time, type: "agua", title: "Água", amountMl });

/** Café e almoço hoje, 750 ml de água, nenhum bem-estar e um combinado ainda por fazer. */
function baseState(change = {}, { waterMl = [250, 500] } = {}) {
  const state = stateFixture();
  const diary = [
    meal("cafe", "07:30", "Café da manhã", [
      { food: PAO, grams: 50 },
      { food: OVO, grams: 50 },
    ]),
    meal("almoco", "12:00", "Almoço", [
      { food: ARROZ, grams: 100 },
      { food: FEIJAO, grams: 100 },
    ]),
    ...waterMl.map((ml, i) => water(`agua-${i + 1}`, `0${8 + i}:00`, ml)),
  ].map((e) => ({ ...e, userId: state.userId }));
  return {
    ...state,
    profile: { ...state.profile, ...change },
    diary,
    habits: [
      { id: "h1", title: "Caminhar depois do almoço", timeOfDay: "13:00", createdDate: shiftDate(today, -10), completedDates: [] },
    ],
  };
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

let seeds = 0;
/** Abre o app com o estado gravado no SQLite do navegador e vai para a rota pedida. */
async function open(state, { route = "/", ready } = {}) {
  const seedFile = path.join(seedsDir, `seed-${++seeds}.sqlite`);
  const db = new DatabaseSync(seedFile);
  db.exec("DROP TABLE IF EXISTS storage; CREATE TABLE storage (key TEXT PRIMARY KEY NOT NULL, value TEXT); PRAGMA user_version=1;");
  db.prepare("INSERT INTO storage VALUES (?, ?)").run("webfit-personal-v1", JSON.stringify(state));
  db.close();
  // 2x: as fotos servem para julgar detalhes pequenos (segmentos do anel, linha da meta).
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
  await page.goto(url + route);
  await expect(ready ? ready(page) : hojeReady(page)).toBeVisible({ timeout: 30000 });
  await page.waitForTimeout(600);
  return { page, context, errors };
}

/** Lê o estado gravado no SQLite do navegador (sai da tela: use no fim de um bloco). */
async function readState(page, name) {
  await page.goto(url + "/__blank");
  const bytes = await page.evaluate(async () => {
    const dir = await (await navigator.storage.getDirectory()).getDirectoryHandle("expo-sqlite");
    for await (const handle of dir.values()) {
      if (handle.kind !== "file") continue;
      const content = new Uint8Array(await (await handle.getFile()).arrayBuffer());
      if (new TextDecoder().decode(content.slice(0, 512)).split("\0")[0].endsWith("/ExpoSQLiteStorage")) return [...content.slice(4096)];
    }
    throw Error("SQLite ausente");
  });
  const file = path.join(seedsDir, `${name}.sqlite`);
  writeFileSync(file, Buffer.from(bytes));
  const db = new DatabaseSync(file);
  const state = JSON.parse(db.prepare("SELECT value FROM storage WHERE key=?").get("webfit-personal-v1").value);
  db.close();
  return state;
}

/** Nenhum "kcal"/"caloria" no texto visível nem nos nomes acessíveis. */
async function noKcal(page, where) {
  const found = await page.evaluate(() => {
    // "Calorias ocultas" é o que o leitor de tela ouve no lugar do total do Hoje.
    const text = document.body.innerText.replace("Calorias ocultas", "");
    const labels = [...document.querySelectorAll("[aria-label]")].map((el) => el.getAttribute("aria-label")).join(" | ");
    const hit = (s) => {
      const m = /kcal|caloria/i.exec(s);
      return m ? s.slice(Math.max(0, m.index - 30), m.index + 10) : "";
    };
    return hit(text) || hit(labels);
  });
  if (found) throw Error(`${where}: calorias à vista ("${found}")`);
}
const hojeReady = (page) => page.getByTestId("one-stage");
const diaryReady = (page) => page.getByRole("heading", { name: "Diário", exact: true });
const sheetTitle = (page, title) => page.getByRole("heading", { name: title, exact: true });
const toastWith = (page, message) => page.getByText(message, { exact: true }).locator("xpath=..");
/** O miolo do prato: cada toque troca o assunto. */
const plate = (page) => page.getByTestId("plate-center");
const cup = (page) => page.getByTestId("day-cup");
const tool = (page, key) => page.getByTestId(`tool-${key}`);
/** Os atalhos à vista, na ordem da tela. */
const toolOrder = (page) =>
  page.getByTestId("home-tools").getByRole("button").evaluateAll((els) => els.map((el) => el.dataset.testid.replace("tool-", "")).join());
const expectWater = (page, total) => expect(page.getByTestId("water-total")).toHaveText(total);
/** Segura o copo pelo tempo pedido e solta; devolve o que o copo mostrava. */
async function pour(page, ms) {
  const box = await cup(page).boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(ms);
  const bubble = /\+\d+/.exec(await cup(page).innerText())?.[0] ?? null;
  await page.mouse.up();
  return bubble;
}
async function closeSheet(page, title) {
  const heading = sheetTitle(page, title);
  await heading.locator("xpath=..").getByRole("button", { name: "Fechar", exact: true }).click();
  await expect(heading).toHaveCount(0);
}
async function shoot(page, file, locator) {
  // Painéis entram com esmaecimento: a foto espera a animação terminar.
  await page.waitForTimeout(450);
  if (locator) await locator.screenshot({ path: path.join(shots, file) });
  else await page.screenshot({ path: path.join(shots, file) });
}

// ---------- Hoje: prato, abas, copo, celebração e bem-estar ----------
{
  const { page, context, errors } = await open(baseState());
  await check("prato: o miolo diz quanto falta, e cada toque troca o assunto", async () => {
    await expect(plate(page)).toHaveAttribute("aria-label", /^[\d.]+ kcal de [\d.]+, \d+% da meta\. Trocar o que o prato mostra$/);
    await expect(plate(page)).toHaveText(/^faltam[\d.]+kcal$/);
    await shoot(page, "390-prato.png", page.getByTestId("one-stage"));
    for (const word of [/g de proteína$/, /g de carboidrato$/, /g de gordura$/, /kcal$/]) {
      await plate(page).click();
      await expect(plate(page)).toHaveText(word);
    }
  });
  await check("prato: um alimento em volta entra no prato, a borda muda a porção e o botão do meio anota; Desfazer devolve", async () => {
    const orb = page.getByTestId("orb").first();
    const name = await orb.getAttribute("aria-label");
    await orb.click();
    const food = page.getByTestId("plate-food");
    await expect(food).toHaveCount(1);
    const before = await food.getAttribute("aria-label");
    if (!before.startsWith(name)) throw Error(before);
    await page.waitForTimeout(700);
    const knob = page.getByRole("slider", { name: /^Porção de / });
    await knob.focus();
    for (let i = 0; i < 3; i++) await page.keyboard.press("ArrowUp");
    await expect(food).not.toHaveAttribute("aria-label", before);
    await shoot(page, "390-porcao.png");
    const points = page.getByTestId("day-thread").getByRole("button").and(page.locator(':not([data-testid="thread-undo"])'));
    const count = await points.count();
    await page.getByRole("button", { name: /^Anotar / }).click();
    await expect(points).toHaveCount(count + 1);
    await expect(plate(page)).toBeVisible();
    await page.getByTestId("thread-undo").click();
    await expect(points).toHaveCount(count);
  });
  await check("fio do dia: tocar num ponto conta o registro e deixa editar", async () => {
    const point = page.getByTestId("day-thread").getByRole("button").first();
    const text = await point.getAttribute("aria-label");
    await point.click();
    await expect(page.getByTestId("table-talk")).toContainText(text);
    await expect(page.getByRole("button", { name: "Editar este registro", exact: true })).toBeVisible();
    await point.click();
    await expect(page.getByTestId("table-talk")).toHaveCount(0);
  });
  await check("formas do prato: semana, meta e de volta à mesa", async () => {
    await page.getByRole("button", { name: "Minha meta", exact: true }).click();
    await expect(page.getByTestId("goal-plate")).toBeVisible();
    await page.getByRole("button", { name: "Como calculamos", exact: true }).click();
    await expect(sheetTitle(page, "Como calculamos")).toBeVisible();
    await closeSheet(page, "Como calculamos");
    await openWeek(page);
    await shoot(page, "390-semana-em-pratos.png");
    await page.getByRole("button", { name: "Voltar à mesa", exact: true }).click();
    await expect(plate(page)).toBeVisible();
  });
  await shoot(page, "390-hoje-topo.png");
  await check("folha de água: copo, número grande, −/+ 50 ml, volume comum pressionado", async () => {
    await openQuick(page);
    await page.getByRole("button", { name: "Água", exact: true }).click();
    await expect(sheetTitle(page, "Registrar água")).toBeVisible();
    await expect(page.getByTestId("water-glass")).toBeVisible();
    const volume = page.getByLabel("Volume (ml)", { exact: true });
    await expect(volume).toHaveValue("250");
    await page.getByRole("button", { name: "Aumentar 50 ml", exact: true }).click();
    await expect(volume).toHaveValue("300");
    await page.getByRole("button", { name: "Diminuir 50 ml", exact: true }).click();
    await page.getByRole("button", { name: "Diminuir 50 ml", exact: true }).click();
    await expect(volume).toHaveValue("200");
    await expect(page.getByRole("button", { name: "200 ml", exact: true })).toHaveAttribute("aria-pressed", "true");
    await page.getByRole("button", { name: "500 ml", exact: true }).click();
    await expect(volume).toHaveValue("500");
    await expect(page.getByRole("button", { name: "500 ml", exact: true })).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByRole("button", { name: "200 ml", exact: true })).toHaveAttribute("aria-pressed", "false");
    const fontSize = await volume.evaluate((el) => getComputedStyle(el).fontSize);
    if (fontSize !== "64px") throw Error(`fonte ${fontSize}`);
    for (const name of ["Diminuir 50 ml", "Aumentar 50 ml"]) {
      const box = await page.getByRole("button", { name, exact: true }).boundingBox();
      if (Math.round(box.width) !== 44 || Math.round(box.height) !== 48) throw Error(`${name} ${box.width}×${box.height}`);
    }
  });
  await check("folha de água: o relógio abre Data e Horário e o lápis, a observação", async () => {
    await expect(page.getByRole("button", { name: /^Data: / })).toHaveCount(0);
    const clock = page.getByRole("button", { name: "Data e horário: Hoje · agora", exact: true });
    await expect(clock).toHaveAttribute("aria-expanded", "false");
    await clock.click();
    await expect(clock).toHaveAttribute("aria-expanded", "true");
    await expect(page.getByRole("button", { name: /^Data: \d{2}\/\d{2}\/\d{4}$/ })).toBeVisible();
    await expect(page.getByRole("button", { name: /^Horário: \d{2}:\d{2}$/ })).toBeVisible();
    await page.getByRole("button", { name: "Observações", exact: true }).click();
    await expect(page.getByRole("textbox", { name: "Observações", exact: true })).toBeVisible();
  });
  await shoot(page, "390-folha-agua.png");
  await check('folha de água: "Salvar" soma 500 ml ao total ("Registro salvo.")', async () => {
    await page.getByRole("button", { name: "Salvar", exact: true }).click();
    await expect(sheetTitle(page, "Registrar água")).toHaveCount(0);
    await expect(page.getByText("Registro salvo.", { exact: true })).toBeVisible();
    await expectWater(page, "1.250 de 2.000 ml");
  });
  await check("copo: um toque soma 250 ml; segurar enche e soltar registra o que o copo mostrava", async () => {
    await expect(cup(page)).toHaveAttribute("aria-label", "Água: 1.250 de 2.000 ml. Adicionar 250 ml; segurar enche");
    await cup(page).click();
    await expectWater(page, "1.500 de 2.000 ml");
    const bubble = await pour(page, 900);
    if (!bubble) throw Error("o copo não mostrou o volume");
    await expect(cup(page)).not.toContainText("+");
    await expect(page.getByTestId("water-total")).toHaveText(/^1\.[67]\d0 de 2\.000 ml$/);
    await page.getByTestId("thread-undo").click();
    await expectWater(page, "1.500 de 2.000 ml");
  });
  await check("celebração: cruzar a meta de água acende o brilho no copo", async () => {
    const glow = page.getByTestId("one-stage").getByTestId("celebration-glow");
    await cup(page).click();
    await expectWater(page, "1.750 de 2.000 ml");
    await expect(glow).toHaveCount(0);
    await cup(page).click();
    await expect(glow).toHaveCount(1);
    await expectWater(page, "2.000 de 2.000 ml");
    await page.waitForTimeout(350);
    await page.getByTestId("one-stage").screenshot({ path: path.join(shots, "390-agua-celebra.png") });
    await expect(glow).toHaveCount(0, { timeout: 4000 });
  });
  await check("celebração: marcar o último combinado acende o brilho nos círculos", async () => {
    await openRest(page);
    const deals = page.getByTestId("deals");
    await deals.scrollIntoViewIfNeeded();
    // Nome acessível como no web: título, horário e a semana ("…, às 13:00, 0 de 3 dias nesta semana").
    const habit = page.getByRole("checkbox", { name: /^Caminhar depois do almoço, / });
    await habit.click();
    await expect(deals.getByTestId("celebration-glow")).toHaveCount(1);
    await expect(habit).toHaveAttribute("aria-checked", "true");
    await closeRest(page);
  });
  await check("folha de bem-estar: rostos em radiogroup, sono em chips, \"Outro valor\" e marcadores", async () => {
    await openQuick(page);
    await page.getByRole("button", { name: "Bem-estar", exact: true }).click();
    await expect(sheetTitle(page, "Registrar bem-estar")).toBeVisible();
    const group = page.getByRole("radiogroup", { name: "Como você se sente?" });
    await expect(group.getByRole("radio")).toHaveCount(5);
    await expect(group.getByRole("radio", { name: "Regular", exact: true })).toHaveAttribute("aria-checked", "true");
    await group.getByRole("radio", { name: "Muito bem", exact: true }).click();
    await expect(group.getByRole("radio", { name: "Muito bem", exact: true })).toHaveAttribute("aria-checked", "true");
    await expect(group.getByRole("radio", { name: "Regular", exact: true })).toHaveAttribute("aria-checked", "false");
    await page.getByRole("button", { name: "Outro valor", exact: true }).click();
    await expect(page.getByLabel("Horas de sono", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "8 h", exact: true }).click();
    await expect(page.getByLabel("Horas de sono", { exact: true })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "8 h", exact: true })).toHaveAttribute("aria-pressed", "true");
    for (const tag of ["Calma", "Disposição"]) {
      await page.getByRole("button", { name: tag, exact: true }).click();
      await expect(page.getByRole("button", { name: tag, exact: true })).toHaveAttribute("aria-pressed", "true");
    }
    await expect(page.getByRole("group", { name: "Marcadores (opcional)" })).toBeVisible();
    const face = await group.getByRole("radio").first().boundingBox();
    if (face.height < 44) throw Error(`rosto com ${face.height} px de altura`);
  });
  await shoot(page, "390-folha-bem-estar.png");
  await check("folha de bem-estar: salvar fecha a folha e avisa", async () => {
    await page.getByRole("button", { name: "Salvar registro", exact: true }).click();
    await expect(sheetTitle(page, "Registrar bem-estar")).toHaveCount(0);
    await expect(page.getByText("Registro salvo.", { exact: true })).toBeVisible();
  });
  await check('diário: linha "Muito bem" com o sono e os marcadores; aberta, traz o horário e as ações', async () => {
    await goTab(page, "Diário");
    await expect(diaryReady(page)).toBeVisible();
    await expect(page.getByRole("tab", { name: "Diário", exact: true })).toHaveAttribute("aria-selected", "true");
    const line = page.getByRole("button", { name: /^Muito bem, \d{2}:\d{2}, 8 h de sono, Calma, Disposição$/ });
    const row = page.getByTestId(/^diary-entry-/).filter({ has: line });
    await expect(row.getByText("Muito bem", { exact: true })).toBeVisible();
    await expect(row.getByText("8 h de sono", { exact: true })).toBeVisible();
    for (const tag of ["Calma", "Disposição"]) await expect(row.getByText(tag, { exact: true })).toBeVisible();
    await line.click();
    await expect(row.getByRole("button", { name: /^Editar bem-estar das / })).toBeVisible();
    await expect(row.getByRole("button", { name: /^Excluir bem-estar das / })).toBeVisible();
    await row.scrollIntoViewIfNeeded();
    await shoot(page, "390-diario-bem-estar.png", row);
  });
  await check("hoje e diário: sem erros de página nem de console", async () => {
    if (errors.length) throw Error(errors.join(" | "));
  });
  await check("SQLite: bem-estar com rating 5, sono 8 h e marcadores; água com o registro de 500 ml", async () => {
    const state = await readState(page, "bem-estar");
    const mood = state.diary.find((e) => e.type === "bem_estar" && e.date === today);
    if (!mood || mood.rating !== 5 || mood.sleepHours !== 8 || mood.tags?.join("|") !== "Calma|Disposição")
      throw Error(JSON.stringify(mood));
    const total = state.diary.filter((e) => e.type === "agua" && e.date === today).reduce((sum, e) => sum + e.amountMl, 0);
    if (total !== 2000) throw Error(`água ${total}`);
  });
  await context.close();
}

// ---------- Calorias ocultas: o prato sem kcal e a rosca P/C/G ----------
{
  const { page, context, errors } = await open(baseState({ hideCalories: true }));
  await check("calorias ocultas: o prato começa nas refeições, sem o cálculo", async () => {
    await expect(page.getByTestId("calories-total")).toHaveText("Calorias ocultas");
    await expect(plate(page)).toHaveAttribute("aria-label", /^2 refeições de \d\. Trocar o que o prato mostra$/);
    await expect(page.getByRole("button", { name: /Como calculamos/ })).toHaveCount(0);
    await shoot(page, "390-prato-seu-dia.png", page.getByTestId("one-stage"));
  });
  await check("calorias ocultas: nenhum kcal no Hoje (texto e nomes acessíveis)", async () => {
    await noKcal(page, "hoje");
  });
  await shoot(page, "390-hoje-seu-dia.png");
  await check('calorias ocultas: Diário com a rosca "Distribuição dos macros no dia" e sem kcal', async () => {
    await goTab(page, "Diário");
    await expect(diaryReady(page)).toBeVisible();
    await expect(
      page.getByRole("img", { name: /^Distribuição dos macros no dia: Proteína \d+%, Carboidratos \d+%, Gorduras \d+%$/ }),
    ).toBeVisible();
    for (const label of ["Proteína", "Carboidratos", "Gorduras"])
      await expect(page.getByTestId("macro-donut").getByText(label, { exact: true })).toBeVisible();
    await noKcal(page, "diário");
  });
  await shoot(page, "390-diario-rosca.png", page.getByTestId("diary-balance"));
  await check("calorias ocultas: sem erros de página nem de console", async () => {
    if (errors.length) throw Error(errors.join(" | "));
  });
  await context.close();
}

// ---------- Editar Hoje ----------
{
  const { page, context, errors } = await open(baseState({ homeLayout: "mood,habits" }));
  const editHome = async () => {
    if (!(await page.getByTestId("home-tools").isVisible())) await openRest(page);
    await page.getByRole("button", { name: "Editar Hoje", exact: true }).click();
    await expect(sheetTitle(page, "Editar Hoje")).toBeVisible();
  };
  const movePantryAndHideMood = async () => {
    await page.getByRole("button", { name: "Subir Despensa", exact: true }).click();
    await page.getByRole("switch", { name: "Mostrar Bem-estar", exact: true }).click();
    await expect(page.getByRole("switch", { name: "Mostrar Bem-estar", exact: true })).not.toBeChecked();
  };
  await openRest(page);
  const firstOrder = await toolOrder(page);
  await check("editar hoje: com o Bem-estar primeiro, os atalhos vêm antes dos combinados", async () => {
    if (!firstOrder.startsWith("mood,") || !firstOrder.endsWith("diet,pantry")) throw Error(firstOrder);
    const [deals, tools] = [await page.getByTestId("deals").boundingBox(), await page.getByTestId("home-tools").boundingBox()];
    if (!(tools.y < deals.y)) throw Error(`${tools.y} ${deals.y}`);
  });
  await check("editar hoje: só os combinados e os atalhos, com subir/descer (pontas desativadas, sem caneta neste perfil)", async () => {
    await editHome();
    await expect(page.getByText("A ordem da gaveta do Hoje.", { exact: true })).toBeVisible();
    await expect(page.getByRole("switch")).toHaveCount(5);
    for (const label of ["Refeições de hoje", "Água", "Medicação injetável"])
      await expect(page.getByRole("switch", { name: `Mostrar ${label}`, exact: true })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Subir Bem-estar", exact: true })).toBeDisabled();
    await expect(page.getByRole("button", { name: "Descer Despensa", exact: true })).toBeDisabled();
    await expect(page.getByRole("button", { name: "Descer Bem-estar", exact: true })).toBeEnabled();
    await movePantryAndHideMood();
  });
  await shoot(page, "390-editar-hoje.png");
  await check('editar hoje: "Salvar" reordena os atalhos e oculta o Bem-estar', async () => {
    await page.getByRole("button", { name: "Salvar", exact: true }).click();
    await expect(sheetTitle(page, "Editar Hoje")).toHaveCount(0);
    await expect(page.getByText("Hoje reorganizado.", { exact: true })).toBeVisible();
    await openRest(page);
    await expect(tool(page, "mood")).toHaveCount(0);
    const order = await toolOrder(page);
    if (!order.endsWith("pantry,diet")) throw Error(order);
    await closeRest(page);
  });
  await check('editar hoje: "Desfazer" devolve a ordem anterior', async () => {
    await toastWith(page, "Hoje reorganizado.").getByRole("button", { name: "Desfazer", exact: true }).click();
    await expect(page.getByText("Ordem anterior restaurada.", { exact: true })).toBeVisible();
    await openRest(page);
    await expect(tool(page, "mood")).toBeVisible();
    const order = await toolOrder(page);
    if (order !== firstOrder) throw Error(order);
  });
  await check('editar hoje: "Ordem padrão" volta à ordem original (Combinados primeiro; Bem-estar oculto)', async () => {
    await editHome();
    await page.getByRole("button", { name: "Ordem padrão", exact: true }).click();
    await expect(page.getByRole("button", { name: "Subir Combinados", exact: true })).toBeDisabled();
    await expect(page.getByRole("switch", { name: "Mostrar Bem-estar", exact: true })).not.toBeChecked();
    // Fechar sem salvar descarta o rascunho; a ordem salva continua.
    await closeSheet(page, "Editar Hoje");
    await openRest(page);
    await expect(tool(page, "mood")).toBeVisible();
    await editHome();
    await movePantryAndHideMood();
    await page.getByRole("button", { name: "Salvar", exact: true }).click();
    await expect(page.getByText("Hoje reorganizado.", { exact: true })).toBeVisible();
  });
  await check("editar hoje: sem erros de página nem de console", async () => {
    if (errors.length) throw Error(errors.join(" | "));
  });
  await check("editar hoje: profile.homeLayout gravado e mantido ao reabrir", async () => {
    const state = await readState(page, "layout");
    if (!/^-mood,habits,.*pantry,diet/.test(state.profile.homeLayout)) throw Error(state.profile.homeLayout);
    await page.goto(url);
    await expect(hojeReady(page)).toBeVisible({ timeout: 30000 });
    await openRest(page);
    await expect(tool(page, "mood")).toHaveCount(0);
    const order = await toolOrder(page);
    if (!order.endsWith("pantry,diet")) throw Error(order);
  });
  await context.close();
}
{
  const { page, context, errors } = await open(baseState({ homeLayout: "-water,-meals,-habits" }));
  await check("ordens antigas: Água e Refeições ocultas continuam na mesa; Combinados somem", async () => {
    await expect(cup(page)).toBeVisible();
    await expect(plate(page)).toBeVisible();
    await openRest(page);
    await expect(page.getByTestId("deals")).toHaveCount(0);
  });
  await check("ordens antigas: sem erros de página nem de console", async () => {
    if (errors.length) throw Error(errors.join(" | "));
  });
  await context.close();
}

await browser.close();
server.close();
rmSync(seedsDir, { recursive: true, force: true });
console.log(`${passed} de ${passed + failed} verificações passaram`);
if (failed) process.exit(1);
