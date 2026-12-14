import { useRef, useState } from "react";
import type { AppState, ChatMessage, ToastAction } from "../types";
import { undoRecord } from "./chat-ask";
import type { ConverseResult } from "./chat-understand";
import { uid } from "./domain";
import { leadSentence } from "./one-table";
import { visiblePlainText } from "./text";

/**
 * Falar e escrever direto na mesa, sem abrir a conversa: o que é registro o app entende e mostra no prato; a pergunta
 * vai ao agente e a primeira frase da resposta volta no balão. Tudo fica guardado na mesma conversa. Usado pela web e
 * pelo app; a leitura dos alimentos chega por `load`, porque pesa ~200 KB.
 */
type Commit = (update: (state: AppState) => AppState, message?: string, action?: ToastAction) => Promise<boolean>;
type Talker = typeof import("./chat-understand");
type AiReply = Pick<ChatMessage, "meta"> & {
  text: string;
  structured?: { kind: string; sections?: unknown } | null;
};

export interface SaidBack {
  text: string;
  hasMore: boolean;
}
export type TalkOutcome = { kind: "local"; say: SaidBack | null } | { kind: "ai"; say: SaidBack } | { kind: "needs-ai" } | null;

const marked = (s: AppState, id: string, status: "sent" | "error"): AppState => ({
  ...s,
  messages: s.messages.map((m) => (m.id === id ? { ...m, status } : m)),
});

/** O que o balão repete de uma resposta do próprio app: registro e pergunta já aparecem na mesa. */
function spokenBack(replies: readonly ChatMessage[]): SaidBack | null {
  const told = replies.filter(({ turn }) => {
    if (turn?.ask?.status === "open") return false;
    return turn?.go || turn?.expects || !turn?.records?.every((r) => r.kind === "agua" || r.kind === "refeicao");
  });
  if (!told.length) return null;
  // Sintoma urgente, alergia e remédio aparecem inteiros, com o caminho na conversa.
  const go = told.find(({ turn }) => turn?.go);
  return go ? { text: go.text, hasMore: true } : { text: told.map((m) => m.text).join(" "), hasMore: false };
}

export function useTableTalk({
  commit,
  notify,
  canAskAi,
  aiRequest,
  load,
  hide,
}: {
  commit: Commit;
  notify: (message: string, type?: "success" | "info" | "warning" | "error", action?: ToastAction) => void;
  canAskAi: boolean;
  aiRequest: (mode: "chat", text: string) => Promise<AiReply>;
  load: () => Promise<Talker>;
  hide: { calories: boolean; body: boolean };
}) {
  const [isSending, setSending] = useState(false);
  const isRunning = useRef(false);
  const send = async (text: string, isVoice = false): Promise<TalkOutcome> => {
    const said = text.trim();
    if (!said || isRunning.current) return null;
    isRunning.current = true;
    setSending(true);
    try {
      const { converse, withAiReply } = await load();
      const id = uid();
      const talk: { result: ConverseResult | null } = { result: null };
      const isSaved = await commit((s) => {
        talk.result = converse(s, { id, text: said, isVoice, canAskAi, clock: { now: new Date(), uid } });
        return talk.result.state;
      }, "");
      const { result } = talk;
      if (!isSaved || !result) return null;
      if (!result.isLocal && !canAskAi) return { kind: "needs-ai" };
      const { messages } = result.state;
      const told = messages.slice(messages.findIndex((m) => m.id === id) + 1);
      const noted = told.flatMap((m) => (m.turn?.records ?? []).map((_, index) => ({ id: m.id, index })));
      // O que entrou na hora (água, lembrete) sai num toque, sem abrir a conversa.
      if (noted.length)
        notify("Anotado.", "success", {
          label: "Desfazer",
          onAction: () => void commit((s) => noted.reduce((next, r) => undoRecord(next, r.id, r.index, new Date()), s), "Registro desfeito."),
        });
      if (!result.needsAi || !canAskAi) {
        return { kind: "local", say: spokenBack(told) };
      }
      try {
        const { text: reply, meta, structured } = await aiRequest("chat", said);
        const blocks = structured?.kind === "chat" ? { blocks: structured.sections as ChatMessage["blocks"] } : {};
        await commit(
          (s) =>
            s.profile?.consentAi
              ? withAiReply(marked(s, id, "sent"), id, {
                  id: uid(),
                  sender: "ai",
                  text: reply,
                  meta,
                  ...blocks,
                  timestamp: new Date().toISOString(),
                  status: "sent",
                })
              : s,
          "",
        );
        const { lead, hasMore } = leadSentence(visiblePlainText(reply, hide.calories, hide.body));
        return { kind: "ai", say: { text: lead, hasMore: hasMore || "blocks" in blocks } };
      } catch (error) {
        notify((error as Error).message, "warning");
        await commit((s) => marked(s, id, "error"), "");
        return null;
      }
    } catch {
      notify("Não foi possível ler a mensagem. Tente de novo.", "warning");
      return null;
    } finally {
      isRunning.current = false;
      setSending(false);
    }
  };
  return { send, isSending };
}
