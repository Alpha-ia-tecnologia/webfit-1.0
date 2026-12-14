import type { Page } from "@playwright/test";

/**
 * Caminhos a partir do Hoje. No celular ele tem a barra da própria mesa no lugar das abas: as outras telas, os atalhos e
 * o registro rápido ficam na gaveta "O resto do dia". No computador, tudo isso está à vista.
 */
const handle = (page: Page) => page.locator(".rest-handle");
const drawer = (page: Page) => page.getByRole("dialog", { name: "O resto do dia" });

/** Abre a gaveta quando há uma; no computador os atalhos já estão ao lado da mesa. */
export async function openRest(page: Page) {
  await handle(page).or(page.locator(".one-rest")).first().waitFor();
  if ((await handle(page).count()) && !(await drawer(page).count())) await handle(page).click();
}
export async function goTab(page: Page, name: string) {
  const item = page.getByRole("navigation").getByRole("button", { name, exact: true });
  await item.or(handle(page)).first().waitFor();
  if (await handle(page).count()) {
    if (name === "Hoje") return;
    await openRest(page);
    await drawer(page).getByRole("button", { name: "Diário", exact: true }).click();
    if (name === "Diário") return;
  }
  await item.click();
}
export async function openTool(page: Page, key: string) {
  await openRest(page);
  await page.locator(`[data-tool="${key}"]`).click();
}
/** "Registro rápido": no menu do computador; no celular, na gaveta do Hoje. */
export async function openQuick(page: Page) {
  const menu = page.getByRole("button", { name: "Registro rápido", exact: true });
  const tabs = page.getByRole("navigation").getByRole("button", { name: "Hoje", exact: true });
  await menu.or(handle(page)).or(tabs).first().waitFor();
  if (await menu.count()) return menu.first().click();
  await goTab(page, "Hoje");
  await openRest(page);
  await drawer(page).getByRole("button", { name: "Registro", exact: true }).click();
}
/** Os sete pratos da semana, no lugar do prato de hoje: devolve a faixa dos dias (um controle deslizante). */
export async function openWeek(page: Page) {
  await page.getByRole("button", { name: "Peso e semana", exact: true }).click();
  const week = page.getByRole("slider", { name: "Dia da semana" });
  const other = page.getByRole("button", { name: "A semana em pratos", exact: true });
  await week.or(other).first().waitFor();
  if (await other.count()) await other.click();
  await week.waitFor();
  return week;
}
/** Na semana, vai para o dia de `days` dias atrás e abre no Diário. */
export async function openPastDay(page: Page, days: number) {
  const week = await openWeek(page);
  await week.focus();
  for (let i = 0; i < days; i++) await page.keyboard.press("ArrowLeft");
  await page.getByRole("button", { name: "Abrir no Diário", exact: true }).click();
}
