import type { PhosphorName } from "../design/phosphor";
import { fmtNumber } from "./format";
import type { HomeSectionKey } from "./home-layout";
import type { InjectionCardModel } from "./treatment";

/** Atalhos do Hoje em ícones: cada um diz só a novidade do dia ("5 dias", "2 vencem"). */
export type HomeToolKey = Extract<HomeSectionKey, "activity" | "injection" | "pantry" | "diet" | "mood"> | "week";
export interface HomeTool {
  key: HomeToolKey;
  icon: PhosphorName;
  label: string;
  spoken: string;
  /** Anel em volta do ícone (0 a 100): o caminho até a próxima aplicação. */
  ring: number | null;
  /** Pede um toque agora (aplicação estimada para hoje): o círculo fica cheio e vem primeiro. */
  isNow: boolean;
}

/** Seções de "Editar Hoje" que viram ícone; os combinados têm a própria fileira. */
const TOOL_KEYS: readonly HomeSectionKey[] = ["activity", "injection", "pantry", "diet", "mood"];
/** O que "Editar Hoje" ordena e oculta: o prato já mostra as refeições e o copo, a água. */
export const isHomeRow = (key: HomeSectionKey): boolean => key === "habits" || TOOL_KEYS.includes(key);

const plain = (tool: Omit<HomeTool, "ring" | "isNow">): HomeTool => ({ ...tool, ring: null, isNow: false });

/** Os atalhos visíveis, na ordem da pessoa; a semana (às segundas) e a aplicação do dia passam à frente. */
export function homeTools({
  sections,
  activity,
  injection,
  soon,
  diet,
  week,
}: {
  sections: readonly HomeSectionKey[];
  /** null: perfil sem a leitura do relógio. */
  activity: { kcal: number | null; spoken: string } | null;
  /** null: quem não usa caneta nem registrou aplicação. */
  injection: InjectionCardModel | null;
  /** Alimentos da despensa que vencem nos próximos dias. */
  soon: number;
  diet: "none" | "busy" | "stale" | "ready";
  /** "15–21 set": a semana que passou, só às segundas. */
  week: string | null;
}): HomeTool[] {
  const tools: Record<(typeof TOOL_KEYS)[number], HomeTool | null> = {
    activity: activity && plain({ key: "activity", icon: "watch", label: activity.kcal === null ? "Relógio" : `${fmtNumber(activity.kcal)} kcal`, spoken: activity.spoken }),
    injection: injection && injectionTool(injection),
    pantry: plain({
      key: "pantry",
      icon: "package",
      label: soon ? `${soon} ${soon === 1 ? "vence" : "vencem"}` : "Despensa",
      spoken: soon ? `Despensa: ${soon} ${soon === 1 ? "alimento vence" : "alimentos vencem"} logo. Usar primeiro` : "Abrir despensa e receitas",
    }),
    diet: plain({
      key: "diet",
      icon: "notebook",
      label: { none: "Criar dieta", busy: "Preparando", stale: "Atualizar", ready: "Dieta" }[diet],
      spoken: {
        none: "Criar minha dieta",
        busy: "Ver minha dieta: preparando suas refeições",
        stale: "Ver minha dieta: sua anamnese mudou",
        ready: "Ver minha dieta",
      }[diet],
    }),
    mood: plain({ key: "mood", icon: "smiley", label: "Humor", spoken: "Registrar bem-estar" }),
    habits: null,
    meals: null,
    water: null,
  };
  const ordered = sections.map((key) => tools[key]).filter((tool): tool is HomeTool => tool !== null);
  return [
    ...ordered.filter((tool) => tool.isNow),
    ...(week === null ? [] : [plain({ key: "week", icon: "play", label: "Semana", spoken: `Ver sua semana, ${week}` })]),
    ...ordered.filter((tool) => !tool.isNow),
  ];
}

function injectionTool({ next, text, isPromoted }: InjectionCardModel): HomeTool {
  const base = { key: "injection", icon: "syringe" } as const;
  if (!next || !text) return plain({ ...base, label: "Caneta", spoken: "Medicação injetável" });
  return {
    ...base,
    label: next.daysUntil > 1 ? `${next.daysUntil} dias` : next.daysUntil === 1 ? "amanhã" : next.daysUntil === 0 ? "hoje" : "Caneta",
    spoken: `Medicação injetável: ${text.aria}`,
    ring: next.progress,
    isNow: isPromoted,
  };
}
