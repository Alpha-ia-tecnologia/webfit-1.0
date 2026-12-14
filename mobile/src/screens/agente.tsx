import { useIsFocused, useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import {
  ScrollView,
  View,
} from "react-native";
import {
  chatSuggestions,
  PROFILE_ANALYSIS_REQUEST,
  type ChatSuggestion,
} from "@shared/lib/agent-presentation";
import { converse, withAiReply, type ConverseResult } from "@shared/lib/chat-understand";
import { isWaiting, NEEDS_AI } from "@shared/lib/chat-view";
import { layoutSections } from "@shared/lib/agent-blocks";
import { dayRings } from "@shared/lib/agent-day";
import { isSensitive } from "@shared/lib/day";
import { visiblePlainText } from "@shared/lib/text";
import { QUICK_WATER_ML } from "@shared/lib/water-entry";
import {
  agentContext,
  localDate,
  localTime,
  shiftDate,
  uid,
} from "@shared/lib/domain";
import { bodyNumbers } from "@shared/lib/space";
import type { AppState } from "@shared/types";
import { KeyboardRoom } from "@/components/ui/keyboard-room";
import { AgentAvatar, DayRings, VoiceToggle } from "@/components/agente/agent-header";
import { ChatDock } from "@/components/agente/chat-dock";
import { ChatThread, SystemChip } from "@/components/agente/chat-thread";
import { ContextSheet } from "@/components/agente/context-sheet";
import { useSpokenReplies } from "@/components/agente/use-spoken-replies";
import { WeekBars } from "@/components/agente/week-bars";
import { AppHeader } from "@/components/layout/app-header";
import { AppText, Button, LiveAnnouncement } from "@/components/ui";
import { AGENT_OFFLINE } from "@shared/lib/agent-stream";
import { AGENT_NOT_CONFIGURED } from "@/lib/api";
import { espacoHref } from "@/lib/espaco-link";
import { useApp } from "@/state/app-context";
import { makeStyles } from "@/theme/theme";
import { fontSize } from "@/theme/tokens";

const SCROLL_DELAY_MS = 80;
/**
 * A barra de abas fica no fluxo, logo abaixo desta tela (já com a área segura); só o botão "+",
 * que sobe ~26 px sobre ela, precisa de folga abaixo do rodapé da barra do chat.
 */
const DOCK_BOTTOM_SPACE = 28;

const markSent = (s: AppState, id: string, status: "sent" | "error"): AppState => ({
  ...s,
  messages: s.messages.map((m) => (m.id === id ? { ...m, status } : m)),
});

/** Conversa vazia: a pergunta e, com registros, a semana que já dá para tocar. */
function EmptyChat({ today }: { today: string }) {
  const styles = useStyles();
  const { state } = useApp();
  const hasWeek = state.diary.some((entry) => entry.date > shiftDate(today, -7));
  return (
    <View style={styles.empty}>
      <AppText size={fontSize["3xl"]} heading accessibilityRole="header">
        O que você comeu ou bebeu?
      </AppText>
      {hasWeek && <WeekBars title="Sua semana" isTitleHidden endDate={today} />}
    </View>
  );
}

/**
 * A conversa (ScreenAgente do web): a pessoa fala ou escreve, e o que é registro o app entende e anota na hora, sem IA.
 * Só o que sobra (perguntas, sugestões) vai para o agente. Nada tem prazo: a pergunta aberta espera aqui e no Hoje.
 */
export function AgenteScreen() {
  const styles = useStyles();
  const {
    state,
    commit,
    notify,
    aiReady,
    aiRequest,
    aiBusy,
    aiStage,
    aiProviders,
    dietBusy,
    cancelAi,
    refreshAgent,
    agentDraft,
    clearAgentDraft,
    setDate,
    editMeal,
  } = useApp();
  const router = useRouter();
  const [input, setInput] = useState(agentDraft);
  const [isSending, setSending] = useState(false);
  const [isChecking, setChecking] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [isContextOpen, setContextOpen] = useState(false);
  // Cada abertura remonta o painel (o Modal do web desmonta): o detalhe do compartilhamento volta fechado.
  const [contextSheetKey, setContextSheetKey] = useState(0);
  // Aviso da chegada de uma resposta; a hora muda o texto, então respostas seguidas também são anunciadas.
  const [replyNotice, setReplyNotice] = useState("");
  const sending = useRef(false);
  const hasScrolled = useRef(false);
  const scroller = useRef<ScrollView>(null);
  const p = state.profile!;
  const today = localDate();
  const time = localTime();
  const isLive = p.consentAi && aiReady;
  const canSend = !isSending && !isChecking;
  const canAskAi = isLive && canSend && !aiBusy;
  const hideBody = bodyNumbers(p, today) === "hidden";
  const isFocused = useIsFocused();
  const spoken = useSpokenReplies();
  const { hush } = spoken;
  const statusText = !p.consentAi
    ? "Compartilhamento com IA desativado"
    : aiReady
      ? "No ar"
      : "Agente ainda não conectado";
  // Os atalhos do app só aparecem quando a última resposta não trouxe as próprias sugestões (conceito 05).
  const last = state.messages[state.messages.length - 1];
  const hasAgentSuggestions =
    last?.sender === "ai" &&
    !!last.blocks?.length &&
    layoutSections(last.blocks, { sensitive: isSensitive(p), allergyDetails: p.allergyDetails }).suggestions.length > 0;
  const suggestions = hasAgentSuggestions || isWaiting(last)
    ? []
    : chatSuggestions({
        time,
        hasPlan: !!state.dietPlan,
        waterMl: p.fluidRestriction === "sim" ? null : QUICK_WATER_ML,
        missingInformation: agentContext(state, today).missingInformation.length,
      });
  const openPreferences = () => router.push(espacoHref("preferencias"));
  const openContext = () => {
    setContextSheetKey((key) => key + 1);
    setContextOpen(true);
  };

  // A pergunta pronta vinda do Hoje entra na caixa uma vez (a aba pode já estar montada); a pessoa revisa antes de enviar.
  useEffect(() => {
    if (!agentDraft) return;
    setInput(agentDraft);
    clearAgentDraft();
  }, [agentDraft, clearAgentDraft]);

  // A conversa abre na última mensagem (sem animação); as novas rolam suavemente.
  useEffect(() => {
    const timer = setTimeout(() => {
      scroller.current?.scrollToEnd({ animated: hasScrolled.current });
      hasScrolled.current = true;
    }, SCROLL_DELAY_MS);
    return () => clearTimeout(timer);
  }, [state.messages.length, aiBusy, dietBusy]);

  useEffect(() => {
    setSendError(null);
  }, [aiReady, p.consentAi]);

  // A aba continua montada: ao sair dela, a leitura em voz alta se cala.
  useEffect(() => {
    if (!isFocused) hush();
  }, [isFocused, hush]);

  const verifyConnection = async () => {
    if (isChecking || sending.current || aiBusy) return;
    setChecking(true);
    setSendError(null);
    try {
      const status = await refreshAgent();
      if (!status.ready) setSendError(AGENT_NOT_CONFIGURED);
      else notify("Conexão restabelecida. Você já pode enviar sua mensagem.");
    } catch (error) {
      setSendError(
        error instanceof Error
          ? error.message
          : "Não foi possível conectar ao agente.",
      );
    } finally {
      setChecking(false);
    }
  };

  const say = (text: string) => spoken.say(visiblePlainText(text, p.hideCalories, hideBody));
  /** A parte da mensagem que precisa do agente; a resposta entra depois do que o app já tinha respondido. */
  const askAi = async (id: string, text: string) => {
    try {
      const { text: replyText, meta, structured } = await aiRequest("chat", text);
      // Blocos visuais só quando vieram válidos; sem eles a conversa segue em texto.
      const blocks = structured?.kind === "chat" ? { blocks: structured.sections } : {};
      let replied = false;
      const isSaved = await commit((s) => {
        if (!s.profile?.consentAi) return s;
        replied = true;
        return withAiReply(markSent(s, id, "sent"), id, {
          id: uid(),
          sender: "ai",
          text: replyText,
          meta,
          ...blocks,
          timestamp: new Date().toISOString(),
          status: "sent",
        });
      });
      // Como o role=log do web, mas só a chegada é anunciada (a conversa não vira região viva).
      if (isSaved && replied) setReplyNotice(`Nova resposta do agente às ${localTime()}`);
      say(replyText);
    } catch (error) {
      setSendError(error instanceof Error ? error.message : "Não foi possível enviar a mensagem. Tente novamente.");
      await commit((s) => markSent(s, id, "error"));
    }
  };

  /** Uma mensagem por vez, do toque à resposta. */
  const once = async (work: () => Promise<void>) => {
    if (sending.current) return;
    sending.current = true;
    setSending(true);
    setSendError(null);
    try {
      await work();
    } finally {
      sending.current = false;
      setSending(false);
    }
  };
  const send = (text: string, isVoice = false) =>
    once(async () => {
      const said = text.trim();
      if (!said) return;
      hush();
      const id = uid();
      const message = { id, text: said, isVoice };
      // Ensaio: o servidor só é procurado quando sobra algo para a IA; registro simples não espera a rede.
      let canAsk = isLive && !aiBusy;
      if (!aiReady && p.consentAi && converse(state, { ...message, canAskAi: true, clock: { now: new Date(), uid } }).needsAi)
        canAsk = await refreshAgent().then(
          (status) => status.ready,
          () => false,
        );
      const talk: { result: ConverseResult | null } = { result: null };
      const isSaved = await commit((s) => {
        talk.result = converse(s, { ...message, canAskAi: canAsk, clock: { now: new Date(), uid } });
        return talk.result.state;
      }, "");
      const { result } = talk;
      if (!isSaved || !result) return;
      // Sem IA para o que foi pedido: a mensagem volta ao campo, com o motivo ao lado.
      const isRefused = !result.isLocal && !canAsk;
      if (isRefused) setSendError(NEEDS_AI[!p.consentAi ? "consent" : aiBusy ? "busy" : "server"]);
      // Pedido pronto (atalho, análise do perfil) não apaga o que a pessoa estava escrevendo.
      setInput((current) => (isRefused ? current || said : current.trim() === said ? "" : current));
      if (result.isLocal) {
        const { messages } = result.state;
        const reply = messages
          .slice(messages.findIndex((m) => m.id === id) + 1)
          .map((m) => m.text)
          .join(" ");
        setReplyNotice(reply);
        say(reply);
      }
      if (result.needsAi && canAsk) await askAi(id, said);
    });
  const retry = (id: string, text: string) =>
    once(async () => {
      // Uma falha anterior não deve bloquear o botão até a próxima consulta automática.
      const isReady = aiReady || (await refreshAgent().then((status) => status.ready, () => false));
      if (isReady) await askAi(id, text);
      else setSendError(AGENT_NOT_CONFIGURED);
    });

  const pickSuggestion = (suggestion: ChatSuggestion) => {
    if (suggestion.kind === "diet") router.push("/dieta");
    else void send(suggestion.kind === "water" ? suggestion.label : suggestion.prompt);
  };
  // "+ → Analisar meu perfil": o pedido pronto vai pelo mesmo envio (vira um aviso na conversa).
  const analyzeProfile = () => void send(PROFILE_ANALYSIS_REQUEST);
  // "+ → Foto do prato": refeição nova de hoje com a foto; a análise começa sozinha quando o agente puder.
  const attachPhoto = (photo: string) => {
    setDate(localDate());
    editMeal(null, { photo, analyze: true });
  };

  const notice =
    sendError ? (
      <View
        testID="agent-send-notice"
        style={styles.sendNotice}
        accessibilityLiveRegion="polite"
      >
        <AppText size={fontSize.md}>{sendError}</AppText>
        <View style={styles.noticeActions}>
          {/* Com o agente online, um erro vindo da própria resposta não pede reconfigurar a conexão. */}
          {(!p.consentAi || !aiReady || sendError === AGENT_OFFLINE) && (
            <Button
              label={p.consentAi ? "Configurar conexão" : "Autorizar"}
              variant="text"
              onPress={openPreferences}
            />
          )}
          {p.consentAi && !aiReady ? (
            <Button
              label={isChecking ? "Verificando…" : "Verificar conexão"}
              variant="text"
              disabled={!canSend}
              onPress={() => void verifyConnection()}
            />
          ) : null}
        </View>
      </View>
    ) : null;

  return (
    <View style={styles.root}>
      {/* O avatar abre "O que o agente considera" e os anéis dizem como o dia vai, no lugar do título e do sino. */}
      <AppHeader
        variant="large"
        title="Meu agente"
        lead={
          <View style={styles.lead}>
            <AgentAvatar isLive={isLive} status={statusText} onOpen={openContext} />
            <VoiceToggle isOn={spoken.isOn} onToggle={spoken.toggle} />
          </View>
        }
        actions={<DayRings rings={dayRings(state, today)} onRing={(label) => notify(label, "info")} />}
        hideBell
      />
      <KeyboardRoom style={styles.root}>
        <ScrollView
          ref={scroller}
          style={styles.root}
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <LiveAnnouncement message={replyNotice} />
          <ChatThread
            messages={state.messages}
            today={today}
            hideCalories={p.hideCalories}
            hideBodyNumbers={hideBody}
            currentPlanText={state.dietPlan?.text ?? null}
            canRetry={canSend && !aiBusy}
            isTyping={aiBusy && !dietBusy}
            progress={aiStage}
            onRetry={(m) => void retry(m.id, m.text)}
            onCancel={cancelAi}
            onOpenDiet={() => router.push("/dieta")}
            onBlockSuggestion={(text) => void send(text)}
            onReply={(text) => void send(text)}
            empty={<EmptyChat today={today} />}
          />
          {dietBusy ? (
            <SystemChip>
              <AppText size={fontSize.sm}>
                O agente está criando sua dieta.
              </AppText>
              <Button
                label="Acompanhar"
                variant="text"
                onPress={() => router.push("/dieta")}
              />
            </SystemChip>
          ) : null}
        </ScrollView>
        <ChatDock
          value={input}
          onChange={(text) => {
            setInput(text);
            setSendError(null);
          }}
          onSubmit={(text, isVoice) => void send(text, isVoice)}
          canSend={canSend}
          isFocused={isFocused}
          suggestions={suggestions}
          onSuggestion={pickSuggestion}
          onListen={hush}
          onVoiceError={(message) => notify(message, "warning")}
          notice={notice}
          paddingBottom={DOCK_BOTTOM_SPACE}
          onAttachPhoto={attachPhoto}
          onOpenExams={() => router.push(espacoHref("documentos"))}
          onOpenPantry={() => router.push("/despensa")}
          onAnalyzeProfile={analyzeProfile}
          canAnalyze={canAskAi}
        />
      </KeyboardRoom>
      <ContextSheet
        key={contextSheetKey}
        visible={isContextOpen}
        state={state}
        providers={aiProviders}
        onClose={() => setContextOpen(false)}
        onManage={() => {
          setContextOpen(false);
          openPreferences();
        }}
      />
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  root: { flex: 1, backgroundColor: colors.bg },
  content: { padding: 16, gap: 12 },
  lead: { flexDirection: "row", alignItems: "center", gap: 10 },
  empty: { gap: 20, paddingTop: 12 },
  sendNotice: {
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 12,
    gap: 2,
    backgroundColor: colors.surface2,
  },
  noticeActions: { flexDirection: "row", flexWrap: "wrap", columnGap: 16 },
}));
