// Sete pontos (12/2026) no app (export web): o copo do Hoje (um toque, 250 ml) e a folha de outro volume, altura digitada ou arrastada,
// lanche da manhã e da tarde com horário, HYROX, ovos mexidos, "Meta, Consumido e Restam" (ou o motivo) e o Relógio.
// Executar em mobile/, após exportar o app web:
//   node node_modules/expo/bin/cli export --platform web --output-dir dist/sete-pontos
//   node --import tsx scripts/sete-pontos-check.mjs dist/sete-pontos
import { createServer } from "node:http";
import { readFileSync, existsSync, mkdirSync } from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { chromium, expect as baseExpect } from "@playwright/test";
import { initialState, localDate, mealTotals, shiftDate, updateProfile } from "../../src/lib/domain.ts";
import { CATALOG_FOODS } from "../../src/lib/food-catalog.ts";
import { sectionIndexOf } from "../../src/lib/profile-summary.ts";
import { profileFixture } from "../../tests/fixtures.ts";
import { closeRest, openQuick, openRest } from "./home-nav.mjs";

const target = path.resolve(process.argv[2] ?? "dist/sete-pontos");
const output = path.join(target, "sete-pontos-check");
const shots = path.resolve(target, "..", "sete-pontos-shots");
mkdirSync(output, { recursive: true });
mkdirSync(shots, { recursive: true });
const PORT = 3238;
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
const url = `http://127.0.0.1:${PORT}`;
const expect = baseExpect.configure({ timeout: 15000 });
const browser = await chromium.launch({ channel: "chrome" });

const today = localDate();
const eggs = CATALOG_FOODS.find((f) => f.id === "tbca-BRC0065J");
const rice = CATALOG_FOODS.find((f) => f.id === "taco-1");
const NO_MANUAL_GOALS = { manualCalories: null, manualProtein: null, manualCarbs: null, manualFat: null };

/** Um dia com 850 ml de água e o café registrado; `patch` muda o perfil. */
function fixture(patch = {}) {
  const base = updateProfile(initialState(), {
    ...profileFixture(),
    morningSnackTime: "10:00",
    afternoonSnackTime: "16:00",
    ...patch,
  });
  const now = `${today}T08:00:00.000Z`;
  const entry = (id, rest) => ({ id, userId: base.userId, date: today, time: "07:30", createdAt: now, updatedAt: now, description: "", ...rest });
  const items = [
    { food: eggs, grams: 100 },
    { food: rice, grams: 250 },
  ];
  return {
    ...base,
    diary: [
      entry("cafe", { type: "refeicao", title: "Café da manhã", categoryTag: "Café da manhã", description: "Ovos mexidos", items, ...mealTotals(items) }),
      entry("agua-1", { type: "agua", title: "Água", amountMl: 600, time: "08:10" }),
      entry("agua-2", { type: "agua", title: "Água", amountMl: 250, time: "09:10" }),
    ],
    habits: [
      { id: "h1", title: "Caminhar 20 min", timeOfDay: "18:00", createdDate: shiftDate(today, -5), completedDates: [today] },
      { id: "h2", title: "Fruta no lanche", timeOfDay: "16:00", createdDate: shiftDate(today, -5), completedDates: [] },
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
    console.log(`FAIL: ${name}\n  ${String(error?.message ?? error).split("\n").slice(0, 8).join("\n  ")}`);
  }
}

let setupCount = 0;
async function setup(route, state, width = 390) {
  const seedFile = path.join(output, `seed-${++setupCount}.sqlite`);
  const db = new DatabaseSync(seedFile);
  db.exec("DROP TABLE IF EXISTS storage; CREATE TABLE storage (key TEXT PRIMARY KEY NOT NULL, value TEXT); PRAGMA user_version=1;");
  db.prepare("INSERT INTO storage VALUES (?, ?)").run("webfit-personal-v1", JSON.stringify(state));
  db.close();
  const context = await browser.newContext({ viewport: { width, height: 844 }, deviceScaleFactor: 2 });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  // Nenhuma chamada real ao servidor do agente.
  await page.route("**/api/**", (r) => r.abort("connectionrefused"));
  await page.goto(url);
  await expect(page.getByRole("button", { name: "Personalizar alimentação", exact: true })).toBeVisible({ timeout: 30000 });
  await page.goto(url + "/__blank");
  await page.evaluate(async (bytes) => {
    const dir = await (await navigator.storage.getDirectory()).getDirectoryHandle("expo-sqlite");
    for await (const entry of dir.values()) {
      if (entry.kind !== "file") continue;
      const content = new Uint8Array(await (await entry.getFile()).arrayBuffer());
      const name = new TextDecoder().decode(content.slice(0, 512)).split("\0")[0];
      if (!name.endsWith("/ExpoSQLiteStorage")) continue;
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
  await page.goto(url + route);
  return { page, context, errors };
}
const shoot = async (page, name) => {
  await page.waitForTimeout(700);
  await page.screenshot({ path: path.join(shots, name) });
};
const noOverflow = async (page) => {
  const extra = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  if (extra > 0) throw Error(`${extra} px além da tela`);
};
const plateOf = (page) => page.getByTestId("plate-center");
const finish = async ({ context, errors }, name) => {
  await check(`${name}: sem erros de página`, async () => {
    if (errors.length) throw Error(errors.join(" | "));
  });
  await context.close();
};

// 1. Hoje: a conta do dia, a água e o relógio.
{
  const session = await setup("/", fixture());
  const { page } = session;
  const plate = plateOf(page);
  const water = page.getByTestId("day-cup");
  const cup = (ml) => `Água: ${ml} de 2.000 ml. Adicionar 250 ml; segurar enche`;
  await check("hoje: o prato diz quanto falta e, no nome, quanto já foi e de quanto", async () => {
    await expect(plate).toHaveAttribute("aria-label", /^\d+ kcal de 1\.800, \d+% da meta\. Trocar o que o prato mostra$/);
    await expect(plate.getByLabel(/^1\.\d{3}$/).or(plate.getByText(/^1\.\d{3}$/)).first()).toBeVisible();
    await expect(plate.getByText("faltam", { exact: true })).toBeVisible();
    await noOverflow(page);
  });
  await shoot(page, "hoje-390.png");
  await check("água: um toque no copo soma 250 ml", async () => {
    await expect(water).toHaveAttribute("aria-label", cup("850"));
    await water.click();
    await expect(water).toHaveAttribute("aria-label", cup("1.100"));
  });
  await check('água: o "+" abre outro volume e o leitor de tela ouve o novo total antes de salvar', async () => {
    await openQuick(page);
    await page.getByRole("button", { name: "Água", exact: true }).click();
    const volume = page.getByRole("textbox", { name: "Volume (ml)", exact: true });
    await volume.fill("320");
    await expect(page.getByTestId("water-preview")).toHaveText("Ao salvar, o total de hoje fica em 1.420 de 2.000 ml.");
    await shoot(page, "agua-390.png");
    await volume.fill("");
    await expect(page.getByTestId("water-preview")).toHaveText("");
    await volume.fill("320");
    await page.getByRole("button", { name: "Salvar", exact: true }).click();
    await expect(water).toHaveAttribute("aria-label", cup("1.420"));
  });
  // O relógio fica na gaveta: abrir a leitura fecha a gaveta, e ela reabre com o número novo.
  const watch = page.getByTestId("tool-activity");
  await check("relógio: registra a leitura do dia e a meta não muda", async () => {
    await openRest(page);
    await expect(watch).toHaveAttribute("aria-label", "Registrar a leitura do relógio");
    await watch.click();
    const field = page.getByRole("textbox", { name: "Kcal ativas no dia", exact: true });
    await page.getByRole("button", { name: "Salvar leitura", exact: true }).click();
    await expect(page.getByText("Digite um número inteiro entre 1 e 5.000.", { exact: true })).toBeVisible();
    await field.fill("370");
    await shoot(page, "relogio-390.png");
    await page.getByRole("button", { name: "Salvar leitura", exact: true }).click();
    await expect(field).toHaveCount(0);
    await expect(plate).toHaveAttribute("aria-label", / de 1\.800, /);
    await openRest(page);
    await expect(watch).toContainText("370 kcal");
  });
  await check("relógio: corrigir troca o número (não soma) e excluir pode ser desfeito", async () => {
    await expect(watch).toHaveAttribute("aria-label", /^Editar a leitura do relógio/);
    await watch.click();
    const field = page.getByRole("textbox", { name: "Kcal ativas no dia", exact: true });
    await expect(field).toHaveValue("370");
    await field.fill("420");
    await page.getByRole("button", { name: "Salvar leitura", exact: true }).click();
    await expect(field).toHaveCount(0);
    await openRest(page);
    await expect(watch).toContainText("420 kcal");
    await expect(watch).toHaveAttribute("aria-label", /^Editar a leitura do relógio/);
    await watch.click();
    await page.getByRole("button", { name: "Excluir leitura", exact: true }).click();
    await expect(field).toHaveCount(0);
    await page.getByRole("button", { name: "Desfazer", exact: true }).click();
    await openRest(page);
    await expect(watch).toContainText("420 kcal");
  });
  await watch.scrollIntoViewIfNeeded();
  await shoot(page, "hoje-relogio-390.png");
  await closeRest(page);
  await finish(session, "hoje");
}

// 1b. Às 9h a mesa oferece a refeição da hora; o toque na repetição passa pelos dois lanches.
{
  const session = await setup("/__blank", fixture());
  const { page } = session;
  await page.clock.setFixedTime(new Date(`${today}T09:00:00`));
  await page.goto(url + "/");
  await check("lanches: manhã e tarde são refeições separadas ao anotar", async () => {
    await page.getByTestId("orb").first().click();
    const turn = page.getByRole("button", { name: /^Trocar a refeição, agora / });
    const seen = new Set();
    for (let i = 0; i < 8; i++) {
      seen.add(/agora (.*)$/.exec(await turn.getAttribute("aria-label"))[1]);
      await turn.click();
    }
    for (const name of ["lanche da manhã", "lanche da tarde"]) if (!seen.has(name)) throw Error([...seen].join(", "));
  });
  await shoot(page, "hoje-lanches-390.png");
  await finish(session, "lanches no Hoje");
}

// 2. Larguras estreitas.
for (const [name, width] of [
  ["hoje-360", 360],
  ["hoje-320", 320],
]) {
  const session = await setup("/", fixture(), width);
  await check(`${name}: nada passa da largura`, async () => {
    await expect(session.page.getByTestId("one-stage")).toBeVisible();
    await noOverflow(session.page);
    const [cloth, cup] = [await session.page.getByTestId("one-stage").boundingBox(), await session.page.getByTestId("day-cup").boundingBox()];
    if (cup.x + cup.width > cloth.x + cloth.width) throw Error("copo cortado");
  });
  await shoot(session.page, `${name}.png`);
  await finish(session, name);
}

// 3. A meta sempre sai da anamnese, mesmo com resposta faltando; a exceção é o transtorno alimentar declarado.
{
  const session = await setup("/", fixture({ ...NO_MANUAL_GOALS, sex: "nao_informado" }));
  const { page } = session;
  await check("meta da anamnese: sem o sexo informado, a conta usa a média e o prato mostra a meta", async () => {
    await expect(plateOf(page)).toHaveAttribute("aria-label", /^\d+ kcal de [12]\.\d{3}, \d+% da meta\. /);
    await expect(page.getByText(/sem meta/i)).toHaveCount(0);
    await page.getByRole("button", { name: "Minha meta", exact: true }).click();
    await expect(page.getByTestId("goal-plate")).toBeVisible();
    await shoot(page, "hoje-meta-390.png");
  });
  await finish(session, "meta da anamnese");
}
{
  const session = await setup("/", fixture({ ...NO_MANUAL_GOALS, eatingDisorder: "sim" }));
  const { page } = session;
  await check("transtorno alimentar: as calorias aparecem, com a meta sem corte e a borda parada", async () => {
    await expect(plateOf(page)).toHaveAttribute("aria-label", /kcal/);
    await page.getByRole("button", { name: "Minha meta", exact: true }).click();
    await expect(page.getByTestId("goal-plate")).toBeVisible();
    await expect(page.getByText("Sua meta segue as respostas da anamnese.", { exact: true }).first()).toBeVisible();
    await shoot(page, "hoje-sem-corte-390.png");
  });
  await finish(session, "sem corte");
}

// 4. Calorias ocultas: nem a conta nem o relógio.
{
  const session = await setup("/", fixture({ hideCalories: true }));
  const { page } = session;
  await check("calorias ocultas: sem conta de energia e sem relógio", async () => {
    await expect(page.getByTestId("day-cup")).toBeVisible();
    await expect(plateOf(page)).toHaveAttribute("aria-label", "1 refeição de 5. Trocar o que o prato mostra");
    await openRest(page);
    await expect(page.getByTestId("tool-activity")).toHaveCount(0);
    await closeRest(page);
  });
  await shoot(page, "hoje-oculto-390.png");
  await finish(session, "calorias ocultas");
}

// 5. Restrição de líquidos: sem o copo de um toque.
{
  const session = await setup("/", fixture({ fluidRestriction: "sim" }));
  const { page } = session;
  await check("restrição de líquidos: o copo não soma nem enche; ele e o “+” do Diário abrem a folha", async () => {
    await expect(page.getByRole("button", { name: "Adicionar 250 ml de água", exact: true })).toHaveCount(0);
    const cup = page.getByTestId("day-cup");
    await expect(cup).toHaveAttribute("aria-label", "Água: 850 de 2.000 ml. Registrar");
    const box = await cup.boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.waitForTimeout(700);
    if ((await cup.innerText()).includes("+")) throw Error("o copo encheu");
    await page.mouse.up();
    await expect(page.getByRole("textbox", { name: "Volume (ml)", exact: true })).toBeVisible();
    await page.goto(url + "/diario");
    await page.getByRole("button", { name: "Registrar água", exact: true }).click();
    await expect(page.getByRole("textbox", { name: "Volume (ml)", exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Adicionar 250 ml de água", exact: true })).toHaveCount(0);
  });
  await finish(session, "restrição de líquidos");
}

// 6. Diário: as duas vagas de lanche com o nome inteiro e a água.
{
  const session = await setup("/diario", fixture());
  const { page } = session;
  await check("diário: lanches da manhã e da tarde com o nome inteiro", async () => {
    for (const title of ["Lanche da manhã", "Lanche da tarde"]) {
      const heading = page.getByRole("button", { name: `Adicionar ${title.toLowerCase()}`, exact: true }).getByText(title, { exact: true });
      await heading.scrollIntoViewIfNeeded();
      const cut = await heading.evaluate((el) => el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 2);
      if (cut) throw Error(`${title} cortado`);
    }
  });
  await check('diário: "Outro volume" registra no dia aberto', async () => {
    await page.getByRole("button", { name: "Água, 850 de 2.000 ml", exact: true }).click();
    await page.getByRole("button", { name: "Outro volume de água", exact: true }).click();
    await page.getByRole("textbox", { name: "Volume (ml)", exact: true }).fill("400");
    await page.getByRole("button", { name: "Salvar", exact: true }).click();
    await expect(page.getByTestId("diary-water-total")).toHaveText("1.250");
  });
  await page.getByTestId("diary-water-total").scrollIntoViewIfNeeded();
  await shoot(page, "diario-390.png");
  await finish(session, "diário");
}

// 7. Ovos mexidos na busca.
{
  const session = await setup("/refeicao", fixture());
  const { page } = session;
  await check("refeição: “ovos mexidos” traz o preparo próprio primeiro", async () => {
    const search = page.getByRole("searchbox").or(page.getByPlaceholder(/Busque|Buscar|alimento/i)).first();
    await search.fill("ovos mexidos");
    await expect(page.getByText(/^Ovos? mexidos?/).first()).toBeVisible();
  });
  await shoot(page, "busca-ovos-390.png");
  await finish(session, "refeição");
}

// 8. Altura digitada e arrastada, com meio centímetro, salva no perfil.
{
  const session = await setup(`/anamnese?secao=${sectionIndexOf("height")}`, fixture());
  const { page } = session;
  const type = page.getByRole("button", { name: "Digitar Altura (cm)", exact: true });
  await check("altura: digitar 172,5 grava o valor", async () => {
    await type.scrollIntoViewIfNeeded();
    await type.click();
    await page.getByRole("textbox", { name: "Digitar Altura (cm)", exact: true }).fill("172,5");
    await page.keyboard.press("Tab");
    await expect(type).toContainText("172,5");
  });
  await shoot(page, "altura-390.png");
  await check("altura: arrastar a régua também grava (e o número digitado dá lugar)", async () => {
    const track = page.getByRole("slider", { name: /Altura/ });
    const box = await track.boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.wheel(60, 0);
    await expect(type).not.toContainText("172,5");
    await page.waitForTimeout(400);
    await type.click();
    await page.getByRole("textbox", { name: "Digitar Altura (cm)", exact: true }).fill("172,5");
    await page.keyboard.press("Tab");
    await expect(type).toContainText("172,5");
  });
  await check("altura: − e + andam a partir do número digitado", async () => {
    await page.getByRole("button", { name: /^Aumentar .* cm$/ }).first().click();
    await expect(type).toContainText("173");
    await page.getByRole("button", { name: /^Diminuir .* cm$/ }).first().click();
    await expect(type).toContainText("172,5");
  });
  await check("altura: salvar e reabrir mostra o mesmo número", async () => {
    await page.getByRole("button", { name: /^Salvar/ }).last().click();
    await expect(page).not.toHaveURL(/anamnese/);
    await page.goto(`${url}/anamnese?secao=${sectionIndexOf("height")}`);
    await expect(type).toContainText("172,5");
  });
  await finish(session, "altura");
}

// 9. HYROX e os lanches na anamnese.
{
  const session = await setup(`/anamnese?secao=${sectionIndexOf("exerciseType")}`, fixture({ exerciseType: "Musculação" }));
  const { page } = session;
  await check("atividade física: HYROX é uma opção direta", async () => {
    const option = page.getByText(/HYROX/).first();
    await option.scrollIntoViewIfNeeded();
    await expect(option).toBeVisible();
  });
  await shoot(page, "hyrox-390.png");
  await finish(session, "atividade física");
}
{
  const session = await setup(`/anamnese?secao=${sectionIndexOf("morningSnackTime")}`, fixture({ morningSnackTime: "", afternoonSnackTime: "" }));
  const { page } = session;
  await check("lanches: ligar cada um põe o horário na linha do dia", async () => {
    const morning = page.getByRole("button", { name: "Lanche da manhã", exact: true });
    const afternoon = page.getByRole("button", { name: "Lanche da tarde", exact: true });
    await morning.scrollIntoViewIfNeeded();
    await expect(morning).toHaveAttribute("aria-pressed", "false");
    await morning.click();
    await afternoon.click();
    await expect(morning).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByRole("slider", { name: "Lanche da manhã", exact: true })).toBeVisible();
    await expect(page.getByRole("slider", { name: "Lanche da tarde", exact: true })).toBeVisible();
  });
  await shoot(page, "lanches-390.png");
  await finish(session, "lanches");
}

await browser.close();
server.close();
console.log(`${passed} de ${passed + failed} verificações passaram`);
if (failed) process.exit(1);
