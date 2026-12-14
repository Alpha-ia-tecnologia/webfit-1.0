// Verificação da Onda 2 · Lote 4 (Diário e Hoje) no export web do app, a 390 e 360 px (e os dias do
// Hoje a 320): faixa da semana (7 dias, anéis de presença, nomes acessíveis, deslizar ±7 dias,
// calendário), Diário
// em linhas (subtotal só com 2+ registros, refeições por registrar na ordem do dia, linha que abre com
// Editar/Repetir/Excluir/Adicionar + Desfazer), uma linha de água (10 copos, "+", registros ao abrir), bem-estar,
// aplicações, busca em todo o histórico, faixa fixa do balanço, calorias ocultas, Hoje com os alimentos no prato
// e os últimos 7 dias (que trocam a mesa e levam ao Diário), o cumprimento num dia em branco, registro rápido (grade 3×2, Aplicação só com caneta, Peso ±0,1 kg + Desfazer,
// Repetir + Desfazer, Foto do prato) e as datas
// (de volta ao Hoje, o registro rápido usa hoje). Fotografa as telas na pasta indicada.
// Uso (na pasta mobile):
//   node node_modules/expo/bin/cli export --platform web --output-dir dist/o2l4
//   node --import tsx scripts/o2l4-check.mjs dist/o2l4 [pasta-das-fotos]
import { createServer } from "node:http";
import { readFileSync, existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { chromium, expect as baseExpect } from "@playwright/test";
import { formatDate, localDate, localTime, mealTotals, shiftDate } from "../../src/lib/domain.ts";
import { dayPeriod, mealSummary, mealWord } from "../../src/lib/diary-day.ts";
import { fmtKcal, fmtNumber } from "../../src/lib/format.ts";
import { injectionDetail, injectionTitle } from "../../src/lib/injection.ts";
import { defaultMealCategory } from "../../src/lib/meals.ts";
import { humanDate, longDate } from "../../src/lib/today.ts";
import { mesa } from "../../src/design/tokens.ts";
import { diarySchema } from "../../src/types.ts";
import { stateFixture } from "../../tests/fixtures.ts";
import { goTab, openPastDay, openQuick, openWeek } from "./home-nav.mjs";

const target = path.resolve(process.argv[2] ?? "dist/o2l4");
const shots = path.resolve(process.argv[3] ?? path.join(target, "..", "o2l4-shots"));
mkdirSync(shots, { recursive: true });
const seedsDir = mkdtempSync(path.join(os.tmpdir(), "o2l4-seed-"));
const PORT = 3219;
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
const old = shiftDate(today, -3);
/** Um dos últimos 7 dias, na faixa do Hoje. */
const weekPast = shiftDate(today, -2);
const taco = JSON.parse(readFileSync(new URL("../../src/data/foods.json", import.meta.url), "utf8"));
const food = (name) => {
  const found = taco.find((f) => f.name === name);
  if (!found) throw Error(`sem ${name} na TACO`);
  return found;
};
const ARROZ = food("Arroz, integral, cozido");
const FEIJAO = food("Feijão, carioca, cozido");
const ALFACE = food("Alface, crespa, crua");
const PAO = food("Pão, trigo, francês");
const OVO = food("Ovo, de galinha, inteiro, cozido/10minutos");
const FRANGO = food("Frango, peito, sem pele, grelhado");
/** PNG de 1 × 1 px para a "Foto do prato". */
const PHOTO = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);

function entry(fields) {
  return diarySchema.parse({
    userId: "local",
    createdAt: `${fields.date}T${fields.time}:00.000Z`,
    updatedAt: `${fields.date}T${fields.time}:00.000Z`,
    description: "",
    ...fields,
  });
}
const meal = (id, date, time, category, items) =>
  entry({ id, date, time, type: "refeicao", title: category, categoryTag: category, items, ...mealTotals(items) });
const water = (id, date, time, amountMl) => entry({ id, date, time, type: "agua", title: "Água", amountMl });
const MEALS = {
  cafe: meal("cafe", today, "07:30", "Café da manhã", [
    { food: PAO, grams: 50 },
    { food: OVO, grams: 50 },
  ]),
  almoco1: meal("almoco-1", today, "12:00", "Almoço", [
    { food: ARROZ, grams: 100 },
    { food: FEIJAO, grams: 100 },
    { food: ALFACE, grams: 30 },
  ]),
  almoco2: meal("almoco-2", today, "12:40", "Almoço", [{ food: ARROZ, grams: 50 }]),
  jantarAntigo: meal("jantar-antigo", old, "20:00", "Jantar", [
    { food: ARROZ, grams: 80 },
    { food: FRANGO, grams: 100 },
  ]),
};

/** Café e dois almoços hoje, jantar há 3 dias, 750 ml de água, bem-estar 4/5 e um combinado feito hoje. */
function richState(change = {}, extra = {}) {
  const state = stateFixture();
  const diary = [
    ...Object.values(MEALS),
    water("agua-1", today, "08:00", 250),
    water("agua-2", today, "10:00", 500),
    entry({ id: "bem-1", date: today, time: "09:00", type: "bem_estar", title: "Bem-estar", rating: 4, sleepHours: 7 }),
  ].map((e) => ({ ...e, userId: state.userId }));
  return {
    ...state,
    profile: { ...state.profile, ...change },
    diary,
    habits: [
      {
        id: "h1",
        title: "Caminhar depois do almoço",
        timeOfDay: "13:00",
        createdDate: shiftDate(today, -10),
        completedDates: [today],
      },
    ],
    ...extra,
  };
}
/** Sem nenhum registro hoje (o jantar de 3 dias atrás continua). */
const blankState = (change = {}) => {
  const state = richState(change);
  return { ...state, diary: state.diary.filter((e) => e.date !== today), habits: [] };
};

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
/** Abre o app com o estado gravado no SQLite do navegador e vai para a rota pedida. */
async function open(state, { width = 390, route = "/", ready } = {}) {
  const seedFile = path.join(seedsDir, `seed-${++seeds}.sqlite`);
  const db = new DatabaseSync(seedFile);
  db.exec("DROP TABLE IF EXISTS storage; CREATE TABLE storage (key TEXT PRIMARY KEY NOT NULL, value TEXT); PRAGMA user_version=1;");
  db.prepare("INSERT INTO storage VALUES (?, ?)").run("webfit-personal-v1", JSON.stringify(state));
  db.close();
  const context = await browser.newContext({ viewport: { width, height: 844 } });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  // As chamadas ao agente são recusadas de propósito; o resto do console precisa ficar limpo.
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
  await expect(ready ? ready(page) : page.getByTestId("one-stage")).toBeVisible({ timeout: 30000 });
  await page.waitForTimeout(600);
  return { page, context, errors };
}
const diaryReady = (page) => page.getByRole("heading", { name: "Diário", exact: true });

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

/** Sem rolagem lateral: nem o documento nem elemento algum passa da largura da tela. */
async function noSideScroll(page) {
  const problem = await page.evaluate(() => {
    const doc = document.documentElement.scrollWidth - window.innerWidth;
    // O fio do dia rola por dentro, de propósito.
    const isThread = (el) => !!el.closest('[data-testid="day-thread"]');
    if (doc > 0) return `documento ${doc}px`;
    for (const el of document.querySelectorAll("body *")) {
      const rect = el.getBoundingClientRect();
      if (!rect.width || !rect.height || isThread(el)) continue;
      const style = getComputedStyle(el);
      if (style.visibility === "hidden" || style.opacity === "0") continue;
      if (rect.right > window.innerWidth + 1 || rect.left < -1)
        return `${el.tagName} ${(el.getAttribute("aria-label") ?? el.textContent ?? "").slice(0, 40)} ${Math.round(rect.left)}..${Math.round(rect.right)}`;
    }
    for (const el of document.querySelectorAll("div")) {
      if (isThread(el)) continue;
      const style = getComputedStyle(el);
      if ((style.overflowX === "auto" || style.overflowX === "scroll") && el.scrollWidth - el.clientWidth > 1)
        return `rolagem interna ${el.scrollWidth - el.clientWidth}px`;
    }
    return "";
  });
  if (problem) throw Error(`rolagem lateral: ${problem}`);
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
const toastWith = (page, message) => page.getByText(message, { exact: true }).locator("xpath=..");
async function undo(page, message) {
  await toastWith(page, message).getByRole("button", { name: "Desfazer", exact: true }).click();
}
/** Rola o conteúdo da tela com a roda do mouse (dy > 0 = para baixo), como um gesto de rolagem. */
async function wheel(page, dy) {
  await page.mouse.move(195, 420); // dentro da lista mesmo na tela mais baixa, fora da barra de abas
  await page.mouse.wheel(0, dy);
  await page.waitForTimeout(450);
}
/** Fecha o painel pelo "Fechar" do próprio cabeçalho e espera ele sumir (o esmaecimento leva 0,3 s). */
async function closeSheet(page, title) {
  const heading = page.getByRole("heading", { name: title, exact: true });
  await heading.locator("xpath=..").getByRole("button", { name: "Fechar", exact: true }).click();
  await expect(heading).toHaveCount(0);
}
/** Arrasta na horizontal sobre a faixa da semana (dx < 0 = para a esquerda). */
async function swipe(page, group, dx) {
  const box = await group.boundingBox();
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  for (let i = 1; i <= 10; i++) await page.mouse.move(x + (dx * i) / 10, y + 1);
  await page.mouse.up();
  await page.waitForTimeout(300);
}
const rgb = (hex) => {
  const n = parseInt(hex.slice(1), 16);
  return `rgb(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255})`;
};
/** O Diário está neste dia: ele vem marcado na semana e, se não for hoje, por extenso ao lado do título (como o web). */
async function onDay(page, date) {
  // As abas ficam montadas: a semana do Hoje tem os mesmos dias.
  await expect(diaryWeek(page).getByTestId(`week-chip-${date}`)).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText(longDate(date), { exact: true })).toHaveCount(date === today ? 0 : 1);
}
/** A linha de um registro do Diário; tocar nela abre os fatos e as ações. */
const line = (page, id) => page.getByTestId(`diary-entry-${id}`);
const openLine = (page, id) => line(page, id).getByRole("button").first().click();
const diaryWeek = (page) => page.getByRole("group", { name: "Escolher o dia" });
/** O cumprimento do dia em branco: a frase inteira é o botão. */
const startLine = (page) => page.getByTestId("start-card").getByRole("button").first();
/** Aplicação de hoje para quem usa caneta. */
const INJECTION = {
  id: "inj-1",
  userId: "local",
  date: today,
  time: "08:30",
  createdAt: `${today}T08:30:00.000Z`,
  updatedAt: `${today}T08:30:00.000Z`,
  medication: "Semaglutida",
  concentrationMgPerMl: 5,
  syringeUnits: 100,
  units: 10,
  volumeMl: 0.1,
  doseMg: 0.5,
  site: "abdomen",
  notes: "",
};
const INJ_TITLE = injectionTitle(INJECTION);
const PEN = { weightLossPen: "sim", weightLossPenName: "Semaglutida", weightLossPenDose: "0,5 mg", weightLossPenPerMonth: 4 };
const sheetTitle = (page, title) => page.getByRole("heading", { name: title, exact: true });
async function shoot(page, file) {
  // Painéis e a faixa entram com esmaecimento: a foto espera a animação terminar.
  await page.waitForTimeout(450);
  await page.screenshot({ path: path.join(shots, file) });
}

// ---------- Diário (390 px): semana, grupos, água, bem-estar, busca, faixa ----------
{
  const { page, context, errors } = await open(richState(), { route: "/diario", ready: diaryReady });
  await shoot(page, "390-diario-topo.png");
  await check("semana: 7 dias na faixa do Diário, hoje com aria-current=date", async () => {
    await expect(diaryWeek(page).getByRole("button")).toHaveCount(7);
    await expect(page.getByTestId(`week-chip-${today}`)).toHaveAttribute("aria-current", "date");
    await expect(page.getByTestId(`week-chip-${old}`)).not.toHaveAttribute("aria-current", "date");
  });
  await check('semana: nome acessível com "com água, refeição e combinado" e nunca só "Hoje"', async () => {
    await expect(page.getByTestId(`week-chip-${today}`)).toHaveAttribute("aria-label", /^Hoje, .+, com água, refeição e combinado$/);
    await expect(page.getByTestId(`week-chip-${old}`)).toHaveAttribute("aria-label", /^[a-zçá-]+, \d{1,2} de [a-zç]+, com refeição$/);
    await expect(page.getByTestId(`week-chip-${shiftDate(today, -1)}`)).toHaveAttribute("aria-label", /^[a-zçá-]+, \d{1,2} de [a-zç]+$/);
    await expect(diaryWeek(page).getByRole("button", { name: "Hoje", exact: true })).toHaveCount(0);
  });
  await check("semana (Diário): o dia aberto em amarelo e nenhuma marca de falta nos outros", async () => {
    const circle = (date) => page.getByTestId(`week-chip-${date}`).evaluate((el) => getComputedStyle(el.lastElementChild).backgroundColor);
    if ((await circle(today)) !== rgb(mesa.sun)) throw Error(`dia aberto: ${await circle(today)}`);
    const yesterday = shiftDate(today, -1);
    if ((await circle(yesterday)) !== "rgba(0, 0, 0, 0)") throw Error(`outro dia: ${await circle(yesterday)}`);
    const empty = await page.getByTestId(`week-chip-${yesterday}`).evaluate((el) => el.innerText);
    if (/[×✕✗]|\bx\b/i.test(empty.replace(/\d/g, ""))) throw Error(`marca de falta: ${empty}`);
  });
  await check("semana: dia escolhido com aria-pressed=true; os outros false", async () => {
    await expect(page.getByTestId(`week-chip-${today}`)).toHaveAttribute("aria-pressed", "true");
    await expect(diaryWeek(page).locator('[aria-pressed="false"]')).toHaveCount(6);
  });
  await check("diário: uma linha por refeição, na ordem do dia, com as que faltam no meio", async () => {
    const names = await page
      .getByRole("button", { name: /^(Adicionar (café|lanche|almoço|jantar)|Café da manhã, |1[0-9]:\d{2}, )/ })
      .evaluateAll((els) => els.map((el) => el.getAttribute("aria-label")));
    const kcal = (m) => fmtKcal(m.calories);
    const expected = [
      `Café da manhã, 07:30, ${mealSummary(MEALS.cafe).sentence}, ${kcal(MEALS.cafe)}`,
      "Adicionar lanche da manhã",
      `12:00, ${mealSummary(MEALS.almoco1).sentence}, ${kcal(MEALS.almoco1)}`,
      `12:40, ${mealSummary(MEALS.almoco2).sentence}, ${kcal(MEALS.almoco2)}`,
      "Adicionar lanche da tarde",
      "Adicionar jantar",
    ];
    if (names.join("|") !== expected.join("|")) throw Error(names.join("|"));
  });
  await check("diário: subtotal só no Almoço, que tem 2 registros", async () => {
    await expect(page.getByTestId("diary-group")).toHaveCount(1);
    await expect(page.getByTestId("diary-group").getByRole("heading", { name: "Almoço", exact: true })).toBeVisible();
    await expect(page.getByTestId("diary-subtotal")).toHaveText(fmtNumber(MEALS.almoco1.calories + MEALS.almoco2.calories));
  });
  await check("diário: a comida em desenhos; aberta, a linha diz por extenso, com horário e proteína", async () => {
    const row = line(page, "cafe");
    if ((await row.locator("svg").count()) < 2) throw Error("sem desenhos");
    await expect(row.getByText(mealSummary(MEALS.cafe).sentence, { exact: true })).toHaveCount(0);
    await openLine(page, "cafe");
    await expect(row.getByRole("button").first()).toHaveAttribute("aria-expanded", "true");
    await expect(row.getByText(mealSummary(MEALS.cafe).sentence, { exact: true })).toBeVisible();
    await expect(row.getByText("07:30", { exact: true })).toBeVisible();
    await expect(row.getByText(/^\d+ g de proteína$/)).toBeVisible();
    for (const name of ["Editar Café da manhã das 07:30", "Repetir agora: Café da manhã das 07:30", "Excluir Café da manhã das 07:30", "Adicionar ao café da manhã"])
      await expect(row.getByRole("button", { name, exact: true })).toBeVisible();
    await openLine(page, "cafe");
  });
  await check("diário: sem as abas de filtro antigas nem a pílula do agente", async () => {
    await expect(page.getByText("Conversar com o agente")).toHaveCount(0);
    await expect(page.getByRole("tablist", { name: "Filtrar registros" })).toHaveCount(0);
    await expect(page.getByRole("tab", { name: "Refeições", exact: true })).toHaveCount(0);
  });
  await check('água: 10 copos, 750 ml, e o "+" soma 250 ml no dia aberto', async () => {
    await expect(page.getByTestId("diary-water-total")).toHaveText("750");
    await expect(page.getByRole("button", { name: "Água, 750 de 2.000 ml", exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Adicionar 250 ml de água", exact: true }).click();
    await expect(page.getByTestId("diary-water-total")).toHaveText("1.000");
    await expect(page.getByRole("button", { name: "Água, 1.000 de 2.000 ml", exact: true })).toBeVisible();
    await expect(toastWith(page, "+250 ml registrados.").getByRole("button", { name: "Desfazer", exact: true })).toBeVisible();
  });
  await check("água: abrir a linha mostra cada registro (com Editar e Excluir) e o outro volume", async () => {
    const toggle = page.getByRole("button", { name: "Água, 1.000 de 2.000 ml", exact: true });
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
    for (const verb of ["Editar", "Excluir"])
      await expect(page.getByRole("button", { name: new RegExp(`^${verb} água das \\d{2}:\\d{2}$`) })).toHaveCount(3);
    await expect(page.getByRole("button", { name: "Outro volume de água", exact: true })).toBeVisible();
  });
  await check('água: Excluir tira do total e "Desfazer" devolve', async () => {
    // O registro de 500 ml pelo id: a posição na lista depende da hora em que a checagem roda.
    await line(page, "agua-2").getByRole("button", { name: "Excluir água das 10:00", exact: true }).click();
    await expect(page.getByTestId("diary-water-total")).toHaveText("500");
    await undo(page, "Registro excluído; totais atualizados.");
    await expect(page.getByText("Registro restaurado.", { exact: true })).toBeVisible();
    await expect(page.getByTestId("diary-water-total")).toHaveText("1.000");
  });
  await check('bem-estar: "Bem" com 7 h de sono; aberta, a linha edita, exclui e adiciona outro', async () => {
    const row = line(page, "bem-1");
    await expect(row.getByRole("button", { name: "Bem, 09:00, 7 h de sono", exact: true })).toBeVisible();
    await expect(row.getByText("7 h de sono", { exact: true })).toBeVisible();
    await openLine(page, "bem-1");
    for (const name of ["Editar bem-estar das 09:00", "Excluir bem-estar das 09:00"])
      await expect(row.getByRole("button", { name, exact: true })).toBeVisible();
    await row.getByRole("button", { name: "Adicionar outro registro de bem-estar", exact: true }).click();
    await expect(sheetTitle(page, "Registrar bem-estar")).toBeVisible();
    await closeSheet(page, "Registrar bem-estar");
  });
  await check("diário: sem aplicações para quem não usa caneta", async () => {
    await expect(page.getByRole("button", { name: /aplicação/i })).toHaveCount(0);
  });
  await check('Excluir remove a linha (sem subtotal para o registro que fica) e "Desfazer" devolve', async () => {
    await openLine(page, "almoco-2");
    await page.getByRole("button", { name: "Excluir Almoço das 12:40", exact: true }).click();
    await expect(line(page, "almoco-2")).toHaveCount(0);
    await expect(page.getByTestId("diary-subtotal")).toHaveCount(0);
    await undo(page, "Registro excluído; totais atualizados.");
    await expect(line(page, "almoco-2")).toBeVisible();
    await expect(page.getByTestId("diary-subtotal")).toHaveCount(1);
  });
  await check('"Repetir agora" registra hoje em um toque e "Desfazer" tira', async () => {
    // A categoria vem da hora (defaultMealCategory): conta as linhas de refeição pelo horário no nome.
    const rows = page.getByTestId(/^diary-entry-/).filter({ has: page.getByRole("button", { name: /\d{2}:\d{2}, .+ kcal$/ }) });
    await expect(rows).toHaveCount(3);
    await openLine(page, "cafe");
    await page.getByRole("button", { name: "Repetir agora: Café da manhã das 07:30", exact: true }).click();
    const message = page.getByText(/^Refeição registrada: .+, hoje às \d{2}:\d{2}\.$/);
    await expect(message).toBeVisible();
    await expect(rows).toHaveCount(4);
    await message.locator("xpath=..").getByRole("button", { name: "Desfazer", exact: true }).click();
    await expect(rows).toHaveCount(3);
  });
  await shoot(page, "390-diario.png");
  await check('balanço: "1.234 kcal restantes de 1.800"; tocar no número abre a conta', async () => {
    const consumed = MEALS.cafe.calories + MEALS.almoco1.calories + MEALS.almoco2.calories;
    const left = page.getByTestId("diary-left");
    await expect(left).toHaveAttribute("aria-label", `${fmtNumber(1800 - consumed)} kcal restantes de 1.800. Como calculamos`);
    await left.click();
    await expect(page.getByRole("heading", { name: "Balanço energético", exact: true })).toBeVisible();
    await closeSheet(page, "Como calculamos");
    await expect(page.getByRole("heading", { name: "Balanço energético", exact: true })).toHaveCount(0);
  });
  await check("faixa: 48 px com kcal restantes e P/C/G aparece só depois de rolar", async () => {
    await expect(page.getByTestId("diary-band")).toHaveCount(0);
    await wheel(page, 700);
    const band = page.getByTestId("diary-band");
    await expect(band).toBeVisible();
    await expect(band).toContainText("kcal restantes");
    if ((await band.locator("svg").count()) < 3) throw Error("sem os três macros");
    const box = await band.boundingBox();
    if (Math.round(box.height) !== 48) throw Error(`altura ${box.height}`);
  });
  await shoot(page, "390-diario-faixa.png");
  await check("faixa: some ao voltar ao topo", async () => {
    await wheel(page, -3000);
    await expect(page.getByTestId("diary-band")).toHaveCount(0);
  });
  await check('busca: a lupa busca em todo o histórico ("jantar arroz" → 1 resultado, agrupado pelo dia)', async () => {
    await page.getByRole("button", { name: "Buscar no diário", exact: true }).click();
    await expect(sheetTitle(page, "Buscar no diário")).toBeVisible();
    await page.getByLabel("Buscar em todo o diário", { exact: true }).fill("jantar arroz");
    await expect(page.getByRole("status").filter({ hasText: "1 resultado" })).toHaveCount(1);
    await expect(page.getByText(humanDate(old, today), { exact: true }).last()).toBeVisible();
  });
  await check("busca: escolher o resultado abre o dia dele e rola até o registro destacado", async () => {
    await page.getByRole("button", { name: /^Jantar, .+, às 20:00$/ }).click();
    await expect(sheetTitle(page, "Buscar no diário")).toHaveCount(0);
    await onDay(page, old);
    await expect(page.getByRole("heading", { name: /^Jantar, 20:00, / })).toBeVisible();
    await expect(page.getByTestId("diary-entry-jantar-antigo")).toBeInViewport();
    await expect(page.getByTestId(`week-chip-${old}`)).toHaveAttribute("aria-pressed", "true");
  });
  await check('dia anterior: a linha aberta diz "Repetir hoje"', async () => {
    await openLine(page, "jantar-antigo");
    await expect(page.getByRole("button", { name: "Repetir hoje: Jantar das 20:00", exact: true })).toBeVisible();
  });
  await check("semana: deslizar para a direita volta 7 dias; para a esquerda avança, sem passar de hoje", async () => {
    await swipe(page, diaryWeek(page), 140);
    await onDay(page, shiftDate(old, -7));
    await swipe(page, diaryWeek(page), -140);
    await onDay(page, old);
    await swipe(page, diaryWeek(page), -140);
    await onDay(page, today);
    await swipe(page, diaryWeek(page), -140);
    await onDay(page, today);
  });
  await check('semana: tocar um dia abre esse dia; "Escolher data no calendário" abre as rodas', async () => {
    await page.getByTestId(`week-chip-${old}`).click();
    await onDay(page, old);
    await page.getByRole("button", { name: "Escolher data no calendário", exact: true }).click();
    await expect(sheetTitle(page, "Data dos registros")).toBeVisible();
    await expect(page.getByRole("button", { name: "Confirmar data", exact: true })).toBeVisible();
    await closeSheet(page, "Data dos registros");
  });
  await check('pendente "Adicionar jantar" (hoje) abre a refeição já como Jantar', async () => {
    await page.getByTestId(`week-chip-${today}`).click();
    await onDay(page, today);
    await page.getByRole("button", { name: "Adicionar jantar", exact: true }).click();
    await expect(page.getByRole("button", { name: /^Jantar, Hoje, \d{2}:\d{2} — alterar tipo, data ou horário$/ })).toBeVisible({ timeout: 20000 });
  });
  await check("diário (390): sem rolagem lateral", async () => {
    await page.getByRole("button", { name: "Voltar", exact: true }).click();
    await expect(diaryReady(page)).toBeVisible();
    await noSideScroll(page);
  });
  await check("diário (390): sem erros de página nem de console", async () => {
    if (errors.length) throw Error(errors.join(" | "));
  });
  await context.close();
}

// ---------- Hoje (390 px): semana, linha do tempo, datas e registro rápido ----------
{
  const { page, context, errors } = await open(richState());
  await check("hoje: a semana em sete pratos, com o dia de hoje escolhido e o que ele teve", async () => {
    const week = await openWeek(page);
    await expect(week).toHaveAttribute("aria-valuemax", "7");
    await expect(week).toHaveAttribute("aria-valuenow", "7");
    await expect(week).toHaveAttribute("aria-valuetext", /^Hoje/);
    await page.getByRole("button", { name: "Voltar à mesa", exact: true }).click();
    await expect(week).toHaveCount(0);
  });
  await check("hoje: com registros, a fala do dia aparece (não o cumprimento)", async () => {
    await expect(page.getByTestId("start-card")).toHaveCount(0);
    await expect(page.getByTestId("next-step")).toBeVisible();
  });
  await check("hoje: cada refeição comida vira um alimento no fio do dia, com o horário no nome", async () => {
    const names = await page.getByTestId("day-thread").getByRole("button").evaluateAll((els) => els.map((el) => el.getAttribute("aria-label")));
    for (const word of ["Café da manhã", "Almoço"]) if (!names.some((name) => name.startsWith(`${word}, `))) throw Error(names.join(" | "));
  });
  await shoot(page, "390-hoje.png");
  await check("registro rápido: folha com Refeição, Foto do prato, Água, Bem-estar e Peso (sem Aplicação)", async () => {
    await openQuick(page);
    await expect(sheetTitle(page, "Registro rápido")).toBeVisible();
    for (const name of ["Refeição", "Foto do prato", "Água", "Bem-estar", "Peso"])
      await expect(page.getByRole("button", { name, exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Aplicação", exact: true })).toHaveCount(0);
  });
  await check("registro rápido: grade 3×2 (3 por linha, alvos ≥ 44 px)", async () => {
    const boxes = [];
    for (const name of ["Refeição", "Foto do prato", "Água", "Bem-estar", "Peso"])
      boxes.push(await page.getByRole("button", { name, exact: true }).boundingBox());
    if (!(Math.abs(boxes[0].y - boxes[2].y) < 2 && boxes[3].y > boxes[0].y + 40 && Math.abs(boxes[3].y - boxes[4].y) < 2))
      throw Error(boxes.map((b) => `${Math.round(b.x)},${Math.round(b.y)}`).join(" "));
    if (boxes.some((b) => b.width < 44 || b.height < 44)) throw Error("alvo menor que 44 px");
  });
  await check('registro rápido: "Repetir" com até 3 pratos ("Repetir agora: …, de …")', async () => {
    const cards = page.getByRole("button", { name: /^Repetir agora: / });
    const names = await cards.evaluateAll((els) => els.map((el) => el.getAttribute("aria-label")));
    if (!names.length || names.length > 3) throw Error(`${names.length} pratos`);
    for (const name of names) if (!/^Repetir agora: .+, (de .+|favorito)$/.test(name)) throw Error(name);
  });
  await shoot(page, "390-registro-rapido.png");
  await check('registro rápido: "Repetir agora" registra hoje em um toque e "Desfazer" tira', async () => {
    const total = page.getByTestId("calories-total");
    const before = await total.innerText();
    await page.getByRole("button", { name: /^Repetir agora: / }).first().click();
    await expect(sheetTitle(page, "Registro rápido")).toHaveCount(0);
    await expect(total).not.toHaveText(before);
    // Com a mesa limpa o agente comenta no balão, e o "Desfazer" fica no fio do dia, ao lado do registro.
    await page.getByTestId("thread-undo").click();
    await expect(total).toHaveText(before);
  });
  await check("peso: começa no último peso (72), ±0,1 kg e mostra só o valor", async () => {
    await openQuick(page);
    await page.getByRole("button", { name: "Peso", exact: true }).click();
    const weight = page.getByLabel("Peso em kg", { exact: true });
    await expect(weight).toHaveValue("72");
    await page.getByRole("button", { name: "Aumentar 0,1 kg", exact: true }).click();
    await expect(weight).toHaveValue("72,1");
    await page.getByRole("button", { name: "Diminuir 0,1 kg", exact: true }).click();
    await page.getByRole("button", { name: "Aumentar 0,1 kg", exact: true }).click();
    await expect(weight).toHaveValue("72,1");
    const sheet = await page.getByRole("heading", { name: "Peso", exact: true }).locator("xpath=../..").innerText();
    if (/[+−]\s?\d|desde|tendência|IMC/i.test(sheet)) throw Error(`sheet mostra variação: ${sheet}`);
  });
  await shoot(page, "390-peso.png");
  await check('peso: "Salvar peso" → "Peso salvo: 72,1 kg." com "Desfazer"', async () => {
    await page.getByRole("button", { name: "Salvar peso", exact: true }).click();
    await expect(page.getByText("Peso salvo: 72,1 kg.", { exact: true })).toBeVisible();
    await undo(page, "Peso salvo: 72,1 kg.");
    await expect(page.getByText("Peso desfeito.", { exact: true })).toBeVisible();
  });
  await check("hoje: na semana, o dia escolhido abre no Diário", async () => {
    await openPastDay(page, 2);
    await expect(diaryReady(page)).toBeVisible();
    await onDay(page, weekPast);
  });
  await check("datas: depois de ver um dia antigo, de volta ao Hoje, o registro rápido de água usa hoje", async () => {
    await goTab(page, "Hoje");
    await expect(page.getByTestId("one-stage")).toBeVisible();
    await openQuick(page);
    await page.getByRole("button", { name: "Água", exact: true }).click();
    await page.getByRole("button", { name: /^Data e horário: / }).click();
    await expect(page.getByRole("button", { name: `Data: ${formatDate(today)}`, exact: true })).toBeVisible();
    await closeSheet(page, "Registrar água");
  });
  await check("datas: voltar ao Hoje descarta o dia aberto no Diário (a aba Diário reabre em hoje)", async () => {
    await openPastDay(page, 2);
    await onDay(page, weekPast);
    await goTab(page, "Hoje");
    await expect(page.getByTestId("one-stage")).toBeVisible();
    await goTab(page, "Diário");
    await expect(diaryReady(page)).toBeVisible();
    await onDay(page, today);
    await goTab(page, "Hoje");
    await expect(page.getByTestId("one-stage")).toBeVisible();
  });
  await check("hoje (390): sem erros de página nem de console", async () => {
    if (errors.length) throw Error(errors.join(" | "));
  });
  await check("peso: o SQLite volta a 72 kg depois do Desfazer", async () => {
    const state = await readState(page, "peso");
    const last = [...state.measurements].sort((a, b) => a.date.localeCompare(b.date)).at(-1);
    if (last?.weight !== 72) throw Error(`peso salvo ${last?.weight}`);
  });
  await context.close();
}

// ---------- Registro rápido: Foto do prato e Aplicação (caneta) ----------
{
  const { page, context, errors } = await open(richState(PEN, {
    injections: [INJECTION],
  }));
  await check('caneta: registro rápido com "Aplicação" (6 atalhos em 3×2)', async () => {
    await openQuick(page);
    await expect(page.getByRole("button", { name: "Aplicação", exact: true })).toBeVisible();
    const [peso, aplicacao] = [
      await page.getByRole("button", { name: "Peso", exact: true }).boundingBox(),
      await page.getByRole("button", { name: "Aplicação", exact: true }).boundingBox(),
    ];
    if (Math.abs(peso.y - aplicacao.y) > 2) throw Error("Aplicação fora da 2ª linha");
  });
  await check('caneta: "Aplicação" abre a calculadora "Seringa e dose"', async () => {
    await page.getByRole("button", { name: "Aplicação", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Seringa e dose", exact: true })).toBeVisible({ timeout: 20000 });
    await page.getByRole("button", { name: "Voltar", exact: true }).click();
  });
  await check('caneta: Diário com a aplicação numa linha (remédio, dose e local)', async () => {
    await page.goto(url + "/diario");
    await expect(diaryReady(page)).toBeVisible({ timeout: 30000 });
    const row = line(page, INJECTION.id);
    await expect(row.getByRole("button", { name: `${INJ_TITLE}, ${injectionDetail(INJECTION)}, 08:30`, exact: true })).toBeVisible();
    await expect(row.getByText(injectionDetail(INJECTION), { exact: true })).toBeVisible();
  });
  await check('caneta: a linha aberta edita, exclui (com "Desfazer") e registra outra', async () => {
    await openLine(page, INJECTION.id);
    for (const name of [`Editar aplicação ${INJ_TITLE}`, "Registrar outra aplicação"])
      await expect(page.getByRole("button", { name, exact: true })).toBeVisible();
    await page.getByRole("button", { name: `Excluir aplicação ${INJ_TITLE}`, exact: true }).click();
    await expect(line(page, INJECTION.id)).toHaveCount(0);
    await undo(page, "Aplicação excluída.");
    await expect(line(page, INJECTION.id)).toBeVisible();
  });
  await check('"Foto do prato" → Galeria abre uma refeição nova com a foto anexada', async () => {
    await goTab(page, "Hoje");
    await openQuick(page);
    await page.getByRole("button", { name: "Foto do prato", exact: true }).click();
    await expect(sheetTitle(page, "Foto do prato")).toBeVisible();
    const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Galeria", exact: true }).click()]);
    await chooser.setFiles({ name: "prato.png", mimeType: "image/png", buffer: PHOTO });
    await expect(page.getByRole("img", { name: "Foto da refeição a registrar", exact: true })).toBeVisible({ timeout: 20000 });
    await expect(page.getByRole("button", { name: "Foto do prato, toque para trocar a foto", exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: /^.+, Hoje, \d{2}:\d{2} — alterar tipo, data ou horário$/ })).toBeVisible();
  });
  await check("caneta e foto: sem erros de página nem de console", async () => {
    if (errors.length) throw Error(errors.join(" | "));
  });
  await context.close();
}

// ---------- Dia em branco: o cumprimento, que abre "Comece seu dia" ----------
{
  const { page, context, errors } = await open(blankState());
  const now = localTime();
  const period = dayPeriod(now);
  await check(`em branco: só o cumprimento ("${period.greeting}, …"), com o prato vazio embaixo`, async () => {
    await expect(page.getByTestId("start-card").getByText(new RegExp(`^${period.greeting}, `))).toBeVisible();
    await expect(page.getByTestId("day-plate")).toBeVisible();
    await expect(page.getByTestId("next-step")).toHaveCount(0);
  });
  await check("em branco: tocar no cumprimento abre 3 registros (refeição do horário, 250 ml de água, bem-estar)", async () => {
    const category = defaultMealCategory(localTime(), stateFixture().profile);
    await startLine(page).click();
    await expect(sheetTitle(page, "Comece seu dia")).toBeVisible();
    for (const name of [`Registrar ${mealWord(category)}`, "Registrar 250 ml de água", "Registrar bem-estar"])
      // O lugar da refeição no prato tem o mesmo nome: o da folha é o último.
      await expect(page.getByRole("button", { name, exact: true }).last()).toBeVisible();
  });
  await check('em branco: nada de "ainda não comeu"', async () => {
    const text = await page.locator("body").innerText();
    if (/ainda não comeu/i.test(text)) throw Error("cobrança na tela");
  });
  await shoot(page, "390-hoje-em-branco.png");
  await check("em branco: +250 ml registra e o cumprimento dá lugar à fala do dia", async () => {
    await page.getByRole("button", { name: "Registrar 250 ml de água", exact: true }).click();
    await expect(page.getByTestId("water-total")).toHaveText("250 de 2.000 ml");
    await expect(page.getByTestId("start-card")).toHaveCount(0);
    await expect(page.getByTestId("thread-undo")).toBeVisible();
  });
  await check("em branco: sem erros de página nem de console", async () => {
    if (errors.length) throw Error(errors.join(" | "));
  });
  await context.close();
}
{
  const { page, context } = await open(blankState({ fluidRestriction: "sim" }));
  await check('restrição hídrica: o copo só abre a folha; "Registrar água" abre a folha para escolher o volume', async () => {
    await expect(page.getByTestId("day-cup")).toHaveAttribute("aria-label", /\. Registrar$/);
    await startLine(page).click();
    await expect(page.getByRole("button", { name: "Registrar 250 ml de água", exact: true })).toHaveCount(0);
    await page.getByRole("button", { name: "Registrar água", exact: true }).click();
    await expect(sheetTitle(page, "Registrar água")).toBeVisible();
    await expect(page.getByLabel("Volume (ml)", { exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Salvar", exact: true })).toBeVisible();
  });
  await context.close();
}

// ---------- Calorias ocultas ----------
{
  const { page, context, errors } = await open(richState({ hideCalories: true }), { route: "/diario", ready: diaryReady });
  await check('calorias ocultas: Diário sem a conta e sem kcal no texto e nos nomes', async () => {
    await expect(page.getByRole("heading", { name: "Almoço", exact: true })).toBeVisible();
    await expect(page.getByTestId("diary-left")).toHaveCount(0);
    await expect(page.getByTestId("diary-subtotal")).toHaveCount(0);
    await noKcal(page, "diário");
  });
  await check("calorias ocultas: a faixa mostra só P/C/G", async () => {
    // Sem a conta de energia o dia quase cabe na tela: numa mais baixa há o que rolar.
    await page.setViewportSize({ width: 390, height: 620 });
    await wheel(page, 700);
    await expect(page.getByTestId("diary-band")).toBeVisible();
    if ((await page.getByTestId("diary-band").locator("svg").count()) < 3) throw Error("sem os três macros");
    await noKcal(page, "faixa");
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await shoot(page, "390-diario-calorias-ocultas.png");
  await check("calorias ocultas: Hoje e registro rápido sem kcal", async () => {
    await goTab(page, "Hoje");
    await expect(page.getByTestId("day-plate")).toBeVisible();
    await noKcal(page, "hoje");
    await openQuick(page);
    await expect(sheetTitle(page, "Registro rápido")).toBeVisible();
    await noKcal(page, "registro rápido");
  });
  await check("calorias ocultas: sem erros de página nem de console", async () => {
    if (errors.length) throw Error(errors.join(" | "));
  });
  await context.close();
}

// ---------- 360 px ----------
{
  const big = meal("almoco-grande", today, "13:00", "Almoço", [{ food: ARROZ, grams: 1500 }]);
  const state = richState({}, {});
  state.diary = [...state.diary, { ...big, userId: state.userId }];
  const { page, context, errors } = await open(state, { width: 360, route: "/diario", ready: diaryReady });
  await check("360: chips da semana com pelo menos 44 × 64 px", async () => {
    const sizes = await diaryWeek(page).getByRole("button").evaluateAll((els) => els.map((el) => el.getBoundingClientRect()).map((r) => [r.width, r.height]));
    if (sizes.some(([w, h]) => w < 44 || h < 64)) throw Error(sizes.map(([w, h]) => `${w.toFixed(1)}×${h}`).join(" "));
  });
  await check("360 acima do planejado: a mesma tinta do resto, nunca vermelho", async () => {
    const left = page.getByTestId("diary-left");
    await expect(left).toHaveAttribute("aria-label", /^[\d.]+ kcal acima de 1\.800\. Como calculamos$/);
    const colors = await left.evaluate((el) => [...el.querySelectorAll("*")].filter((n) => n.childNodes[0]?.nodeType === 3).map((n) => getComputedStyle(n).color));
    if (colors.some((c) => ![rgb(mesa.ink), rgb(mesa.ink2)].includes(c))) throw Error(`cores ${colors.join(" ")}`);
  });
  await check("360: sem rolagem lateral no Diário (semana, grupos, água)", async () => {
    await page.getByRole("button", { name: "Água, 750 de 2.000 ml", exact: true }).click();
    await noSideScroll(page);
  });
  await shoot(page, "360-diario.png");
  await check("360: sem rolagem lateral no Hoje (semana e linha do tempo)", async () => {
    await goTab(page, "Hoje");
    await expect(page.getByTestId("one-stage")).toBeVisible();
    await noSideScroll(page);
  });
  await check("360: registro rápido sem rolagem lateral e com alvos ≥ 44 px", async () => {
    await openQuick(page);
    await expect(sheetTitle(page, "Registro rápido")).toBeVisible();
    await noSideScroll(page);
    for (const name of ["Refeição", "Foto do prato", "Água", "Bem-estar", "Peso"]) {
      const box = await page.getByRole("button", { name, exact: true }).boundingBox();
      if (box.width < 44 || box.height < 44) throw Error(`${name} ${box.width}×${box.height}`);
    }
  });
  await shoot(page, "360-registro-rapido.png");
  await check("360: sem erros de página nem de console", async () => {
    if (errors.length) throw Error(errors.join(" | "));
  });
  await context.close();
}
{
  const { page, context } = await open(blankState(), { width: 360 });
  await check('360: "Comece seu dia" empilha os registros sem rolagem lateral', async () => {
    await startLine(page).click();
    const [a, b] = [
      await page.getByRole("button", { name: "Registrar 250 ml de água", exact: true }).boundingBox(),
      await page.getByRole("button", { name: "Registrar bem-estar", exact: true }).boundingBox(),
    ];
    if (!(b.y > a.y + 20)) throw Error("registros lado a lado a 360 px");
    await noSideScroll(page);
  });
  await shoot(page, "360-hoje-em-branco.png");
  await context.close();
}

// ---------- 320 px: a mesa e a semana cabem inteiras ----------
{
  const { page, context, errors } = await open(richState(), { width: 320 });
  await check("320: os sete pratos da semana dentro do pano, sem rolagem lateral", async () => {
    const week = await openWeek(page);
    await page.waitForTimeout(700);
    const fit = await week.evaluate((scene) => {
      const box = scene.getBoundingClientRect();
      const plates = [...scene.children];
      const out = plates.map((el) => el.getBoundingClientRect()).filter((r) => r.left < box.left - 0.5 || r.right > box.right + 0.5);
      return { count: plates.length, out: out.map((r) => `${r.left.toFixed(1)}..${r.right.toFixed(1)}`) };
    });
    if (fit.count !== 7) throw Error(`${fit.count} pratos`);
    if (fit.out.length) throw Error(fit.out.join(" | "));
    await noSideScroll(page);
  });
  await shoot(page, "320-hoje-semana.png");
  await check("320: sem erros de página nem de console", async () => {
    if (errors.length) throw Error(errors.join(" | "));
  });
  await context.close();
}

await browser.close();
server.close();
rmSync(seedsDir, { recursive: true, force: true });
console.log(`${passed} de ${passed + failed} verificações passaram`);
if (failed) process.exit(1);
