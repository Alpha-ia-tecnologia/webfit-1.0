/**
 * "Editar Hoje" (HOJE-01): ordem e visibilidade dos combinados e dos atalhos abaixo da mesa.
 * Guardado em profile.homeLayout como "water,-mood,meals": vírgulas separam, "-" oculta.
 * A frase e a mesa ficam sempre no topo, os dias sempre no fim, e não entram aqui. Refeições e água estão na
 * mesa: as chaves continuam no texto salvo, para as ordens antigas valerem (isHomeRow, em home-tools.ts).
 * O bem-estar começa oculto: já está no "+" e na caneta.
 */

export const HOME_SECTIONS = [
  { key: "meals", label: "Refeições de hoje" },
  { key: "habits", label: "Combinados" },
  { key: "activity", label: "Relógio" },
  { key: "injection", label: "Medicação injetável" },
  { key: "diet", label: "Plano alimentar" },
  { key: "pantry", label: "Despensa" },
  { key: "mood", label: "Bem-estar" },
  { key: "water", label: "Água" },
] as const;

export type HomeSectionKey = (typeof HOME_SECTIONS)[number]["key"];
export interface HomeSection {
  key: HomeSectionKey;
  label: string;
  isHidden: boolean;
}

/** Seções que começam ocultas quando a pessoa ainda não mexeu nelas; "Editar Hoje" as reativa. */
export const DEFAULT_HIDDEN: ReadonlySet<HomeSectionKey> = new Set<HomeSectionKey>(["mood", "water"]);

const KEYS = new Set<string>(HOME_SECTIONS.map((s) => s.key));
const labelOf = (key: HomeSectionKey) => HOME_SECTIONS.find((s) => s.key === key)!.label;

/**
 * Lê o texto salvo: ignora chaves desconhecidas ou repetidas e acrescenta as que faltam no fim,
 * com a visibilidade padrão (bem-estar e água ocultos).
 */
export function parseHomeLayout(value: string | undefined): HomeSection[] {
  const seen = new Set<string>();
  const sections: HomeSection[] = [];
  for (const raw of (value ?? "").split(",")) {
    const token = raw.trim();
    const key = token.replace(/^-/, "");
    if (!KEYS.has(key) || seen.has(key)) continue;
    seen.add(key);
    sections.push({ key: key as HomeSectionKey, label: labelOf(key as HomeSectionKey), isHidden: token.startsWith("-") });
  }
  for (const { key, label } of HOME_SECTIONS)
    if (!seen.has(key)) sections.push({ key, label, isHidden: DEFAULT_HIDDEN.has(key) });
  return sections;
}

/** Texto para salvar; a ordem e a visibilidade padrão viram "" (sem preferência). */
export function serializeHomeLayout(sections: HomeSection[]): string {
  const isDefault =
    sections.length === HOME_SECTIONS.length &&
    sections.every((s, i) => s.key === HOME_SECTIONS[i]?.key && s.isHidden === DEFAULT_HIDDEN.has(s.key));
  return isDefault ? "" : sections.map((s) => `${s.isHidden ? "-" : ""}${s.key}`).join(",");
}

/** Move uma seção uma posição para cima (-1) ou para baixo (+1); nas pontas, nada muda. */
export function moveHomeSection(sections: HomeSection[], key: HomeSectionKey, delta: -1 | 1): HomeSection[] {
  const from = sections.findIndex((s) => s.key === key);
  const to = from + delta;
  if (from < 0 || to < 0 || to >= sections.length) return sections;
  const next = [...sections];
  [next[from], next[to]] = [next[to]!, next[from]!];
  return next;
}

export function toggleHomeSection(sections: HomeSection[], key: HomeSectionKey): HomeSection[] {
  return sections.map((s) => (s.key === key ? { ...s, isHidden: !s.isHidden } : s));
}
