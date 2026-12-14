import { useCallback, useEffect, useRef, useState } from "react";
import { useApp } from "../lib/context";
import { converse, withAiReply, type ConverseResult } from "../lib/chat-understand";
import { isWaiting, NEEDS_AI } from "../lib/chat-view";
import {
  agentContext,
  localDate,
  localTime,
  shiftDate,
  uid,
} from "../lib/domain";
import { layoutSections } from "../lib/agent-blocks";
import {
  chatSuggestions,
  PROFILE_ANALYSIS_REQUEST,
  type ChatSuggestion,
} from "../lib/agent-presentation";
import { dayRings } from "../lib/agent-day";
import { isSensitive } from "../lib/day";
import { visiblePlainText } from "../lib/text";
import { QUICK_WATER_ML } from "../lib/water-entry";
import type { AppState } from "../types";
import { Page } from "./UI";
import { useBodyNumbersHidden } from "./useBodyNumbersHidden";
import { AgentAvatar, DayRings, VoiceToggle } from "./agente/AgentHeader";
import { ChatDock } from "./agente/ChatDock";
import { ChatThread } from "./agente/ChatThread";
import { ContextSheet } from "./agente/ContextSheet";
import { useSpokenReplies } from "./agente/useSpokenReplies";
import { WeekBars } from "./agente/WeekBars";
import "./agente/Agente.css";

const markSent = (s: AppState, id: string, status: "sent" | "error"): AppState => ({
  ...s,
  messages: s.messages.map((m) => (m.id === id ? { ...m, status } : m)),
});

/** Por que a mensagem ficou no campo: ela precisa de IA, e aqui está o caminho quando depende da pessoa. */
function NeedsAi({ reason, onOpen }: { reason: keyof typeof NEEDS_AI; onOpen: () => void }) {
  return (
    <p className="needs-ai" role="status">
      {NEEDS_AI[reason]}
      {reason === "consent" && (
        <button type="button" className="table-pill" onClick={onOpen}>
          Autorizar
        </button>
      )}
    </p>
  );
}

/**
 * A conversa: a pessoa fala ou escreve, e o que é registro o app entende e anota na hora, sem IA. Só o que sobra
 * (perguntas, sugestões) vai para o agente. Nada tem prazo: a pergunta aberta espera aqui e no Hoje.
 */
export function ScreenAgente() {
  const {
    state,
    commit,
    notify,
    navigate,
    aiReady,
    aiRequest,
    aiBusy,
    aiStage,
    dietBusy,
    cancelAi,
    agentDraft,
    clearAgentDraft,
    setDate,
    editMeal,
    openEspaco,
  } = useApp();
  const [input, setInput] = useState(agentDraft),
    [sending, setSending] = useState(false),
    /** A mensagem que está no campo precisa de IA e ela não está disponível. */
    [isBlocked, setBlocked] = useState(false),
    [isContextOpen, setContextOpen] = useState(false);
  const voice = useSpokenReplies();
  const hideBody = useBodyNumbersHidden();
  const end = useRef<HTMLDivElement>(null),
    hasScrolled = useRef(false);
  const closeContext = useCallback(() => setContextOpen(false), []);
  const p = state.profile!;
  const today = localDate();
  const isLive = p.consentAi && aiReady;
  const canAskAi = isLive && !sending && !aiBusy;
  const status = !p.consentAi
    ? "Compartilhamento com IA desativado"
    : aiReady
      ? "No ar"
      : "Agente ainda não conectado";
  // Os atalhos do app só aparecem quando a última resposta não trouxe as próprias sugestões.
  const last = state.messages[state.messages.length - 1];
  const hasAgentSuggestions =
    last?.sender === "ai" &&
    !!last.blocks?.length &&
    layoutSections(last.blocks, { sensitive: isSensitive(p), allergyDetails: p.allergyDetails })
      .suggestions.length > 0;
  const suggestions = hasAgentSuggestions || isWaiting(last)
    ? []
    : chatSuggestions({
        time: localTime(),
        hasPlan: !!state.dietPlan,
        waterMl: p.fluidRestriction === "sim" ? null : QUICK_WATER_ML,
        missingInformation: agentContext(state, today).missingInformation.length,
      });
  // A conversa abre na última mensagem (sem animação); as novas rolam suavemente.
  useEffect(() => {
    if (!state.messages.length && !aiBusy) return;
    end.current?.scrollIntoView({
      behavior: hasScrolled.current ? "smooth" : "auto",
      block: "end",
    });
    hasScrolled.current = true;
  }, [state.messages.length, aiBusy]);
  // A pergunta pronta vinda do Hoje entra na caixa uma vez; a pessoa revisa antes de enviar.
  useEffect(() => {
    if (agentDraft) clearAgentDraft();
  }, [agentDraft, clearAgentDraft]);
  const say = (text: string) => voice.say(visiblePlainText(text, p.hideCalories, hideBody));
  /** A parte da mensagem que precisa do agente; a resposta entra depois do que o app já tinha respondido. */
  const askAi = async (id: string, text: string) => {
    try {
      const { text: replyText, meta, structured } = await aiRequest("chat", text);
      // Blocos visuais só quando vieram válidos; o texto continua sendo o histórico.
      const blocks = structured?.kind === "chat" ? { blocks: structured.sections } : {};
      await commit((s) =>
        s.profile?.consentAi
          ? withAiReply(markSent(s, id, "sent"), id, {
              id: uid(),
              sender: "ai",
              text: replyText,
              meta,
              ...blocks,
              timestamp: new Date().toISOString(),
              status: "sent",
            })
          : s,
      );
      say(replyText);
    } catch (error) {
      notify((error as Error).message, "warning");
      await commit((s) => markSent(s, id, "error"));
    }
  };
  const send = async (text: string, isVoice = false) => {
    const said = text.trim();
    if (!said || sending) return;
    setSending(true);
    voice.hush();
    const id = uid();
    const talk: { result: ConverseResult | null } = { result: null };
    const isSaved = await commit((s) => {
      talk.result = converse(s, { id, text: said, isVoice, canAskAi, clock: { now: new Date(), uid } });
      return talk.result.state;
    }, "");
    const { result } = talk;
    if (!isSaved || !result) {
      setSending(false);
      return;
    }
    // Sem IA para o que foi pedido: a mensagem volta ao campo, com o motivo ao lado.
    const isRefused = !result.isLocal && !canAskAi;
    setBlocked(isRefused);
    // Pedido pronto (atalho, análise do perfil) não apaga o que a pessoa estava escrevendo.
    setInput((current) => (isRefused ? current || said : current.trim() === said ? "" : current));
    if (result.isLocal) {
      const { messages } = result.state;
      const replies = messages.slice(messages.findIndex((m) => m.id === id) + 1);
      say(replies.map((m) => m.text).join(" "));
    }
    if (result.needsAi && canAskAi) await askAi(id, said);
    setSending(false);
  };
  const retry = async (id: string, text: string) => {
    if (!canAskAi) return;
    setSending(true);
    await askAi(id, text);
    setSending(false);
  };
  const pickSuggestion = (suggestion: ChatSuggestion) => {
    if (suggestion.kind === "diet") navigate("dieta");
    else void send(suggestion.kind === "water" ? suggestion.label : suggestion.prompt);
  };
  /** "+ → Analisar meu perfil": o pedido pronto vai pelo mesmo envio do chat (vira um aviso na conversa). */
  const analyzeProfile = () => void send(PROFILE_ANALYSIS_REQUEST);
  /** "+ → Foto do prato": Registrar refeição de hoje, com a análise pedida assim que a foto carregar. */
  const attachPhoto = (file: File) => {
    setDate(localDate());
    editMeal(null, { photo: file, analyze: true });
  };
  const hasWeek = state.diary.some((entry) => entry.date > shiftDate(today, -7));
  const empty = (
    <div className="chat-empty">
      <h2>O que você comeu ou bebeu?</h2>
      {hasWeek && <WeekBars title="Sua semana" isTitleHidden endDate={today} />}
    </div>
  );
  return (
    <Page
      title="Meu agente"
      header={{
        lead: (
          <>
            <AgentAvatar isLive={isLive} status={status} onOpen={() => setContextOpen(true)} />
            {voice.isSupported && <VoiceToggle isOn={voice.isOn} onToggle={voice.toggle} />}
          </>
        ),
        actions: <DayRings rings={dayRings(state, today)} onRing={(label) => notify(label, "info")} />,
        hideTitle: true,
        hideBell: true,
      }}
    >
      <div className="agent-screen">
        <ChatThread
          messages={state.messages}
          today={today}
          hideCalories={p.hideCalories}
          currentPlanText={state.dietPlan?.text ?? null}
          canRetry={canAskAi}
          isTyping={aiBusy && !dietBusy}
          progress={aiStage}
          onRetry={(m) => void retry(m.id, m.text)}
          onCancel={cancelAi}
          onOpenDiet={() => navigate("dieta")}
          onBlockSuggestion={(text) => void send(text)}
          onReply={(text) => void send(text)}
          empty={empty}
        />
        {dietBusy && (
          <p className="chat-system">
            O agente está criando sua dieta.
            <button
              type="button"
              className="text-btn"
              onClick={() => navigate("dieta")}
            >
              Acompanhar
            </button>
          </p>
        )}
        <ChatDock
          value={input}
          onChange={(text) => {
            setInput(text);
            setBlocked(false);
          }}
          onSubmit={(text, isVoice) => void send(text, isVoice)}
          canSend={!sending}
          canAskAi={canAskAi}
          notice={isBlocked && <NeedsAi reason={!p.consentAi ? "consent" : !aiReady ? "server" : "busy"} onOpen={() => openEspaco("preferencias")} />}
          onListen={voice.hush}
          suggestions={suggestions}
          onSuggestion={pickSuggestion}
          onVoiceError={(message) => notify(message, "info")}
          onAttachPhoto={attachPhoto}
          onOpenExams={() => openEspaco("documentos")}
          onOpenPantry={() => navigate("despensa")}
          onAnalyzeProfile={analyzeProfile}
        />
        <div ref={end} className="chat-end" />
      </div>
      {isContextOpen && <ContextSheet onClose={closeContext} />}
    </Page>
  );
}
