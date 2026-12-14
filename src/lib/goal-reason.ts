import type { GoalBlocker, GoalBlockerKey, Goals } from "../types";

/**
 * A meta sai sempre da anamnese. Aqui ficam as duas frases que sobram: a resposta que deixaria a conta mais exata
 * (na explicação da meta, nunca como aviso no Hoje) e o motivo do único caso sem número. O nome da pergunta aparece, o
 * conteúdo da resposta não: a tela fica à vista de quem estiver por perto.
 */

/** Nome da pergunta como a pessoa a reconhece; a de transtorno alimentar é citada só pela etapa. */
const QUESTION: Record<GoalBlockerKey, string> = {
  birthDate: "Data de nascimento",
  sex: "Sexo biológico",
  pregnancy: "Gestação ou amamentação",
  eatingDisorder: "Cuidados importantes",
  conditions: "Condições de saúde",
};

const questions = (blockers: readonly GoalBlocker[]): string => {
  const names = [...new Set(blockers.map((b) => `“${QUESTION[b.key]}”`))];
  return names.length > 1 ? `${names.slice(0, -1).join(", ")} e ${names.at(-1)}` : names[0]!;
};

/** Respostas que faltam para a conta ficar mais exata; null com tudo respondido. */
export function missingAnswersNote(blockers: readonly GoalBlocker[]): string | null {
  const missing = blockers.filter((b) => b.kind === "missing");
  return missing.length ? `Para uma conta mais exata, responda ${questions(missing)}.` : null;
}

/** Por que não há número: só num rascunho sem a data de nascimento. */
export function goalReasonText(blockers: readonly GoalBlocker[]): string | null {
  return blockers.some((b) => b.key === "birthDate" && b.kind === "missing")
    ? "Falta a sua data de nascimento para calcular a meta."
    : null;
}

/** Botão do card de metas quando não há número. */
export const goalReasonAction = (goals: Pick<Goals, "calories" | "reason">): string | null =>
  goals.calories === null && goals.reason ? "Ver minhas respostas" : null;
