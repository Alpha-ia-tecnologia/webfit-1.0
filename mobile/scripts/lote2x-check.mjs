// Sobras do lote 2 no app (export web, 390 px): dica "Antes de medir", mapa de aplicação com "Local: …",
// contagem animada da água no Hoje (e sem animação com movimento reduzido) e o número do dia na Evolução.
// Executar em mobile/, após exportar o app web:
//   node node_modules/expo/bin/cli export --platform web --output-dir dist/lote2x
//   node --import tsx scripts/lote2x-check.mjs dist/lote2x
import { createServer } from "node:http";
import { readFileSync, existsSync, mkdirSync } from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { chromium, expect as baseExpect } from "@playwright/test";
import { initialState, localDate, shiftDate, updateProfile } from "../../src/lib/domain.ts";
import { injectionSummary, siteLabel } from "../../src/lib/injection.ts";
import { profileFixture } from "../../tests/fixtures.ts";
import { mesa } from "../../src/design/tokens.ts";

const target = path.resolve(process.argv[2] ?? "dist/lote2x");
const output = path.join(target, "lote2x-check");
const shots = path.resolve(target, "..", "lote2x-shots");
mkdirSync(output, { recursive: true });
mkdirSync(shots, { recursive: true });
const PORT = 3214;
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
const expect = baseExpect.configure({ timeout: 30000 });
const browser = await chromium.launch({ channel: "chrome" });

// Perfil completo com peso desejado e duas medições na semana (para a variação no período).
const today = localDate();
const base = updateProfile(initialState(), { ...profileFixture(), goal: "perder", targetWeight: 68 });
const fixture = {
  ...base,
  measurements: [
    { id: "m-antes", date: shiftDate(today, -3), weight: 73.4, height: 165, method: "Balança em casa" },
    ...base.measurements,
  ],
};
const expectedSite = siteLabel(injectionSummary(fixture.injections, today).suggestedSite);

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

let setupCount = 0;
async function setup(route, options = {}) {
  const seedFile = path.join(output, `seed-${++setupCount}.sqlite`);
  const db = new DatabaseSync(seedFile);
  db.exec("DROP TABLE IF EXISTS storage; CREATE TABLE storage (key TEXT PRIMARY KEY NOT NULL, value TEXT); PRAGMA user_version=1;");
  db.prepare("INSERT INTO storage VALUES (?, ?)").run("webfit-personal-v1", JSON.stringify(fixture));
  db.close();
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, ...options });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  // Nenhuma chamada real ao servidor do agente.
  await page.route("**/api/**", (r) => r.abort("connectionrefused"));
  await page.goto(url);
  await expect(page.getByRole("button", { name: "Personalizar alimentação", exact: true })).toBeVisible();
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

/** Registra cada texto distinto do total de água, quadro a quadro, enquanto `action` roda. */
async function sampleWater(page, action) {
  const sampling = page.evaluate(
    () =>
      new Promise((resolve) => {
        const seen = [];
        const start = performance.now();
        const tick = () => {
          const text = document.querySelector('[data-testid="day-cup"]')?.textContent ?? "";
          if (seen.at(-1) !== text) seen.push(text);
          if (performance.now() - start < 2500) requestAnimationFrame(tick);
          else resolve(seen);
        };
        tick();
      }),
  );
  await action();
  return sampling;
}

// 1. Seringa e dose: dica fixa e mapa de aplicação.
{
  const { page, context, errors } = await setup("/injecao");
  await expect(page.getByText("Antes de medir", { exact: true })).toBeVisible();
  await page.screenshot({ path: path.join(shots, "injecao-dica-390.png") });
  const indicator = page.getByTestId("injection-site-indicator");
  await check("injeção: título \"Antes de medir\" e texto sem aspas", async () => {
    await expect(page.getByText(/^Confira o tipo da seringa antes de ler as unidades: 100 UI equivalem a 1 ml\./)).toBeVisible();
    const body = await page.locator("body").innerText();
    if (/[“”]Confira/.test(body)) throw Error("texto ainda entre aspas");
  });
  await check("injeção: nenhum \"Assistente\" na tela", async () => {
    const body = await page.locator("body").innerText();
    if (/assistente/i.test(body)) throw Error("encontrado \"Assistente\"");
  });
  await check(`mapa: chip "Local: ${expectedSite}" no local sugerido`, async () => {
    await expect(indicator).toHaveText(`Local: ${expectedSite}`);
    const legacy = await page.getByText(/selecionad[oa]$/).count();
    if (legacy) throw Error(`${legacy} texto(s) "… selecionado" restantes`);
  });
  await check("mapa: zonas não escolhidas apagadas, a escolhida em tinta e halo só nela", async () => {
    const colorsIn = await page.evaluate((ink) => {
      const circles = [...document.querySelectorAll("svg circle")];
      const tone = (c) => (c.getAttribute("fill") ?? "").toLowerCase();
      const chosen = circles.filter((c) => tone(c) === ink.chosen && c.getAttribute("opacity") === null).length;
      return {
        idle: circles.filter((c) => tone(c) === ink.idle).length,
        chosen,
        halos: circles.filter((c) => tone(c) === ink.chosen && c.getAttribute("opacity") === "0.16").length,
        fadedGroups: [...document.querySelectorAll("svg g")].filter((g) => g.getAttribute("opacity") === "0.38").length,
      };
    }, { idle: mesa.ink2, chosen: mesa.ink });
    if (!(colorsIn.idle > 0 && colorsIn.chosen > 0)) throw Error(`pontos: ${JSON.stringify(colorsIn)}`);
    if (colorsIn.halos !== colorsIn.chosen) throw Error(`halos: ${JSON.stringify(colorsIn)}`);
    if (colorsIn.fadedGroups) throw Error(`zonas ainda apagadas com opacidade: ${colorsIn.fadedGroups}`);
    console.log(`  pontos apagados ${colorsIn.idle}, em tinta ${colorsIn.chosen}; halos ${colorsIn.halos}`);
  });
  const map = page.getByTestId("injection-body-map");
  await map.scrollIntoViewIfNeeded();
  await map.screenshot({ path: path.join(shots, "injecao-mapa-390.png") });
  const other = expectedSite === "Coxa" ? "Braço" : "Coxa";
  await check(`mapa: escolher "${other}" nas opções atualiza para "Local: ${other}"`, async () => {
    await page.getByRole("radio", { name: other, exact: true }).click();
    await expect(indicator).toHaveText(`Local: ${other}`);
    await expect(page.getByRole("radio", { name: other, exact: true })).toHaveAttribute("aria-checked", "true");
  });
  await map.screenshot({ path: path.join(shots, `injecao-mapa-${other.toLowerCase()}-390.png`) });
  await check("mapa: o desenho só resume; tocar num ponto apagado não troca o local (a escolha fica nas opções)", async () => {
    const before = await indicator.textContent();
    // Revisão da Onda 3: pontos de ≈14 px (coxa e braço sobrepostos) deixaram de ser alvos de toque.
    await page.locator(`svg circle[fill="${mesa.ink2}"]`).first().click({ force: true });
    await expect(indicator).toHaveText(before ?? "");
    await expect(indicator).toHaveText(/^Local: (Abdômen|Coxa|Braço)( .+)?$/);
  });
  await map.screenshot({ path: path.join(shots, "injecao-mapa-troca-390.png") });
  await page.screenshot({ path: path.join(shots, "injecao-topo-390.png") });
  await check("injeção: registrar a aplicação conclui e volta ao diário (vibração é ignorada no web)", async () => {
    // Lote 5: sem histórico a dose começa vazia e o registro passa pela folha "Confirmar aplicação".
    await page.getByRole("button", { name: "Dose de 0,50 mg", exact: true }).click();
    await page.getByRole("button", { name: /^Confirmar e registrar/ }).click();
    const sheet = page.getByRole("heading", { name: "Confirmar aplicação", exact: true }).locator("xpath=../..");
    await sheet.getByRole("button", { name: "Registrar aplicação", exact: true }).click();
    // Onda 3 (SERINGA-10): a folha "Aplicação registrada" leva ao diário.
    const saved = page.getByRole("heading", { name: "Aplicação registrada", exact: true }).locator("xpath=../..");
    await saved.getByRole("button", { name: "Ver no diário", exact: true }).click();
    await expect(page).toHaveURL(/\/diario/);
  });
  await check("injeção: sem erros de página", async () => {
    if (errors.length) throw Error(errors.join(" | "));
  });
  await context.close();
}

// 2. Hoje: total de água conta até o novo valor.
{
  const { page, context, errors } = await setup("/");
  const water = page.getByTestId("day-cup");
  await expect(water).toHaveText("0ml");
  await page.screenshot({ path: path.join(shots, "hoje-390.png") });
  await check("hoje: +250 ml conta no copo até 250 ml", async () => {
    const samples = await sampleWater(page, () => page.getByTestId("day-cup").click());
    console.log(`  quadros distintos: ${samples.join(" → ")}`);
    if (samples[0] !== "0ml") throw Error(`começou em ${samples[0]}`);
    if (samples.at(-1) !== "250ml") throw Error(`terminou em ${samples.at(-1)}`);
    if (samples.length < 4) throw Error("sem valores intermediários (não animou)");
    await expect(water).toHaveText("250ml");
    await expect(water).toHaveAttribute("aria-label", /^Água: 250 de [\d.]+ ml\. Adicionar 250 ml; segurar enche$/);
  });
  await page.screenshot({ path: path.join(shots, "hoje-agua-390.png") });
  await page.evaluate(() => window.scrollTo(0, 0));
  await check("hoje: sem erros de página", async () => {
    if (errors.length) throw Error(errors.join(" | "));
  });
  await context.close();
}

// 3. Hoje com movimento reduzido: mostra o valor final direto.
{
  const { page, context } = await setup("/", { reducedMotion: "reduce" });
  await expect(page.getByTestId("day-cup")).toHaveText("0ml");
  await check("hoje (movimento reduzido): +250 ml vai direto para 250 ml", async () => {
    const samples = await sampleWater(page, () => page.getByTestId("day-cup").click());
    console.log(`  quadros distintos: ${samples.join(" → ")}`);
    if (samples.join("|") !== "0ml|250ml") throw Error(`esperado 0 ml → 250 ml, veio ${samples.join(" → ")}`);
  });
  await context.close();
}

// 4. Evolução: o peso de hoje, a variação desde o início e a meta na ponta da linha.
{
  const { page, context, errors } = await setup("/evolucao");
  await expect(page.getByTestId("evol-stage")).toBeVisible();
  await check("evolução: peso de hoje, variação desde o início e meta", async () => {
    await expect(page.getByTestId("stage-value")).toHaveText("72,0");
    await expect(page.getByTestId("stage-read")).toContainText("1,4");
    await expect(page.getByRole("slider", { name: "Meta de peso", exact: true })).toHaveAttribute("aria-valuenow", "68");
  });
  await check("evolução: número grande com algarismos tabulares", async () => {
    const variant = await page.getByTestId("stage-value").evaluate((el) => getComputedStyle(el).fontVariantNumeric);
    if (!variant.includes("tabular-nums")) throw Error(`font-variant-numeric: ${variant}`);
  });
  await page.screenshot({ path: path.join(shots, "evolucao-390.png") });
  await check("evolução: sem erros de página", async () => {
    if (errors.length) throw Error(errors.join(" | "));
  });
  await context.close();
}

await browser.close();
server.close();
console.log(`${passed} de ${passed + failed} verificações passaram`);
if (failed) process.exit(1);
