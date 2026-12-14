/**
 * Os lembretes que nascem na conversa: os de uma vez ("me lembra da água às 17h") e o único aviso de uma pergunta
 * que ficou esperando. Módulo folha: lê as mensagens e devolve dia, hora e texto; quem agenda é reminder-plan.
 */
import type { AppState } from "../types";
import { localDate, localTime, shiftDate } from "./dates";

/** Depois disto, um aviso só: a pergunta continua na conversa e no Hoje, sem prazo. */
export const ASK_NOTICE_HOURS = 3;

export interface ChatReminder {
  /** Parte do id depois da data. */
  key: string;
  title: string;
  body: string;
  date: string;
  time: string;
}

/** Os da conversa que ainda valem de `since` em diante, inclusive os que já tocaram hoje. */
export function chatReminders(state: Pick<AppState, "messages">, since: string): ChatReminder[] {
  const told = state.messages.flatMap(({ turn }) =>
    (turn?.records ?? []).flatMap((record): ChatReminder[] =>
      record.kind === "lembrete" && !record.undone && record.date && record.time && record.date >= since
        ? [{ key: `conversa:${record.id}`, title: record.label, body: "Você pediu este lembrete na conversa.", date: record.date, time: record.time }]
        : [],
    ),
  );
  const waiting = waitingAsk(state, since);
  if (!waiting) return told;
  const at = new Date(waiting.timestamp);
  at.setHours(at.getHours() + ASK_NOTICE_HOURS);
  return [
    ...told,
    // Texto sem o conteúdo: a tela bloqueada do celular mostra isto a quem estiver por perto.
    { key: `conversa:espera:${waiting.id}`, title: "Falta o seu sim", body: "Uma anotação espera na conversa.", date: localDate(at), time: localTime(at) },
  ];
}

/** A pergunta aberta mais recente, de ontem para cá. */
function waitingAsk({ messages }: Pick<AppState, "messages">, today: string) {
  const since = shiftDate(today, -1);
  for (let i = messages.length - 1; i >= 0; i--) {
    const message = messages[i]!;
    if (message.turn?.ask?.status === "open") return localDate(new Date(message.timestamp)) >= since ? message : null;
  }
  return null;
}

/** A refeição já foi contada e só espera o "sim": o lembrete de registrar ela não toca. */
export const isMealTold = ({ messages }: Pick<AppState, "messages">, category: string, date: string): boolean =>
  messages.some(({ turn }) => {
    const ask = turn?.ask;
    return ask?.kind === "refeicao" && ask.status === "open" && ask.category === category && ask.date === date;
  });
