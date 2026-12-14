// O agente ao longo do dia no export web do app: o balão do Hoje (pontos, digitação, respostas, comentário do registro),
// o balão nas outras abas, a conversa que anota sem IA (água na hora, refeição com o "sim", desfazer) e a barra de
// energia da Dieta. A 390 e 320 px. Fotografa as telas na pasta indicada.
// Uso (na pasta mobile):
//   node node_modules/expo/bin/cli export --platform web --output-dir dist/conversa
//   node --import tsx scripts/conversa-check.mjs dist/conversa [pasta-das-fotos]
import { createServer } from "node:http";
import { readFileSync, existsSync, mkdirSync, mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { chromium, expect as baseExpect } from "@playwright/test";
import { AI_CONSENT_VERSION } from "../../src/lib/consent.ts";
import { createDietPlan } from "../../src/lib/diet.ts";
import { localDate } from "../../src/lib/domain.ts";
import { stateSchema } from "../../src/types.ts";
import { stateFixture } from "../../tests/fixtures.ts";
import { DIET_PLAN_V2, DIET_REPLY } from "../../tests/structured-fixtures.ts";
import { goTab } from "./home-nav.mjs";

const target = path.resolve(process.argv[2] ?? "dist/conversa");
const shots = path.resolve(process.argv[3] ?? path.join(target, "..", "conversa-shots"));
mkdirSync(shots, { recursive: true });
const seedsDir = mkdtempSync(path.join(os.tmpdir(), "conversa-seed-"));
const PORT = 3247;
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

const at = (time) => new Date(`${today}T${time}:00`);
const food = (alimento, gramas) => ({ alimento, medidaCaseira: "1 porção", gramas, trocas: [] });
const meal = (slot, horario, itens) => ({ slot, horario, itens });
const PLAN = {
  ...DIET_PLAN_V2,
  refeicoes: [
    meal("cafe_da_manha", "07:30", [food("Pão francês", 50), food("Ovo de galinha cozido", 100)]),
    meal("almoco", "12:30", [food("Arroz branco cozido", 150), food("Feijão carioca cozido", 100), food("Peito de frango grelhado", 120)]),
    meal("jantar", "19:30", [food("Batata cozida", 150), food("Peito de frango grelhado", 120)]),
  ],
};
/** Meio-dia e cinquenta, água em dia e o almoço do plano ainda sem registro. */
function planState(changes = {}) {
  const base = stateFixture();
  const profile = { ...base.profile, manualWater: 2000, ...changes };
  const stamp = at("11:50").toISOString();
  return stateSchema.parse({
    ...base,
    profile,
    habits: [],
    goalHistory: [{ date: today, profile }],
    diary: [{ id: "agua", userId: base.userId, date: today, time: "11:50", type: "agua", title: "Água", description: "", amountMl: 1500, createdAt: stamp, updatedAt: stamp }],
    dietPlan: { ...createDietPlan({ ...DIET_REPLY, structured: { kind: "diet", plan: PLAN } }, profile), createdAt: at("06:00").toISOString() },
  });
}
/** Conversa vazia, com a IA autorizada: o que o app resolve sozinho não pode virar pedido. */
function talkState() {
  const base = stateFixture();
  return stateSchema.parse({ ...base, diary: [], messages: [], profile: { ...base.profile, consentAi: true, aiConsentVersion: AI_CONSENT_VERSION } });
}

// ---------- Harness ----------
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
const cors = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "*",
  "access-control-allow-methods": "GET, POST, OPTIONS",
};
const hojeReady = (page) => page.getByTestId("one-stage");

let seeds = 0;
/**
 * Abre o app com o estado gravado no SQLite do navegador e vai para a rota pedida. Sem `agent`, as
 * chamadas ao servidor são recusadas; com ele, o servidor responde pronto e `agent(route, body)`
 * atende /api/agent.
 */
async function open(state, { width = 390, route = "/", ready = hojeReady, agent, reducedMotion = "reduce", time = "12:50" } = {}) {
  const seedFile = path.join(seedsDir, `seed-${++seeds}.sqlite`);
  const db = new DatabaseSync(seedFile);
  db.exec("DROP TABLE IF EXISTS storage; CREATE TABLE storage (key TEXT PRIMARY KEY NOT NULL, value TEXT); PRAGMA user_version=1;");
  db.prepare("INSERT INTO storage VALUES (?, ?)").run("webfit-personal-v1", JSON.stringify(state));
  db.close();
  const context = await browser.newContext({ viewport: { width, height: 844 }, reducedMotion });
  const page = await context.newPage();
  await page.clock.setFixedTime(at(time));
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error" && !/Failed to load resource/.test(message.text())) errors.push(message.text());
  });
  await page.route("**/api/**", async (r) => {
    const request = r.request();
    if (!agent) return r.abort("connectionrefused");
    if (request.method() === "OPTIONS") return r.fulfill({ status: 204, headers: cors });
    const pathname = new URL(request.url()).pathname;
    if (pathname === "/api/status")
      return r.fulfill({ json: { ready: true, token: "test-token", providers: { anthropic: true, deepseek: false, openai: false } }, headers: cors });
    if (pathname === "/api/agent") return agent(r, request.postDataJSON());
    return r.abort("blockedbyclient");
  });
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
  await expect(ready(page)).toBeVisible({ timeout: 30000 });
  return { page, context, errors };
}


const noErrors = (errors) => {
  if (errors.length) throw Error(errors.join(" | "));
};
const button = (page, name) => page.getByRole("button", { name, ...(typeof name === "string" ? { exact: true } : {}) });
const shoot = (page, name) => page.screenshot({ path: path.join(shots, name) });
const ASK = "Como foi o seu almoço? No plano: arroz branco, feijão e peito de frango.";

// ---------- O balão do Hoje ----------
{
  const { page, context, errors } = await open(planState(), { reducedMotion: "no-preference" });
  const card = page.getByTestId("next-step");
  await check("balão: pensa, digita, e o plano espera o sim no prato", async () => {
    await page.reload();
    await expect(page.getByTestId("talk-dots").first()).toBeVisible({ timeout: 30000 });
    await shoot(page, "390-balao-pontos.png");
    await expect(card.getByText(ASK, { exact: true })).toBeVisible();
    await expect(page.getByTestId("plate-food")).toHaveCount(3);
    await expect(button(page, "Comi isso")).toBeEnabled();
    await page.waitForTimeout(2600);
    await shoot(page, "390-balao-respostas.png");
  });
  await check('balão: "Comi isso" anota os três alimentos do plano e o agente comenta', async () => {
    await button(page, "Comi isso").click();
    await expect(page.getByTestId("plate-center")).toBeVisible();
    await expect(page.getByTestId("day-thread").getByRole("button", { name: /^Almoço, 12:50: / })).toBeVisible();
    await expect(page.getByText(/^Anotado: \d+ g de proteína\./).first()).toBeVisible();
    await shoot(page, "390-balao-comentario.png");
  });
  await check("balão: depois do comentário, o assunto é outro", async () => {
    await expect(card.getByText(/^Anotado/)).toHaveCount(0, { timeout: 12000 });
    await expect(card.getByText(/almoço\?/)).toHaveCount(0);
  });
  await check("balão: sem erros de página nem de console", async () => noErrors(errors));
  await context.close();
}
{
  const { page, context, errors } = await open(planState({ pregnancy: "gestacao" }));
  await check("reduzir movimento: frase e respostas inteiras; gestação: comentário sem números", async () => {
    await expect(button(page, "Comi isso")).toBeVisible();
    await button(page, "Comi isso").click();
    await expect(page.getByText("Anotado. Bom apetite!", { exact: true }).first()).toBeVisible();
    noErrors(errors);
  });
  await context.close();
}
{
  const { page, context, errors } = await open(planState(), { route: "/evolucao", ready: (p) => p.getByRole("heading", { name: "Evolução", exact: true }).first() });
  await check("outra aba: o balão sai na hora da refeição e leva ao Hoje", async () => {
    const peek = page.getByTestId("guide-peek");
    await expect(peek).toContainText("Como foi o seu almoço?");
    const box = await peek.boundingBox();
    if (box.x < 0 || box.x + box.width > 390 || box.y + box.height > 844) throw Error(JSON.stringify(box));
    await shoot(page, "390-balao-outra-aba.png");
    await peek.getByRole("button").first().click();
    await expect(button(page, "Comi isso")).toBeVisible();
    noErrors(errors);
  });
  await context.close();
}

// ---------- Sem lugar vazio: em cima (cabeçalho → fala → mesa) e no fim de cada aba ----------
/** Espaço em branco depois do último conteúdo da aba, com a tela rolada até o fim. */
const endGap = (page) =>
  page.evaluate(() => {
    // No Hoje a barra é a da mesa; nas outras abas, a de navegação.
    const bars = [...document.querySelectorAll('[data-testid="dock"], [role="tablist"]')].map((el) => el.getBoundingClientRect()).filter((box) => box.height && box.bottom > innerHeight - 40);
    const bar = bars[0].top;
    const scroller = [...document.querySelectorAll("*")].find((el) => {
      const box = el.getBoundingClientRect();
      return box.height > 300 && el.scrollHeight > el.clientHeight + 20 && /auto|scroll/.test(getComputedStyle(el).overflowY);
    });
    // Tela curta: cabe inteira, sem fim para rolar.
    if (!scroller) return null;
    scroller.scrollTop = scroller.scrollHeight;
    const last = Math.max(...[...scroller.firstElementChild.children].map((el) => el.getBoundingClientRect().bottom));
    return Math.round(bar - last);
  });
const MAX_GAP = 32;
for (const width of [390, 320]) {
  // Uma condição de saúde sem meta digitada: a meta cautelosa da anamnese, como no aparelho de quem apontou os vazios.
  const { page, context, errors } = await open(planState({ conditions: "", conditionTags: ["doenca_renal"], manualCalories: undefined }), { width, time: "21:40" });
  await check(`sem vazio (${width}): a fala começa junto do cabeçalho e a mesa vem logo abaixo`, async () => {
    const boxOf = async (id) => page.getByTestId(id).first().boundingBox();
    const bell = await page.getByRole("button", { name: "Meu perfil", exact: true }).first().boundingBox();
    const say = await boxOf("next-step-title");
    const cloth = await boxOf("one-stage");
    // Com resposta de um toque, é ela que encosta na mesa; sem, o próprio balão.
    const replies = (await page.getByTestId("guide-replies").count()) ? await boxOf("guide-replies") : say;
    if (say.y - (bell.y + bell.height) > MAX_GAP) throw Error(`acima da fala: ${say.y - (bell.y + bell.height)}`);
    if (cloth.y - (replies.y + replies.height) > MAX_GAP) throw Error(`acima da mesa: ${cloth.y - (replies.y + replies.height)}`);
    await shoot(page, `${width}-hoje-topo.png`);
  });
  await check(`sem vazio (${width}): o fim de cada aba encosta na barra`, async () => {
    const gaps = {};
    for (const tab of ["Hoje", "Diário", "Evolução", "Meu espaço"]) {
      await goTab(page, tab);
      await page.waitForTimeout(500);
      gaps[tab] = await endGap(page);
      await shoot(page, `${width}-fim-${tab.replace(/\W/g, "")}.png`);
    }
    console.log(`  ${JSON.stringify(gaps)}`);
    for (const [tab, gap] of Object.entries(gaps)) if (gap !== null && (gap > MAX_GAP || gap < 12)) throw Error(`${tab}: ${gap}px`);
    noErrors(errors);
  });
  await context.close();
}

{
  // Dia em branco, sem dieta: a fala cabe numa linha. O lugar dela encolhe junto.
  const { page, context, errors } = await open(talkState());
  await check("sem vazio: a fala de uma linha encosta no cabeçalho", async () => {
    const bell = await page.getByRole("button", { name: "Meu perfil", exact: true }).first().boundingBox();
    const say = await page.getByTestId("start-title").first().boundingBox();
    if (say.height > 60) throw Error(`a fala tem mais de uma linha: ${say.height}`);
    if (say.y - (bell.y + bell.height) > MAX_GAP) throw Error(`acima da fala: ${say.y - (bell.y + bell.height)}`);
    await shoot(page, "390-hoje-uma-linha.png");
    noErrors(errors);
  });
  await context.close();
}
{
  const { page, context, errors } = await open(planState());
  await check("sem vazio: com a fala em duas linhas, o comentário da água não move a mesa", async () => {
    const before = await page.getByTestId("one-stage").boundingBox();
    await page.getByRole("button", { name: /^Água: .*Adicionar \d+ ml/ }).first().click();
    await expect(page.getByText(/^Mais \d+ ml\./).first()).toBeVisible();
    const after = await page.getByTestId("one-stage").boundingBox();
    await shoot(page, "390-hoje-comentario-agua.png");
    if (Math.abs(before.y - after.y) > 1) throw Error(`a mesa andou ${after.y - before.y}px`);
    noErrors(errors);
  });
  await context.close();
}

// ---------- A conversa ----------
const field = (page) => page.getByLabel("Mensagem para o agente", { exact: true });
const tell = async (page, text) => {
  await field(page).fill(text);
  await button(page, "Enviar mensagem").click();
  await expect(field(page)).toHaveValue("");
};
for (const width of [390, 320]) {
  const calls = [];
  const { page, context, errors } = await open(talkState(), {
    width,
    route: "/agente",
    time: "12:31",
    ready: field,
    agent: (route, body) => (calls.push(body), route.abort("blockedbyclient")),
  });
  await check(`conversa (${width}): água entra na hora; os ovos esperam o sim`, async () => {
    await tell(page, "Comi dois ovos mexidos e bebi 400 ml.");
    await expect(button(page, "Desfazer água, 400 ml")).toBeVisible();
    await expect(page.getByText("Ovos mexidos no almoço?", { exact: true })).toBeVisible();
    await shoot(page, `${width}-conversa-pergunta.png`);
    await button(page, "Anotar").click();
    await expect(button(page, "Desfazer refeição, Almoço, 12:31")).toBeVisible();
  });
  await check(`conversa (${width}): desfazer a água, sem nenhum pedido à IA e sem rolagem lateral`, async () => {
    await button(page, "Desfazer água, 400 ml").click();
    await expect(button(page, "Desfazer água, 400 ml")).toHaveCount(0);
    if (calls.length) throw Error(`${calls.length} pedido(s)`);
    const extra = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    if (extra > 0) throw Error(`sobra ${extra}px`);
    noErrors(errors);
  });
  await shoot(page, `${width}-conversa.png`);
  await context.close();
}

// ---------- Dieta: gasto e meta na barra ----------
for (const width of [390, 320]) {
  const { page, context, errors } = await open(planState(), { width, route: "/dieta", ready: (p) => p.getByTestId("plan-energy-bar") });
  await check(`dieta (${width}): tocar no almoço da barra mostra a proteína dele`, async () => {
    await shoot(page, `${width}-dieta-barra.png`);
    const lunch = page.getByTestId("plan-energy-bar").getByRole("button", { name: /^Almoço: \d+ kcal, \d+ g de proteína$/ });
    await expect(page.getByText("meta do dia").first()).toBeVisible();
    await lunch.click();
    await expect(page.getByText(/almoço, \d+ g de proteína/).first()).toBeVisible();
    await shoot(page, `${width}-dieta-barra-almoco.png`);
    noErrors(errors);
  });
  await context.close();
}

await browser.close();
server.close();
rmSync(seedsDir, { recursive: true, force: true });
console.log(`\n${passed} verificações passaram, ${failed} falharam. Fotos em ${shots}`);
process.exit(failed ? 1 : 0);
