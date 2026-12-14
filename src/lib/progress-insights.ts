/**
 * O que cada perfil pode ver na Evolução e o texto único de "Como calculamos", compartilhados
 * pelo web e pelo app. Tudo local e determinístico, sem energia nem relação de causa.
 */
import type { Profile } from "../types";
import { isCalmProfile } from "./space";

export type InsightTone = "water" | "food" | "habit" | "body" | "mind" | "neutral";
export interface InsightChip {
  key: string;
  /** Texto visível do chip ("94% da meta"). */
  text: string;
  /** Leitura completa para leitor de tela ("Média de 94% da meta de água nos dias com registro"). */
  aria: string;
  tone: InsightTone;
}
export interface InsightPrivacy {
  calm: boolean;
  hideCalories: boolean;
  fluidRestriction: boolean;
}

/** calm = isCalmProfile(p, today) (sensível ou menor de 18); fluidRestriction = p.fluidRestriction === "sim". */
export function insightPrivacy(profile: Profile, today: string): InsightPrivacy {
  return {
    calm: isCalmProfile(profile, today),
    hideCalories: profile.hideCalories === true,
    fluidRestriction: profile.fluidRestriction === "sim",
  };
}

export type HowKey =
  | "medias"
  | "dias"
  | "tendencia"
  | "ritmo"
  | "proteina"
  | "bem_estar"
  | "semana";
export interface HowSection {
  key: HowKey;
  title: string;
  paragraphs: string[];
}

/**
 * Seções de "Como calculamos" (uma folha para toda a Evolução), na ordem da tela. Perfil calmo
 * não vê tendência, ritmo nem proteína; nenhuma seção fala de energia (vale com hideCalories).
 */
export function howWeCalculate(privacy: InsightPrivacy): HowSection[] {
  const body = !privacy.calm;
  const sections: (HowSection | null)[] = [
    {
      key: "medias",
      title: "Médias",
      paragraphs: [
        "As médias usam só os dias com registro no período. Um dia sem registro não entra como zero.",
      ],
    },
    {
      key: "dias",
      title: "Dias com registro",
      paragraphs: [
        "Um dia conta quando há qualquer registro no diário ou um combinado cumprido.",
        "Ausência de registro não significa ausência de consumo.",
      ],
    },
    body
      ? {
          key: "tendencia",
          title: "Peso de tendência",
          paragraphs: [
            "Cada pesagem puxa a linha aos poucos: é uma média que dá mais valor às pesagens recentes (constante de 10 dias). Assim, a oscilação de um dia não esconde a direção.",
          ],
        }
      : null,
    body
      ? {
          key: "ritmo",
          title: "Ritmo",
          paragraphs: [
            "Inclinação da linha de tendência nas últimas 4 semanas, em kg por semana. Aparece com pelo menos duas pesagens com 7 dias ou mais entre elas.",
          ],
        }
      : null,
    body
      ? {
          key: "proteina",
          title: "Proteína",
          paragraphs: [
            "A faixa de referência vai de 1,2 a 1,6 g por kg do seu peso mais recente. É uma referência geral, não uma meta individual.",
          ],
        }
      : null,
    {
      key: "bem_estar",
      title: "Bem-estar e sono",
      paragraphs: [
        "Cada dia usa o último humor registrado (de 1, muito mal, a 5, muito bem) e o último sono informado.",
        "A leitura cruzada aparece com 4 dias com humor e sono. Separamos esses dias pela mediana do seu sono e comparamos o humor médio de cada grupo. É uma descrição dos seus registros, sem relação de causa.",
      ],
    },
    {
      key: "semana",
      title: "Sua semana",
      paragraphs: [
        "O resumo usa a última semana completa, de segunda a domingo, e aparece quando há registros em pelo menos 2 dias. Mostra só o que foi registrado, sem comparar com outras semanas.",
      ],
    },
  ];
  return sections.filter((s): s is HowSection => s !== null);
}
