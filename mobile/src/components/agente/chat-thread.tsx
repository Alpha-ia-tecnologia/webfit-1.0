import { Phosphor, RotateCcw, ShieldCheck } from "@/components/ui/icons";
import { Fragment, type ReactNode } from "react";
import { View } from "react-native";
import {
  chatDayLabel,
  describeAgentMetaFull,
  describeAgentMetaShort,
  messageViews,
  replyViews,
  visibleProfileReport,
} from "@shared/lib/agent-presentation";
import { AGENT_STAGES, stageLabel, type AgentProgress } from "@shared/lib/agent-stream";
import { gaugeMessageId } from "@shared/lib/chat-view";
import { isSensitive } from "@shared/lib/day";
import { visiblePlainText } from "@shared/lib/text";
import { DAILY_COMMENT_CHIP, commentParts } from "@shared/lib/daily-comment";
import type { AgentMeta, ChatMessage } from "@shared/types";
import { srOnly } from "@/components/refeicao/web-a11y";
import { AppText, Button, LiveAnnouncement, Notice, RichText } from "@/components/ui";
import { useApp } from "@/state/app-context";
import { makeStyles, useThemeColors } from "@/theme/theme";
import { fontSize } from "@/theme/tokens";
import { ChatBlocks } from "./chat-blocks";
import { DietSummaryCard } from "./diet-summary-card";
import { LocalTurn } from "./local-turn";
import { ReportCard } from "./report-card";

const timeOf = (iso: string) => new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });

/** Quem fala e a que horas, só para o leitor de tela: à vista, a resposta começa direto no que ela diz. */
function AiHead({ time }: { time?: string }) {
  return <AppText style={srOnly}>{`Seu agente${time ? `, às ${time}` : ""}`}</AppText>;
}

/**
 * "Revisada automaticamente · apoio educativo" sob a última resposta (ReviewLine do web); nas anteriores a mesma
 * informação fica só para leitores de tela. A frase inteira (sem revisão humana) é o que o leitor de tela ouve.
 */
function ReviewLine({ meta, isVisible }: { meta: AgentMeta; isVisible: boolean }) {
  const styles = useStyles();
  const colors = useThemeColors();
  const full = describeAgentMetaFull(meta);
  if (!isVisible) return <AppText style={srOnly}>{full}</AppText>;
  return (
    <View style={styles.review} accessible accessibilityLabel={full}>
      <ShieldCheck size={14} color={colors.muted} />
      <AppText size={fontSize.sm} color={colors.muted} style={styles.reviewText}>
        {describeAgentMetaShort(meta)}
      </AppText>
    </View>
  );
}

/** Aviso centralizado no meio da conversa (pedido de dieta sem o plano logo depois, geração em curso). */
export function SystemChip({ children }: { children: ReactNode }) {
  const styles = useStyles();
  return <View style={styles.system}>{children}</View>;
}

/**
 * Recado do dia (DailyNote do web): a resposta ao comentário automático, só com a
 * frase, sem seções; o aviso "Recado do dia · 07:10" logo acima já dá o nome e a hora. A frase é a mesma do
 * título do Resumo (`commentParts`: 1º bloco "texto" ou 1ª frase, ≤ 90); uma observação extra, se vier, fica
 * menor. Calorias e números do corpo ocultos passam pela mesma máscara do texto.
 */
function DailyNote({ message, hideCalories, hideBodyNumbers }: { message: ChatMessage; hideCalories: boolean; hideBodyNumbers: boolean }) {
  const styles = useStyles();
  const { headline, detail } = commentParts(message, hideCalories, hideBodyNumbers);
  return (
    <View style={styles.note} testID="daily-note">
      <AppText size={fontSize.lg}>{headline}</AppText>
      {detail ? <AppText size={fontSize.md}>{detail}</AppText> : null}
    </View>
  );
}

function DaySeparator({ label }: { label: string }) {
  const styles = useStyles();
  const colors = useThemeColors();
  return (
    <View style={styles.day} accessibilityRole="header">
      <AppText size={fontSize.md} color={colors.muted}>
        {label}
      </AppText>
    </View>
  );
}

/** Resposta em preparo: etapa real do grafo (quando disponível) e cancelar. */
function Typing({ progress, onCancel }: { progress: AgentProgress | null; onCancel: () => void }) {
  const styles = useStyles();
  const active = progress ? AGENT_STAGES.indexOf(progress.stage) : 0;
  const label = progress ? stageLabel(progress.stage, "chat", progress.attempt) : "Preparando a resposta";
  return (
    <View style={styles.aiRow}>
      <AiHead />
      <View style={styles.typing} aria-busy>
        <AppText size={fontSize.md}>
          {label}…
        </AppText>
        <View style={styles.steps} aria-hidden>
          {AGENT_STAGES.map((stage, index) => (
            <View key={stage} style={[styles.stepBar, index <= active && styles.stepBarOn]} />
          ))}
        </View>
        <Button label="Cancelar" variant="text" onPress={onCancel} />
        <LiveAnnouncement message={label} />
      </View>
    </View>
  );
}

type Props = {
  messages: ChatMessage[];
  today: string;
  hideCalories: boolean;
  hideBodyNumbers: boolean;
  currentPlanText: string | null;
  canRetry: boolean;
  isTyping: boolean;
  progress: AgentProgress | null;
  onRetry: (message: ChatMessage) => void;
  onCancel: () => void;
  onOpenDiet: () => void;
  /** Sugestão de próxima pergunta tocada numa resposta em blocos. */
  onBlockSuggestion: (text: string) => void;
  /** Resposta pronta tocada numa pergunta do app ("300 ml"): vai como mensagem da pessoa. */
  onReply: (text: string) => void;
  empty: ReactNode;
};

/**
 * Conversa na própria página (ChatThread do web, conceito 05): separadores de data; a pessoa em bolha clara (hora só
 * para o leitor de tela); o agente na largura toda, sem bolha, com o nome e a hora só para o leitor de tela; a dieta
 * pedida numa linha; a revisão sob a última resposta.
 */
export function ChatThread({
  messages,
  today,
  hideCalories,
  hideBodyNumbers,
  currentPlanText,
  canRetry,
  isTyping,
  progress,
  onRetry,
  onCancel,
  onOpenDiet,
  onBlockSuggestion,
  onReply,
  empty,
}: Props) {
  const styles = useStyles();
  const colors = useThemeColors();
  const views = messageViews(messages);
  const replies = replyViews(messages);
  const days = messages.map((m) => chatDayLabel(m.timestamp, today));
  const { state } = useApp();
  // Limpeza do relatório para este perfil (como ChatBlocks): sensível, alergias e números ocultos.
  const reportContext = {
    sensitive: state.profile ? isSensitive(state.profile) : false,
    allergyDetails: state.profile?.allergyDetails ?? "",
    hideCalories,
    hideBodyNumbers,
  };
  const lastAi = messages.reduce((last, m, i) => (m.sender === "ai" ? i : last), -1);
  const gaugeId = gaugeMessageId(state, today);
  return (
    <View style={styles.thread} accessibilityRole="list" accessibilityLabel="Conversa com o agente">
      {!messages.length && empty}
      {messages.map((m, index) => {
        const view = views.get(m.id) ?? "text";
        const day = days[index];
        const separator = day && day !== days[index - 1] ? <DaySeparator label={day} /> : null;
        const time = timeOf(m.timestamp);
        let body: ReactNode;
        if (view === "diet-request") {
          // Com o plano logo depois, a linha da dieta já diz a hora do pedido.
          const next = messages[index + 1];
          body =
            next && views.get(next.id) === "diet-plan" ? null : (
              <SystemChip>
                <AppText size={fontSize.base} color={colors.muted} align="center">
                  {`Você pediu uma nova dieta · ${time}`}
                </AppText>
              </SystemChip>
            );
        } else if (view === "profile-request") {
          body = (
            <SystemChip>
              <AppText size={fontSize.base} color={colors.muted} align="center">
                {`Você pediu uma análise do seu perfil · ${time}`}
              </AppText>
            </SystemChip>
          );
        } else if (view === "daily-request") {
          body = (
            <SystemChip>
              <AppText size={fontSize.base} color={colors.muted} align="center" testID="daily-request">
                {`${DAILY_COMMENT_CHIP} · ${time}`}
              </AppText>
            </SystemChip>
          );
        } else if (view === "diet-plan") {
          const request = messages[index - 1];
          body = (
            <View style={styles.aiRow}>
              <DietSummaryCard
                message={m}
                isCurrent={m.text === currentPlanText}
                hideCalories={hideCalories}
                hideBodyNumbers={hideBodyNumbers}
                onOpen={onOpenDiet}
                time={timeOf((request ?? m).timestamp)}
              />
            </View>
          );
        } else if (m.sender === "ai" && m.turn) {
          body = (
            <LocalTurn
              message={m}
              turn={m.turn}
              time={time}
              isLatest={index === messages.length - 1}
              hasGauge={m.id === gaugeId}
              hideBodyNumbers={hideBodyNumbers}
              onReply={onReply}
            />
          );
        } else if (m.sender === "ai") {
          const review = m.meta ? <ReviewLine meta={m.meta} isVisible={index === lastAi} /> : null;
          const notes = m.meta?.notes.map((note) => <Notice key={note}>{visiblePlainText(note, hideCalories, hideBodyNumbers)}</Notice>);
          const text = <RichText text={m.text} hideCalories={hideCalories} hideBodyNumbers={hideBodyNumbers} size={fontSize.md} />;
          const reply = replies.get(m.id);
          // Relatório da análise do perfil: o cartão quando a estrutura sobrevive à limpeza do perfil.
          const report = reply === "report" ? visibleProfileReport(m.blocks ?? [], reportContext) : null;
          body = report ? (
            <View style={styles.aiRow}>
              <ReportCard report={report} time={time} meta={m.meta} isLatest={index === messages.length - 1} onSuggestion={onBlockSuggestion} />
              {notes}
            </View>
          ) : reply === "daily" ? (
            <View style={styles.aiRow}>
              <DailyNote message={m} hideCalories={hideCalories} hideBodyNumbers={hideBodyNumbers} />
              {review}
              {notes}
            </View>
          ) : (
            <View style={styles.aiRow} testID={view === "blocks" ? "chat-blocks" : undefined}>
              <AiHead time={time} />
              {view === "blocks" ? (
                <ChatBlocks
                  message={m}
                  isLatest={index === messages.length - 1}
                  onSuggestion={onBlockSuggestion}
                  fallback={text}
                  footer={
                    <>
                      {review}
                      {notes}
                    </>
                  }
                />
              ) : (
                <>
                  {text}
                  {review}
                  {notes}
                </>
              )}
            </View>
          );
        } else {
          const hasFailed = m.status === "error";
          body = (
            <View style={styles.userRow}>
              <View style={styles.bubble}>
                <AppText style={srOnly}>{m.turn?.isVoice ? "Você, por voz" : "Você"}</AppText>
                {m.turn?.isVoice && <Phosphor name="microphone" size={18} color={colors.muted} />}
                <View style={styles.bubbleText}>
                  <RichText text={m.text} hideCalories={hideCalories} hideBodyNumbers={hideBodyNumbers} size={fontSize.md} />
                </View>
                <AppText style={srOnly}>{`, às ${time}${hasFailed ? "" : ", enviada"}`}</AppText>
              </View>
              {hasFailed ? (
                <View style={styles.retry}>
                  <AppText size={fontSize.sm} color={colors.rose700}>
                    A resposta não foi recebida.
                  </AppText>
                  <Button label="Tentar novamente" variant="text" icon={RotateCcw} disabled={!canRetry} onPress={() => onRetry(m)} />
                </View>
              ) : null}
            </View>
          );
        }
        return (
          <Fragment key={m.id}>
            {separator}
            {body}
          </Fragment>
        );
      })}
      {isTyping ? <Typing progress={progress} onCancel={onCancel} /> : null}
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  thread: { gap: 20, paddingTop: 4, paddingBottom: 8 },
  day: { alignItems: "center", marginTop: 6, marginBottom: -2 },

  system: { alignSelf: "center", maxWidth: "100%" },

  /** Resposta do agente, na largura toda. */
  aiRow: { alignSelf: "stretch", gap: 12, minWidth: 0 },
  review: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: -2 },
  reviewText: { flexShrink: 1 },
  note: { gap: 2 },
  /** A pessoa: bolha verde à direita, até 82% da largura, canto de baixo à direita de 6 px. */
  userRow: { alignSelf: "flex-end", alignItems: "flex-end", maxWidth: "82%", gap: 8 },
  bubble: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 18,
    borderBottomRightRadius: 5,
    backgroundColor: colors.wash,
  },
  bubbleText: { flexShrink: 1 },
  retry: { gap: 2, alignItems: "flex-end" },
  typing: { alignSelf: "flex-start", gap: 8 },
  steps: { flexDirection: "row", gap: 4 },
  stepBar: { width: 18, height: 2, borderRadius: 1, backgroundColor: colors.surface2 },
  stepBarOn: { backgroundColor: colors.text },
}));
