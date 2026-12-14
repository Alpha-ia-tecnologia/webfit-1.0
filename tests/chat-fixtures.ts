import { initialState } from "../src/lib/domain";
import { converse } from "../src/lib/chat-understand";
import type { AppState, ChatMessage, Profile } from "../src/types";
import { profileFixture } from "./fixtures";

export const TODAY = "2026-12-13";
export const at = (time: string, date = TODAY) => new Date(`${date}T${time}:00`);

/** Perfil completo, com metas valendo desde antes do dia do teste. */
export function stateFixture(changes: Partial<Profile> = {}): AppState {
  const profile: Profile = { ...profileFixture(), measurementDate: "2026-12-01", remindersEnabled: true, ...changes };
  return { ...initialState(), userId: "u", profile, goalHistory: [{ date: "2026-12-01", profile }], messages: [] };
}

/** Conversa inteira: cada linha é uma mensagem da pessoa na hora dada; devolve as respostas de cada uma. */
export function talk(lines: readonly (readonly [time: string, text: string])[], options: { state?: AppState; canAskAi?: boolean; date?: string } = {}) {
  let state = options.state ?? stateFixture();
  let count = 0;
  const uid = () => `id-${++count}`;
  const turns = lines.map(([time, text]) => {
    const before = state.messages.length;
    const result = converse(state, { id: uid(), text, canAskAi: options.canAskAi ?? true, clock: { now: at(time, options.date), uid } });
    state = result.state;
    return { ...result, replies: state.messages.slice(before + 1) as ChatMessage[] };
  });
  return { state, turns, last: turns[turns.length - 1]!, uid };
}
