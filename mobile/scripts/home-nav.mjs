// Caminhos a partir do Hoje, que tem a barra da própria mesa no lugar das abas: as outras telas e o registro rápido
// ficam na gaveta "O resto do dia" (screens/hoje.tsx).
const HANDLE = "rest-handle";

/** Espera a tela abrir: no Hoje aparece a alça da gaveta; nas outras, a barra de abas. */
const isHome = async (page) => {
  const handle = page.getByTestId(HANDLE).filter({ visible: true });
  await handle.or(page.getByRole("tab", { name: "Hoje", exact: true }).filter({ visible: true })).first().waitFor();
  return handle.isVisible();
};

/** Abre a gaveta da mesa e espera os atalhos dela. */
export async function openRest(page) {
  await page.getByTestId(HANDLE).click();
  await page.getByRole("button", { name: "Editar Hoje", exact: true }).waitFor();
}
export async function closeRest(page) {
  await page.getByRole("button", { name: "Editar Hoje", exact: true }).waitFor();
  await page.getByRole("button", { name: "Fechar", exact: true }).last().click();
  await page.getByRole("button", { name: "Editar Hoje", exact: true }).waitFor({ state: "detached" });
}
/** Vai para uma aba; do Hoje, passando pelo Diário, como a pessoa faria. */
export async function goTab(page, name) {
  if (await isHome(page)) {
    if (name === "Hoje") return;
    await openRest(page);
    await page.getByRole("button", { name: "Diário", exact: true }).click();
    if (name === "Diário") return;
  }
  await page.getByRole("tab", { name, exact: true }).click();
}
/** "Registro rápido": na gaveta do Hoje. */
export async function openQuick(page) {
  await goTab(page, "Hoje");
  await openRest(page);
  await page.getByRole("button", { name: "Registro rápido", exact: true }).click();
}
/** Os sete pratos da semana, no lugar do prato de hoje. Devolve a faixa dos dias (um controle deslizante). */
export async function openWeek(page) {
  await page.getByRole("button", { name: "Peso e semana", exact: true }).click();
  const week = page.getByTestId("week-scene");
  const other = page.getByRole("button", { name: "A semana em pratos", exact: true });
  await week.or(other).first().waitFor();
  if (await other.isVisible()) await other.click();
  await week.waitFor();
  return week;
}
/** Na semana, vai para o dia de `days` dias atrás e abre no Diário. */
export async function openPastDay(page, days) {
  const week = await openWeek(page);
  await week.focus();
  await page.keyboard.press("End");
  for (let i = 0; i < days; i++) await page.keyboard.press("ArrowLeft");
  await page.getByRole("button", { name: "Abrir no Diário", exact: true }).click();
}
