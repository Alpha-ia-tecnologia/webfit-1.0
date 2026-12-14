/**
 * Como a conversa aparece na tela, igual na web e no app: o ícone de cada registro, os atalhos para o que ela não faz
 * e quando a frase fica só para o leitor de tela, porque o desenho já diz tudo. Sem DOM.
 */
import type { PhosphorName } from "../design/phosphor";
import type { AppState, ChatMessage, ChatRecord, ChatTurn, MealItem } from "../types";
import { canGauge, type ChatGauge } from "./chat-ask";
import { localDate } from "./dates";
import { friendlyName } from "./food-search";

/** A refeição aparece pelos alimentos desenhados; o garfo é para quando o registro já não está no Diário. */
export const RECORD_ICON: Record<ChatRecord["kind"], PhosphorName> = {
  agua: "drop",
  refeicao: "forkKnife",
  medida: "scales",
  combinado: "repeat",
  lembrete: "bellRinging",
  gosto: "prohibit",
};

export type ChatGo = NonNullable<ChatTurn["go"]>;
/** Para onde a conversa leva quando não é ela que faz; `tel` abre o telefone do aparelho. */
export const CHAT_GO: Record<ChatGo, { label: string; icon: PhosphorName; tel?: string }> = {
  samu: { label: "Ligar 192", icon: "phoneCall", tel: "192" },
  cvv: { label: "Ligar 188", icon: "phoneCall", tel: "188" },
  alergias: { label: "Abrir alergias", icon: "warning" },
  metas: { label: "Ajustar metas", icon: "target" },
  aplicacao: { label: "Registrar aplicação", icon: "syringe" },
  lembretes: { label: "Ligar lembretes", icon: "bell" },
};

export const METER_ICON: Record<ChatGauge, PhosphorName> = { water: "drop", protein: "egg", calories: "fireSimple" };

/** Só registros na resposta: as linhas com desenho e "Desfazer" dizem o mesmo que a frase. */
export const isOnlyRecords = (turn: ChatTurn): boolean =>
  Boolean(turn.records?.length) && turn.ask?.status !== "open" && !turn.go && !turn.expects;

/**
 * A barra de quanto falta mora na resposta mais recente de hoje: nas de antes ela repetiria o mesmo número, e com uma
 * pergunta esperando ela só empurraria o prato para fora da tela.
 */
export function gaugeMessageId(state: AppState, today: string): string | null {
  if (state.messages[state.messages.length - 1]?.turn?.ask?.status === "open") return null;
  for (let i = state.messages.length - 1; i >= 0; i--) {
    const { id, turn, timestamp } = state.messages[i]!;
    if (turn?.gauge && localDate(new Date(timestamp)) === today) return canGauge(state, turn.gauge, today) ? id : null;
  }
  return null;
}

/** A barra responde sozinha a "quanto falta?": a frase com os mesmos números fica para o leitor de tela. */
export const isOnlyGauge = (turn: ChatTurn): boolean => Boolean(turn.gauge) && !turn.records?.length && !turn.ask && !turn.go;

/** A conversa espera a pessoa, ou acabou de mandar buscar ajuda: os atalhos de assunto novo saem do caminho. */
export const isWaiting = (last: Pick<ChatMessage, "turn"> | undefined): boolean => {
  const { ask, expects, replies, go } = last?.turn ?? {};
  return ask?.status === "open" || Boolean(expects ?? replies) || go === "samu" || go === "cvv";
};

/** O nome do alimento no cartão; "tipo 1" é da classificação do arroz e não ajuda a conferir. */
export const askItemName = ({ food }: Pick<MealItem, "food">): string => friendlyName(food.name).label.replace(" (tipo 1)", "");

/** Tamanho do desenho no prato: quanto mais alimentos, menor cada um. */
export const plateArtSize = (count: number): number => (count === 1 ? 84 : count <= 3 ? 52 : count <= 6 ? 42 : 32);

/** A porção mudou na mão da pessoa: deixa de ser palpite. */
export function withGrams<T extends MealItem & { isGuess?: true }>(item: T, grams: number): T {
  const next = { ...item, grams };
  delete next.isGuess;
  return next;
}

/** "Voz ligada ou não" fica no aparelho, e nasce desligada. */
export const SPEAK_REPLIES_KEY = "webfit-chat-voice";
/** Ditado que não abriu ou sem permissão. */
export const VOICE_ERROR = "O ditado não está disponível ou a permissão foi recusada. Digite sua mensagem.";
/** O que sobrou precisa de IA e ela não está disponível; a mensagem fica no campo. */
export const NEEDS_AI = {
  consent: "Para isso eu preciso da IA. Autorize em Meu espaço.",
  server: "Para isso eu preciso da IA, que ainda não está conectada.",
  busy: "Estou terminando outro pedido. Envie daqui a pouco.",
} as const;
