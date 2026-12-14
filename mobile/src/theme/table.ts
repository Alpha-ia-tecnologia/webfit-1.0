/**
 * A mesa, o visual do app todo, como `src/styles/mesa.css` no web: página branca, uma tinta só, nenhum negrito e nenhum
 * tom pastel por assunto. A cor da hora fica no jogo americano do Hoje, embaixo do prato.
 * Os nomes de `colors` que os componentes já usam apontam para as cores da mesa: a raiz (app/_layout.tsx) veste tudo
 * com a mesa "papel", e o Hoje troca só o jogo americano (<LookProvider>).
 */
import { darkMesa, fontSize, mesa, mesaFontSize } from "@shared/design/tokens";
import type { TableKey } from "@shared/lib/plate";
import type { DomainTones, ThemeColors } from "./tokens";

/** A mesa do tema escuro: a mesma o dia todo, com a página escura. */
export type TableScheme = TableKey | "escura";

/** Louça, comida e tinta: nomes que só a mesa tem. */
export const tableRoles = {
  tableLine: mesa.line,
  tableCloth: mesa.manha,
  tableShade: mesa.manhaShade,
  tableStripe: mesa.manhaStripe,
  inkOff: mesa.inkOff,
  action: mesa.action,
  onAction: mesa.onAction,
  /** Item escolhido, com texto branco; o texto menor sobre ele é `onFillSoft`. */
  fill: mesa.fill,
  avatar: mesa.avatar,
  wash: mesa.wash,
  waterWash: mesa.waterWash,
  /** Fundo de aviso, com a frase em tinta. */
  sunWash: mesa.sunWash,
  night: mesa.night,
  plate: mesa.plate,
  plateInk: mesa.plateInk,
  plateInk2: mesa.plateInk2,
  plateTrack: mesa.plateTrack,
  sun: mesa.sun,
  tomato: mesa.tomato,
  tomatoTrack: mesa.tomatoTrack,
  glass: mesa.glass,
  glassRim: mesa.glassRim,
  water: mesa.water,
  waterDeep: mesa.waterDeep,
} as const;

const isDark = (table: TableScheme) => table === "escura";
const inksOf = (table: TableScheme) => (isDark(table) ? { ...mesa, ...darkMesa } : mesa);

/** O jogo americano de cada hora; o Diário não tem um, e o valor dele não aparece. */
function clothOf(table: TableScheme) {
  const m = inksOf(table);
  if (table === "noite" || isDark(table)) return { tableCloth: m.noite, tableShade: m.noiteShade, tableStripe: m.noiteStripe };
  if (table === "tarde") return { tableCloth: m.tarde, tableShade: m.tardeShade, tableStripe: m.tardeStripe };
  return { tableCloth: m.manha, tableShade: m.manhaShade, tableStripe: m.manhaStripe };
}

/** `base` = as cores do tema claro (ou do escuro, na mesa escura): o que a mesa não muda continua igual. */
export function tableColors(table: TableScheme, base: ThemeColors): ThemeColors {
  const m = inksOf(table);
  return {
    ...base,
    bg: m.page,
    surface: m.panel,
    surface2: m.panel2,
    surface3: m.panel2,
    text: m.ink,
    text2: m.ink,
    muted: m.ink2,
    border: m.panelLine,
    borderSoft: m.line,
    faint: m.inkOff,
    slate50: m.panel2,
    slate100: m.panel2,
    slate200: m.line,
    slate300: m.panelLine,
    slate400: m.inkOff,
    slate900: m.ink,
    navy: m.fill,
    navySoft: m.fill,
    ocean: m.fill,
    inverse: m.fill,
    marker: m.ink,
    primary: m.ink,
    emerald: m.ink,
    blue: m.waterDeep,
    green500: m.ink,
    green600: m.ink,
    green700: m.ink,
    green800: m.ink,
    accentFill: m.fill,
    accentFillStrong: m.fill,
    mint50: m.wash,
    mint100: m.wash,
    mint200: m.panelLine,
    mint300: m.panelLine,
    sky50: m.waterWash,
    sky100: m.waterWash,
    sky400: m.water,
    sky500: m.waterDeep,
    sky600: m.ink,
    sky700: m.ink,
    sky800: m.ink,
    // O amarelo da mesa faz o aviso, com a frase em tinta; vermelho fica só para erro e para o que apaga.
    amber50: m.sunWash,
    amber100: m.sunWash,
    amber200: m.sun,
    amber500: m.sun,
    amber600: m.ink,
    amber700: m.ink,
    amber900: m.ink,
    indigo50: m.panel2,
    indigo500: m.ink,
    indigo700: m.ink,
    teal50: m.panel2,
    teal400: m.ink,
    teal500: m.ink,
    teal600: m.ink,
    teal700: m.ink,
    violet50: m.panel2,
    violet600: m.ink,
    onFillMint: m.onFillSoft,
    onFillSlate: m.onFillSoft,
    onFillAmber: m.onFillSoft,
    onFillSky: m.onFillSoft,
    onFillRose: m.onFillSoft,
    onFillSoft: m.onFillSoft,
    onFillSub: m.onFillSoft,
    onFillText: m.onFillSoft,
    onFillMuted: m.onFillSoft,
    figureFill: m.panel2,
    figureHead: m.panel2,
    figureLine: m.panelLine,
    wheelWash: m.wash,
    wheelEdge: "transparent",
    glassButton: m.page,
    // Cor cheia no lugar do vidro: o que passa por baixo não se mistura com o título.
    glassHeader: m.page,
    glassHeaderBorder: m.line,
    glassTabBar: m.page,
    glassBar: m.page,
    glassPage: m.page,
    hairline: m.line,
    selectedTint: m.wash,
    chipOnTint: m.wash,
    chipOnWash: m.wash,
    selectedBorder: "transparent",
    mintBorder: "transparent",
    amberBorder: "transparent",
    pressedSurface: m.wash,
    pressedBorder: "transparent",
    iconButtonBorder: "transparent",
    pressedInk: m.wash,
    scrim: "rgba(23,57,45,0.42)",
    scrimPopup: "rgba(23,57,45,0.42)",
    buttonSheen: "transparent",
    skyTint: m.waterWash,
    ...clothOf(table),
    tableLine: m.line,
    inkOff: m.inkOff,
    action: m.action,
    onAction: m.onAction,
    fill: m.fill,
    avatar: m.avatar,
    wash: m.wash,
    waterWash: m.waterWash,
    sunWash: m.sunWash,
    tomato: m.tomato,
    tomatoTrack: m.tomatoTrack,
    glass: m.glass,
    glassRim: m.glassRim,
  };
}

/** Todo ícone de assunto é tinta, sem bloco de cor; só a água guarda o fundo azul. Aviso é o amarelo da mesa. */
export function tableDomainTone(table: TableScheme, base: DomainTones): DomainTones {
  const m = inksOf(table);
  const plain = { fg: m.ink, bg: "transparent", border: m.panelLine };
  const notice = { fg: m.ink, bg: m.sunWash, border: "transparent" };
  return {
    ...base,
    food: plain,
    habit: plain,
    body: plain,
    medication: plain,
    mind: plain,
    neutral: plain,
    water: { fg: m.ink, bg: m.waterWash, border: m.panelLine },
    attention: notice,
    warn: notice,
  };
}

/** Cada macro na cor do alimento que o representa: ovo, pão e abacate. */
export const tableMacroColor = { protein: mesa.protein, carbs: mesa.carbs, fat: mesa.fat } as const;

const STEPS = new Map<number, number>(
  (Object.keys(fontSize) as (keyof typeof fontSize)[]).map((step) => [fontSize[step], mesaFontSize[step]]),
);
/**
 * O mesmo degrau de `fontSize` no tamanho da mesa: a Alegreya Sans desenha letras menores que as outras fontes.
 * Os componentes seguem escrevendo `fontSize.lg`; quem troca é o AppText (e os campos, com `textSize`).
 */
export const tableTextSize = (size: number): number => STEPS.get(size) ?? size;
