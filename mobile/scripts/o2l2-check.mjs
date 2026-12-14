// Verificação da Evolução no export web do app, a 390, 360 e 320 px: o gráfico que segue o dedo e as setas, a meta que
// se arrasta e só vale depois de confirmada, os assuntos, os períodos, o calendário, os pratos do dia, "Pesagens", o "+"
// com o peso no anel, perfil sensível, primeira visita e calorias ocultas. Fotografa a tela a 390 px.
// Uso (na pasta mobile):
//   node node_modules/expo/bin/cli export --platform web --output-dir dist/o2l2
//   node --import tsx scripts/o2l2-check.mjs dist/o2l2
import { createServer } from "node:http";
import { readFileSync, existsSync, mkdirSync } from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { chromium, expect as baseExpect } from "@playwright/test";
import { localDate, shiftDate, uid } from "../../src/lib/domain.ts";
import { stateFixture } from "../../tests/fixtures.ts";
import { EVOLUCAO_TITLE } from "../../src/lib/copy.ts";
import { STAGE_RANGES } from "../../src/lib/evolution-stage.ts";

const target = path.resolve(process.argv[2] ?? "dist/o2l2");
const shots = path.resolve(process.argv[3] ?? path.join(target, "..", "o2l2-shots"));
mkdirSync(shots, { recursive: true });
const PORT = 3217;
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

/** Mesmo estado da verificação do web: 8 pesagens semanais de 76,4 a 72,4 kg, meta 66 kg. */
function richState(change = {}, weighIns = 8) {
  const state = stateFixture();
  const base = state.measurements[0];
  return {
    ...state,
    profile: { ...state.profile, goal: "perder", targetWeight: 66, ...change },
    measurements: Array.from({ length: weighIns }, (_, i) => ({
      ...base,
      id: uid(),
      date: shiftDate(today, -7 * (weighIns - 1 - i)),
      weight: Number((76.4 - (4 / 7) * i).toFixed(1)),
      waist: 88 - i * 0.7,
      hip: 102 - i * 0.4,
    })),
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

let seeds = 0;
async function open(state, width = 390) {
  const seedFile = path.join(shots, `seed-${++seeds}.sqlite`);
  const db = new DatabaseSync(seedFile);
  db.exec("DROP TABLE IF EXISTS storage; CREATE TABLE storage (key TEXT PRIMARY KEY NOT NULL, value TEXT); PRAGMA user_version=1;");
  db.prepare("INSERT INTO storage VALUES (?, ?)").run("webfit-personal-v1", JSON.stringify(state));
  db.close();
  const context = await browser.newContext({ viewport: { width, height: 844 } });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.route("**/api/**", (r) => r.abort("connectionrefused"));
  await page.goto(url);
  await expect(page.getByRole("button", { name: "Personalizar alimentação", exact: true })).toBeVisible({ timeout: 30000 });
  await page.goto(url + "/__blank");
  await page.evaluate(async (bytes) => {
    const dir = await (await navigator.storage.getDirectory()).getDirectoryHandle("expo-sqlite");
    for await (const entry of dir.values()) {
      if (entry.kind !== "file") continue;
      const content = new Uint8Array(await (await entry.getFile()).arrayBuffer());
      if (!new TextDecoder().decode(content.slice(0, 512)).split("\0")[0].endsWith("/ExpoSQLiteStorage")) continue;
      const writer = await entry.createWritable();
      const data = new Uint8Array(4096 + bytes.length);
      data.set(content.slice(0, 4096));
      data.set(bytes, 4096);
      await writer.write(data);
      await writer.close();
      return;
    }
    throw Error("Arquivo SQLite de teste não encontrado");
  }, [...readFileSync(seedFile)]);
  await page.goto(url + "/evolucao");
  await expect(page.getByRole("heading", { name: EVOLUCAO_TITLE, exact: true })).toBeVisible({ timeout: 30000 });
  await page.waitForTimeout(700);
  return { page, context, errors };
}

async function noSideScroll(page) {
  const overflow = await page.evaluate(() => {
    let inner = 0;
    for (const el of document.querySelectorAll("div")) {
      const style = getComputedStyle(el);
      if (style.overflowX === "auto" || style.overflowX === "scroll") inner = Math.max(inner, el.scrollWidth - el.clientWidth);
    }
    return { doc: document.documentElement.scrollWidth - window.innerWidth, inner };
  });
  if (overflow.doc > 0 || overflow.inner > 1) throw Error(`rolagem lateral: doc ${overflow.doc}, conteúdo ${overflow.inner}`);
}

const button = (page, name) => page.getByRole("button", { name, exact: true });
const slider = (page, name) => page.getByRole("slider", { name, exact: true });
/** Arrasta a partir do meio do elemento, em passos, como um dedo. */
async function drag(page, locator, { x = 0, y = 0 }) {
  const box = await locator.boundingBox();
  const [left, top] = [box.x + box.width / 2, box.y + box.height / 2];
  await page.mouse.move(left, top);
  await page.mouse.down();
  await page.mouse.move(left + x, top + y, { steps: 10 });
  await page.mouse.up();
}
/** Rola a tela até o topo e fotografa; `full` estica a janela até o fim do conteúdo rolável. */
async function shoot(page, file, full = false) {
  await page.evaluate(() => {
    for (const el of document.querySelectorAll("div")) if (el.scrollHeight > el.clientHeight + 4 && getComputedStyle(el).overflowY !== "visible") el.scrollTop = 0;
  });
  if (full) {
    const height = await page.evaluate(() => {
      let extra = 0;
      for (const el of document.querySelectorAll("div")) {
        const style = getComputedStyle(el);
        if (style.overflowY === "auto" || style.overflowY === "scroll") extra = Math.max(extra, el.scrollHeight - el.clientHeight);
      }
      return window.innerHeight + extra;
    });
    const { width } = page.viewportSize();
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(500);
    await page.screenshot({ path: path.join(shots, file) });
    await page.setViewportSize({ width, height: 844 });
    await page.waitForTimeout(300);
  } else await page.screenshot({ path: path.join(shots, file) });
}

for (const width of [390, 360, 320]) {
  const { page, context, errors } = await open(richState(), width);
  const value = page.getByTestId("stage-value");
  const read = page.getByTestId("stage-read");
  const chart = slider(page, "Peso: escolha o dia");
  const goal = slider(page, "Meta de peso");
  await check(`${width} peso: o de hoje, a variação desde o início e 8 pesagens na curva`, async () => {
    await expect(value).toHaveText("72,4");
    await expect(read).toContainText("hoje");
    await expect(read).toContainText("4,0");
    await expect(page.getByTestId("stage-dot")).toHaveCount(8);
    await expect(page.getByTestId("stage-eta")).toBeVisible();
    await noSideScroll(page);
  });
  if (width === 390) {
    await shoot(page, "390-top.png");
    await shoot(page, "390-full.png", true);
  }
  await check(`${width} peso: as setas andam por dia; entre duas pesagens o número é uma estimativa`, async () => {
    await chart.focus();
    await chart.press("ArrowLeft");
    await expect(read).toContainText("≈");
    await expect(chart).toHaveAttribute("aria-valuetext", /^ontem: cerca de .+ quilos, entre duas pesagens/);
    await chart.press("Home");
    await expect(value).toHaveText("76,4");
    await chart.press("End");
    await expect(value).toHaveText("72,4");
  });
  await check(`${width} peso: arrastar e tocar no gráfico escolhem o dia`, async () => {
    await drag(page, chart, { x: -100 });
    await expect(read).not.toContainText("hoje");
    const before = await chart.getAttribute("aria-valuetext");
    const box = await chart.boundingBox();
    await page.mouse.click(box.x + 40, box.y + box.height / 2);
    await expect(chart).not.toHaveAttribute("aria-valuetext", before);
    await chart.focus();
    await chart.press("End");
  });
  await check(`${width} meta: arrastar mostra "Salvar meta de …"; salvar e desfazer`, async () => {
    await expect(goal).toHaveAttribute("aria-valuenow", "66");
    await drag(page, goal, { y: -26 });
    await expect(goal).not.toHaveAttribute("aria-valuenow", "66");
    await noSideScroll(page);
    const save = page.getByRole("button", { name: /^Salvar meta de \d+,\d kg$/ });
    await save.click();
    await expect(save).toHaveCount(0);
    await expect(goal).not.toHaveAttribute("aria-valuenow", "66");
    await button(page, "Desfazer").click();
    await expect(goal).toHaveAttribute("aria-valuenow", "66");
  });
  await check(`${width} assuntos e períodos: um por vez, sem rolagem lateral`, async () => {
    for (const name of ["Calorias", "Água", "Proteína", "Sono", "Peso"]) {
      await button(page, name).click();
      await expect(button(page, name)).toHaveAttribute("aria-pressed", "true");
      await expect(slider(page, `${name}: escolha o dia`)).toBeVisible();
    }
    for (const { spoken } of STAGE_RANGES) {
      await button(page, spoken).click();
      await expect(button(page, spoken)).toHaveAttribute("aria-pressed", "true");
      await noSideScroll(page);
    }
  });
  await check(`${width} calendário: 28 círculos e as pesagens das 4 semanas`, async () => {
    await button(page, "Calendário").click();
    await expect(page.getByTestId("stage-cell")).toHaveCount(28);
    await expect(page.getByTestId("stage-aside")).toHaveText(/^4\/2\d$/);
    await noSideScroll(page);
    await button(page, "Desde o começo").click();
    await expect(page.getByTestId("stage-dot")).toHaveCount(8);
  });
  await check(`${width} "8 pesagens" abre a folha com a próxima pesagem e exclusão por data`, async () => {
    await button(page, "8 pesagens").click();
    await expect(page.getByRole("heading", { name: "Pesagens", exact: true })).toBeVisible();
    await expect(page.getByTestId("journey-next")).toBeVisible();
    await expect(page.getByRole("button", { name: /^Excluir medição \d{2}\/\d{2}\/\d{4}$/ })).toHaveCount(8);
    await button(page, "Fechar").click();
    await expect(page.getByRole("heading", { name: "Pesagens", exact: true })).toHaveCount(0);
  });
  await check(`${width} "+" registra o peso no anel: girar, passo de 0,1 kg e salvar`, async () => {
    await button(page, "Registrar pesagem").click();
    const dial = slider(page, "Girar para mudar o peso");
    const weight = page.getByLabel("Peso em kg", { exact: true });
    await expect(dial).toHaveAttribute("aria-valuetext", "72,4 quilos");
    await drag(page, dial, { x: 60, y: 20 });
    await expect(weight).not.toHaveValue("72,4");
    await weight.fill("71,8");
    await expect(dial).toHaveAttribute("aria-valuetext", "71,8 quilos");
    await button(page, "Diminuir 0,1 kg").click();
    await expect(weight).toHaveValue("71,7");
    await noSideScroll(page);
    await button(page, "Salvar peso").click();
    await expect(value).toHaveText("71,7");
  });
  await check(`${width}: sem erros de página`, async () => {
    if (errors.length) throw Error(errors.join(" | "));
  });
  await context.close();
}

// Perfil sensível: só o valor do peso.
{
  const { page, context, errors } = await open(richState({ eatingDisorder: "sim" }));
  await check("sensível: o peso de hoje, sem variação, meta, proteína nem medidas", async () => {
    await expect(page.getByTestId("stage-value")).toHaveText("72,4");
    await expect(page.getByTestId("stage-read")).not.toContainText("4,0");
    await expect(slider(page, "Meta de peso")).toHaveCount(0);
    await expect(page.getByTestId("stage-eta")).toHaveCount(0);
    for (const name of ["Definir meta de peso", "Proteína", "Medidas", "Registrar medidas"]) await expect(button(page, name)).toHaveCount(0);
  });
  await shoot(page, "390-sensivel.png");
  await check("sensível: sem erros de página", async () => {
    if (errors.length) throw Error(errors.join(" | "));
  });
  await context.close();
}

// Primeira visita: uma pesagem só.
{
  const { page, context, errors } = await open(richState({}, 1));
  const rings = page.getByRole("group", { name: "Sua linha de partida", exact: true });
  await check("primeira visita: três anéis com o que falta; sem arco em 0 de 3", async () => {
    await expect(rings.getByRole("button")).toHaveCount(3);
    await expect(rings.getByRole("button").first()).toHaveAttribute("aria-label", /: 1 de 2$/);
    const arcs = await rings.evaluate((el) => [...el.querySelectorAll('[data-testid="start-ring"]')].map((ring) => ring.querySelectorAll("path").length));
    if (arcs.join() !== "2,1,1") throw Error(`caminhos por anel: ${arcs.join()}`);
  });
  await check('primeira visita: o anel "Água" abre o registro de água', async () => {
    await rings.getByRole("button").last().click();
    await expect(button(page, "Salvar")).toBeVisible();
    await button(page, "Fechar").first().click();
  });
  await shoot(page, "390-partida.png");
  await check("primeira visita: sem erros de página", async () => {
    if (errors.length) throw Error(errors.join(" | "));
  });
  await context.close();
}

// Com registros: 6 dos 7 dias com refeição e água (anteontem sem nada), com e sem calorias à vista.
for (const hideCalories of [false, true]) {
  const label = hideCalories ? "calorias ocultas" : "com registros";
  const state = richState({ hideCalories });
  const food = { id: "f-arroz", name: "Arroz", category: "Cereais", caloriesPer100g: 130, proteinPer100g: 2.5, carbsPer100g: 28, fatPer100g: 0.3, source: "TACO" };
  const entry = (date, type, extra) => ({
    id: uid(),
    userId: state.userId,
    date,
    time: "12:00",
    createdAt: `${date}T12:00:00.000Z`,
    updatedAt: `${date}T12:00:00.000Z`,
    type,
    title: type === "agua" ? "Água" : "Almoço",
    description: "",
    ...extra,
  });
  const diary = [0, 1, 3, 4, 5, 6].flatMap((back, i) => {
    const date = shiftDate(today, -back);
    return [
      entry(date, "refeicao", { categoryTag: "Almoço", calories: 1200 + i * 120, macros: { protein: 70 + i * 6, carbs: 150, fat: 40 }, items: [{ food, grams: 100 }] }),
      entry(date, "agua", { amountMl: 1500 + i * 150 }),
    ];
  });
  const { page, context, errors } = await open({ ...state, diary });
  await check(`${label}: ${hideCalories ? '"Refeições" no lugar de "Calorias", sem "kcal"' : "sete barras, a média e o travessão no dia sem registro"}`, async () => {
    const name = hideCalories ? "Refeições" : "Calorias";
    await button(page, name).click();
    await button(page, "Últimos 7 dias").click();
    await expect(page.getByTestId("stage-bar")).toHaveCount(7);
    await expect(page.getByTestId("stage-aside")).toHaveText(/^média /);
    const chart = slider(page, `${name}: escolha o dia`);
    await chart.focus();
    await chart.press("ArrowLeft");
    await chart.press("ArrowLeft");
    await expect(page.getByTestId("stage-value")).toHaveText("—");
    await chart.press("End");
    if (hideCalories && /kcal|calorias/i.test(await page.locator("body").innerText())) throw Error("calorias na tela");
  });
  await check(`${label}: tocar no prato do almoço mostra o que teve; a seta abre o dia no Diário`, async () => {
    const table = page.getByRole("region", { name: "Pratos de hoje", exact: true });
    const lunch = table.getByRole("button", { name: /^Almoço/ });
    await lunch.click();
    await expect(lunch).toHaveAttribute("aria-pressed", "true");
    const info = page.getByTestId("day-dish-info");
    await expect(info).toContainText("Almoço");
    if (hideCalories) await expect(info).not.toContainText("kcal");
    else await expect(info).toContainText("1.200 kcal");
    if (!hideCalories) await shoot(page, "390-pratos.png");
    await button(page, "Abrir hoje no Diário").click();
    await expect(page).toHaveURL(/\/diario/);
  });
  await check(`${label}: sem erros de página`, async () => {
    if (errors.length) throw Error(errors.join(" | "));
  });
  await context.close();
}

await browser.close();
server.close();
console.log(`${passed} de ${passed + failed} verificações passaram`);
if (failed) process.exit(1);
