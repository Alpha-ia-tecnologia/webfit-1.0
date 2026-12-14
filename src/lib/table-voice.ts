/**
 * O que o balão da mesa diz e o que a barra do polegar oferece em cada forma do prato. Só decide: a web e o app desenham
 * e ligam cada ação (`TableAct`) à sua função.
 */
import type { PhosphorName } from "../design/phosphor";
import type { Profile } from "../types";
import { NEEDS_AI } from "./chat-view";
import { mealWord } from "./diary-day";
import { goalEffect, type GoalRim, type TableIdea, type TableMode, type ThreadItem, type WeekPlate } from "./one-table";
import type { OneTable } from "./use-table";

export type TableAct =
  | "autorizar-ia"
  | "abrir-dia"
  | "abrir-evolucao"
  | "abrir-espaco"
  | "como-calculamos"
  | "criar-dieta"
  | "editar-registro"
  | "abrir-conversa"
  | "trocar-refeicao"
  | "ver-evolucao"
  | "ver-meta"
  | "ver-mesa"
  | "escrever"
  | "falar"
  | "fotografar"
  | "cancelar-fala"
  | "terminar-fala"
  | "cancelar-meta"
  | "salvar-meta"
  | "meta-da-anamnese"
  | "por-no-prato"
  | "limpar-prato"
  | "anotar-prato";

export interface TableButton {
  icon: PhosphorName;
  label: string;
  act: TableAct;
  isCurrent?: boolean;
  isDisabled?: boolean;
}
export interface TableSay {
  key: string;
  text: string;
  aside?: TableButton;
}
export type AiGap = "consent" | "server" | "busy";

/** A fala da mesa agora; null quando quem fala é o agente (o próximo passo do dia). */
export function tableSay({
  profile,
  today,
  mode,
  table,
  isListening,
  aiGap,
  plate,
  weight,
  rim,
  aim,
  idea,
  point,
}: {
  profile: Profile;
  today: string;
  mode: TableMode;
  table: Pick<OneTable, "note" | "question" | "questionKey" | "isGhost" | "category">;
  isListening: boolean;
  /** Por que o agente não pode responder ao que a pessoa escreveu; null fora disso. */
  aiGap: AiGap | null;
  plate: WeekPlate;
  weight: { value: string; when: string; isEstimate: boolean } | null;
  rim: GoalRim | null;
  /** Meta em rascunho, enquanto a pessoa gira a borda. */
  aim: number | null;
  idea: TableIdea | null;
  point: ThreadItem | null;
}): TableSay | null {
  if (isListening) return { key: "ouvindo", text: "Estou ouvindo." };
  if (aiGap)
    return {
      key: `ia:${aiGap}`,
      text: NEEDS_AI[aiGap],
      aside: aiGap === "consent" ? { icon: "key", label: "Autorizar a IA", act: "autorizar-ia" } : undefined,
    };
  if (mode === "semana")
    return { key: "semana", text: plate.text, aside: { icon: "bookOpen", label: "Abrir no Diário", act: "abrir-dia" } };
  if (mode === "peso" && weight)
    return {
      key: "peso",
      text: `${weight.isEstimate ? "Cerca de " : ""}${weight.value} kg, ${weight.when}.`,
      aside: { icon: "chartLineUp", label: "Abrir a Evolução", act: "abrir-evolucao" },
    };
  if (mode === "meta") {
    if (!rim)
      return {
        key: "meta:sem",
        text: "Seu prato conta refeições, sem números.",
        aside: { icon: "user", label: "Abrir Meu espaço", act: "abrir-espaco" },
      };
    const text =
      aim !== null
        ? goalEffect(profile, aim, rim.expenditure, today)
        : rim.isFree
          ? "Gire a borda para mudar a meta."
          : "Sua meta segue as respostas da anamnese.";
    return { key: "meta", text, aside: { icon: "info", label: "Como calculamos", act: "como-calculamos" } };
  }
  if (mode === "ideias")
    return idea
      ? { key: "ideias", text: `${idea.name}?` }
      : {
          key: "ideias:nada",
          text: "Monto suas ideias a partir da sua dieta.",
          aside: { icon: "arrowRight", label: "Criar minha dieta", act: "criar-dieta" },
        };
  if (point)
    return {
      key: `fio:${point.key}`,
      text: point.text,
      aside: { icon: "pencilSimple", label: "Editar este registro", act: "editar-registro" },
    };
  if (table.note) {
    const { key, text, hasMore } = table.note;
    return { key, text, aside: hasMore ? { icon: "chatText", label: "Ler na conversa", act: "abrir-conversa" } : undefined };
  }
  if (table.question)
    return {
      key: table.questionKey,
      text: table.question,
      aside: table.isGhost
        ? undefined
        : { icon: "repeat", label: `Trocar a refeição, agora ${mealWord(table.category)}`, act: "trocar-refeicao" },
    };
  return null;
}

export interface TableDock {
  before: TableButton[];
  main: TableButton;
  after: TableButton[];
}
const cancel = (act: TableAct, label = "Cancelar"): TableButton => ({ icon: "x", label, act });

/** A barra da mesa: a ação principal no meio e o que cabe dos lados. */
export function tableDock({
  mode,
  table,
  mic,
  isSending,
  isAimed,
  hasOwnGoal,
  hasIdeas,
}: {
  mode: TableMode;
  table: Pick<OneTable, "isOpen" | "isGhost" | "isBusy" | "category">;
  mic: { isSupported: boolean; isListening: boolean };
  isSending: boolean;
  /** A borda da meta está num valor diferente do salvo. */
  isAimed: boolean;
  /** A meta em vigor foi escolhida pela pessoa: dá para voltar à da anamnese. */
  hasOwnGoal: boolean;
  hasIdeas: boolean;
}): TableDock {
  const write: TableButton = { icon: "keyboard", label: "Escrever", act: "escrever" };
  const evolution: TableButton = {
    icon: "chartBar",
    label: "Peso e semana",
    act: "ver-evolucao",
    isCurrent: mode === "peso" || mode === "semana",
  };
  const goal: TableButton = { icon: "target", label: "Minha meta", act: "ver-meta", isCurrent: mode === "meta" };
  const before = [evolution, mic.isSupported ? write : { icon: "chatText", label: "Abrir a conversa", act: "abrir-conversa" } as const];
  const after: TableButton[] = [{ icon: "camera", label: "Fotografar o prato", act: "fotografar" }, goal];
  const home: TableButton = { icon: "forkKnife", label: "Voltar à mesa", act: "ver-mesa" };

  if (mic.isListening)
    return { before: [cancel("cancelar-fala")], main: { icon: "stop", label: "Terminei de falar", act: "terminar-fala" }, after: [] };
  if (mode === "meta" && isAimed)
    return { before: [cancel("cancelar-meta")], main: { icon: "check", label: "Salvar a meta", act: "salvar-meta" }, after: [] };
  if (mode === "meta" && hasOwnGoal)
    return {
      before: [evolution],
      main: home,
      after: [{ icon: "arrowCounterClockwise", label: "Usar a meta da anamnese", act: "meta-da-anamnese" }, goal],
    };
  if (mode === "ideias" && hasIdeas)
    return { before: [cancel("ver-mesa")], main: { icon: "check", label: "Pôr no prato", act: "por-no-prato" }, after: [] };
  if (mode !== "mesa") return { before, main: home, after };
  if (table.isOpen)
    return {
      before: [cancel("limpar-prato", "Não é isso")],
      main: {
        icon: "check",
        label: table.isGhost ? "Comi isso" : `Anotar ${mealWord(table.category)}`,
        act: "anotar-prato",
        isDisabled: table.isBusy,
      },
      after: [
        mic.isSupported
          ? { icon: "microphone", label: "Falar mais", act: "falar" }
          : { icon: "keyboard", label: "Escrever mais", act: "escrever" },
      ],
    };
  return { before, main: mic.isSupported ? { icon: "microphone", label: "Falar", act: "falar", isDisabled: isSending } : write, after };
}
