import { useRouter } from "expo-router";
import { Linking, View } from "react-native";
import { useReducedMotion } from "react-native-reanimated";
import { askQuestion, gaugeView, recordRow, undoRecord } from "@shared/lib/chat-ask";
import { CHAT_GO, isOnlyGauge, isOnlyRecords, METER_ICON, RECORD_ICON, type ChatGo } from "@shared/lib/chat-view";
import { localDate } from "@shared/lib/domain";
import { sectionIndexOf } from "@shared/lib/profile-summary";
import { useTurnTalk } from "@shared/lib/use-guide";
import type { ChatMessage, ChatTurn } from "@shared/types";
import { toneOf } from "@/components/evolucao/evol-stage";
import { TalkDots, TypedText } from "@/components/hoje/balloon";
import { srOnly } from "@/components/refeicao/web-a11y";
import { AppText, IconButton } from "@/components/ui";
import { FoodArt } from "@/components/ui/food-art";
import { Phosphor, RotateCcw } from "@/components/ui/icons";
import { TablePill } from "@/components/ui/table-pill";
import { espacoFrontHref, espacoHref } from "@/lib/espaco-link";
import { useApp } from "@/state/app-context";
import { makeStyles, useTheme } from "@/theme/theme";
import { fontSize, mixColors, themeMacroColor } from "@/theme/tokens";
import { TurnAsk } from "./turn-ask";

const SIZE = { ask: { size: fontSize["2xl"], lineHeight: 29 }, say: { size: fontSize.lg, lineHeight: 24 } } as const;
/** Quanto da cor da barra vai na trilha. */
const TRACK = 0.18;

/** O que foi anotado, uma linha por registro: o desenho, quanto e "Desfazer". */
function TurnRecords({ message, records, hideBody }: { message: ChatMessage; records: NonNullable<ChatTurn["records"]>; hideBody: boolean }) {
  const styles = useStyles();
  const { colors } = useTheme();
  const { state, commit } = useApp();
  const today = localDate();
  return (
    <View role="list">
      {records.map((record, index) => {
        const { isLive, label, arts, spoken } = recordRow(state, record, today, hideBody);
        const isWater = record.kind === "agua";
        return (
          <View key={record.id} role="listitem" style={styles.record}>
            <View style={[styles.mark, isWater && styles.waterMark, !isLive && styles.off]} aria-hidden>
              {arts.length ? (
                arts.map((art) => <FoodArt key={art} art={art} />)
              ) : (
                <Phosphor name={RECORD_ICON[record.kind]} size={24} color={isWater ? colors.waterDeep : colors.text} />
              )}
            </View>
            <AppText size={fontSize.lg} color={isLive ? undefined : colors.muted} style={[styles.label, !isLive && styles.undone]}>
              {label}
            </AppText>
            {isLive ? (
              <IconButton
                icon={RotateCcw}
                variant="ghost"
                accessibilityLabel={`Desfazer ${spoken}`}
                onPress={() => void commit((s) => undoRecord(s, message.id, index, new Date()), "")}
              />
            ) : (
              <AppText size={fontSize.md} color={colors.muted}>
                Desfeito
              </AppText>
            )}
          </View>
        );
      })}
    </View>
  );
}

/** Quanto falta hoje, numa barra com os registros do momento. */
function TurnGauge({ gauge }: { gauge: NonNullable<ChatTurn["gauge"]> }) {
  const styles = useStyles();
  const { colors, scheme } = useTheme();
  const { state } = useApp();
  const view = gaugeView(state, gauge, localDate());
  if (!view) return null;
  const tone = toneOf(gauge, colors, themeMacroColor(scheme).protein);
  return (
    <View style={styles.gauge} testID="turn-gauge">
      <View style={styles.gaugeLine}>
        <Phosphor name={METER_ICON[gauge]} size={24} color={colors.text} />
        <AppText size={fontSize.lg} style={styles.label}>
          {view.label}
        </AppText>
        {view.left && (
          <AppText size={fontSize.lg} color={colors.muted} style={styles.tabular}>
            {view.left}
          </AppText>
        )}
      </View>
      <View style={[styles.track, { backgroundColor: mixColors(tone, colors.bg, TRACK) }]} aria-hidden>
        <View collapsable={false} style={[styles.bar, { width: `${view.percent}%`, backgroundColor: tone }]} />
      </View>
    </View>
  );
}

/**
 * Uma resposta que o app deu sozinho (LocalTurn do web): a frase curta e o que ela resolve ali mesmo — o registro com
 * "Desfazer", a pergunta que espera o "sim", quanto falta e o caminho do que a conversa não faz.
 */
export function LocalTurn({
  message,
  turn,
  time,
  isLatest,
  hasGauge,
  hideBodyNumbers,
  onReply,
}: {
  message: ChatMessage;
  turn: ChatTurn;
  time: string;
  /** Só a última mensagem mostra respostas prontas. */
  isLatest: boolean;
  hasGauge: boolean;
  hideBodyNumbers: boolean;
  onReply: (text: string) => void;
}) {
  const styles = useStyles();
  const { colors } = useTheme();
  const router = useRouter();
  const { openInjection, notify } = useApp();
  const ask = turn.ask?.status === "open" ? turn.ask : null;
  const isDrawn = isOnlyRecords(turn) || (hasGauge && isOnlyGauge(turn));
  const path = turn.go ? CHAT_GO[turn.go] : null;
  const text = ask ? askQuestion(ask, localDate(), hideBodyNumbers) : message.text;
  const { phase, shown } = useTurnTalk(message, isDrawn ? "" : text, useReducedMotion());
  const call = (number: string) => () =>
    void Linking.openURL(`tel:${number}`).catch(() => notify(`Ligue para o ${number}.`, "warning"));
  const go: Record<ChatGo, () => void> = {
    samu: call(CHAT_GO.samu.tel!),
    cvv: call(CHAT_GO.cvv.tel!),
    alergias: () => router.push({ pathname: "/anamnese", params: { secao: String(Math.max(0, sectionIndexOf("allergies"))) } }),
    metas: () => router.navigate(espacoFrontHref()),
    aplicacao: () => openInjection(null),
    lembretes: () => router.navigate(espacoHref("preferencias")),
  };
  return (
    <View style={styles.turn} testID="chat-turn">
      <AppText style={srOnly}>{`Seu agente, às ${time}`}</AppText>
      <View role={ask ? "heading" : undefined} accessibilityLabel={isDrawn ? undefined : text}>
        {isDrawn ? (
          <AppText style={srOnly}>{text}</AppText>
        ) : (
          <TypedText text={text} shown={phase === "dots" ? 0 : phase === "done" ? text.length : shown} color={colors.text} {...SIZE[ask ? "ask" : "say"]} />
        )}
        {phase === "dots" && (
          <View style={styles.dots}>
            <TalkDots color={colors.muted} />
          </View>
        )}
      </View>
      {/* O que a frase sustenta chega quando ela termina; o lugar já está guardado. */}
      <View
        style={[styles.turn, phase !== "done" && styles.waiting]}
        pointerEvents={phase === "done" ? "auto" : "none"}
        aria-hidden={phase !== "done"}
        importantForAccessibility={phase === "done" ? "auto" : "no-hide-descendants"}
        accessibilityElementsHidden={phase !== "done"}
      >
        {!!turn.records?.length && <TurnRecords message={message} records={turn.records} hideBody={hideBodyNumbers} />}
        {ask && <TurnAsk message={message} ask={ask} />}
        {turn.gauge && hasGauge && <TurnGauge gauge={turn.gauge} />}
        {path && turn.go && (
          <View style={styles.row}>
            <TablePill label={path.label} icon={path.icon} isMain={Boolean(path.tel)} onPress={go[turn.go]} />
          </View>
        )}
        {isLatest && !!turn.replies?.length && (
          <View role="group" accessibilityLabel="Respostas prontas" style={styles.row}>
            {turn.replies.map((text) => (
              <TablePill key={text} label={text} onPress={() => onReply(text)} />
            ))}
          </View>
        )}
      </View>
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  turn: { alignSelf: "stretch", gap: 10, minWidth: 0 },
  waiting: { opacity: 0 },
  dots: { position: "absolute", top: 0, left: -22, height: 46 },
  record: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 52 },
  mark: {
    flexShrink: 0,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 2,
    minWidth: 44,
    height: 44,
    paddingHorizontal: 8,
    borderRadius: 22,
    backgroundColor: colors.surface2,
  },
  waterMark: { backgroundColor: colors.waterWash },
  off: { opacity: 0.4 },
  label: { flex: 1, minWidth: 0, fontVariant: ["tabular-nums"] },
  undone: { textDecorationLine: "line-through" },
  gauge: { gap: 8 },
  gaugeLine: { flexDirection: "row", alignItems: "center", gap: 10 },
  track: { height: 10, borderRadius: 5, overflow: "hidden" },
  bar: { height: 10, borderRadius: 5 },
  row: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  tabular: { fontVariant: ["tabular-nums"] },
}));
