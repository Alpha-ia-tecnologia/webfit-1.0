import type { AppState } from "../types";

/** 1: DeepSeek, OpenAI e encaminhamento à reserva. 2: a Anthropic (Claude) passa a receber os pedidos. */
export const AI_CONSENT_VERSION = 2;

/** Textos da autorização usados nas telas do web e do app (perguntas, Meu espaço e "O que o agente vê"). */
export const AI_SHARE = {
  label: "Permitir envio do contexto à Anthropic (Claude) ao usar IA",
  /** Quem recebe, com a exceção dos servidores ainda sem a Anthropic. */
  receiver:
    "Quem processa é a Anthropic, com o modelo Claude. Se este servidor ainda não estiver ligado a ela, quem recebe é a DeepSeek e/ou a OpenAI, conforme a configuração.",
  /** Fala: o áudio nunca chega ao agente. */
  voice:
    "Quando você fala, o reconhecimento de voz do aparelho ou do navegador transforma a fala em texto; só o texto chega ao agente.",
} as const;

/** Uma autorização dada para outros provedores não vale para um novo. */
export function reviewAiConsent(state: AppState): AppState {
  const profile =
    state.profile && state.profile.aiConsentVersion < AI_CONSENT_VERSION
      ? { ...state.profile, consentAi: false }
      : state.profile;
  const draft =
    state.draft &&
    Number(state.draft.aiConsentVersion ?? 0) < AI_CONSENT_VERSION
      ? {
          ...state.draft,
          consentAi: false,
          aiConsentVersion: AI_CONSENT_VERSION,
        }
      : state.draft;
  return { ...state, profile, draft };
}
