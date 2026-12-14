import { useEffect, useRef, type ReactNode } from "react";
import { Pressable, TextInput, View } from "react-native";
import Animated, { useReducedMotion, type CSSAnimationKeyframes } from "react-native-reanimated";
import type { PhosphorName } from "@shared/design/phosphor";
import type { ChatSuggestion } from "@shared/lib/agent-presentation";
import { AppText, LiveAnnouncement } from "@/components/ui";
import { Phosphor } from "@/components/ui/icons";
import { makeStyles, useThemeColors } from "@/theme/theme";
import { fontFamily, fontSize, textSize } from "@/theme/tokens";
import { AttachButton } from "./attach-sheet";
import { PromptPill, PromptPills } from "./prompt-pill";
import { useVoice } from "./use-voice";

export const MAX_INPUT = 6000;
/** O contador de caracteres só aparece perto do limite. */
const COUNTER_FROM = MAX_INPUT * 0.8;

const PADDING = 16;
/** O botão de enviar vira microfone no mesmo lugar: um toque duplo no envio não pode abrir o ditado. */
const MIC_REST_MS = 700;

const BAR: CSSAnimationKeyframes = { from: { transform: [{ scaleY: 0.25 }] }, to: { transform: [{ scaleY: 1 }] } };
/** Atraso de cada barra: fora de passo, como uma voz. */
const BAR_DELAYS = ["0s", "-0.35s", "-0.6s", "-0.2s"] as const;

/** Quatro barras que se mexem enquanto o aparelho ouve. */
function ListenBars() {
  const styles = useStyles();
  const isReduced = useReducedMotion();
  return (
    <View style={styles.bars} aria-hidden>
      {BAR_DELAYS.map((delay) => (
        <Animated.View
          key={delay}
          style={[
            styles.bar,
            !isReduced && {
              animationName: BAR,
              animationDuration: "0.9s",
              animationDelay: delay,
              animationDirection: "alternate",
              animationIterationCount: "infinite",
            },
          ]}
        />
      ))}
    </View>
  );
}

/** O botão à direita do campo: microfone, enviar ou fechar a fala, sempre no mesmo lugar. */
function DockButton({ icon, label, isDisabled = false, onPress }: { icon: PhosphorName; label: string; isDisabled?: boolean; onPress: () => void }) {
  const styles = useStyles();
  const colors = useThemeColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: isDisabled }}
      disabled={isDisabled}
      onPress={onPress}
      style={({ pressed }) => [styles.send, isDisabled && styles.sendDisabled, pressed && styles.sendPressed]}
    >
      <Phosphor name={icon} size={24} color={colors.onAction} />
    </Pressable>
  );
}

type Props = {
  value: string;
  onChange: (value: string) => void;
  onSubmit: (text: string, isVoice: boolean) => void;
  /** Envio possível agora (sem outra mensagem em curso). */
  canSend: boolean;
  /** A tela está à vista; fora dela, a escuta se encerra. */
  isFocused: boolean;
  /** Atalhos do app; a tela só passa quando a última resposta não trouxe as próprias sugestões. */
  suggestions: ChatSuggestion[];
  onSuggestion: (suggestion: ChatSuggestion) => void;
  /** A pessoa começou a falar: a leitura em voz alta se cala. */
  onListen: () => void;
  onVoiceError: (message: string) => void;
  /** Por que a mensagem do campo não foi: fica junto dele, com o texto preservado. */
  notice?: ReactNode;
  paddingBottom: number;
  /** "+" → Foto do prato (data URL já reduzida). */
  onAttachPhoto: (dataUrl: string) => void;
  /** "+" → Exame. */
  onOpenExams: () => void;
  /** "+" → Despensa. */
  onOpenPantry: () => void;
  /** "+" → Analisar meu perfil (pedido pronto ao agente). */
  onAnalyzeProfile: () => void;
  /** "Analisar meu perfil" habilitado: agente disponível e nada em curso. */
  canAnalyze: boolean;
};

/**
 * Barra fixa do chat (ChatDock do web): "+" (foto do prato, exame, despensa, análise do perfil), o campo e um botão só à
 * direita. Com o campo vazio ele é o microfone, e a fala é enviada sozinha quando a pessoa para; com texto, envia. Os
 * atalhos do app só aparecem quando a última resposta não trouxe sugestões nem espera resposta.
 */
export function ChatDock({
  value,
  onChange,
  onSubmit,
  canSend,
  isFocused,
  suggestions,
  onSuggestion,
  onListen,
  onVoiceError,
  notice,
  paddingBottom,
  onAttachPhoto,
  onOpenExams,
  onOpenPantry,
  onAnalyzeProfile,
  canAnalyze,
}: Props) {
  const styles = useStyles();
  const colors = useThemeColors();
  const lastSent = useRef(0);
  const submit = (text: string, isVoice: boolean) => {
    if (!text.trim() || !canSend) return;
    lastSent.current = Date.now();
    onSubmit(text.slice(0, MAX_INPUT), isVoice);
  };
  const voice = useVoice({
    // Sem poder enviar agora, a fala fica escrita no campo.
    onSaid: (text) => (canSend ? submit(text, true) : onChange(text)),
    onPart: onChange,
    onError: onVoiceError,
  });
  const { cancel } = voice;
  useEffect(() => {
    if (!isFocused) cancel();
  }, [isFocused, cancel]);
  const listen = () => {
    if (Date.now() - lastSent.current < MIC_REST_MS) return;
    onListen();
    void voice.start();
  };
  const isMic = voice.isSupported && !value.trim();
  return (
    <View style={[styles.dock, { paddingBottom }]}>
      {suggestions.length ? (
        <PromptPills label="Sugestões" inset={PADDING}>
          {suggestions.map((suggestion) => (
            <PromptPill key={suggestion.label} text={suggestion.label} icon={suggestion.icon} onPress={() => onSuggestion(suggestion)} />
          ))}
        </PromptPills>
      ) : null}
      {notice}
      {value.length >= COUNTER_FROM ? (
        <AppText size={fontSize.sm} color={colors.muted} style={styles.counter}>
          {`${value.length}/${MAX_INPUT}`}
        </AppText>
      ) : null}
      <View style={styles.form}>
        <AttachButton
          onAttachPhoto={onAttachPhoto}
          onOpenExams={onOpenExams}
          onOpenPantry={onOpenPantry}
          onAnalyzeProfile={onAnalyzeProfile}
          canAnalyze={canAnalyze}
        />
        {voice.isListening ? (
          <View style={[styles.field, styles.listening]}>
            <ListenBars />
            <AppText size={fontSize.md} lineHeight={22} style={styles.heard} testID="chat-heard">
              {voice.heard || "Ouvindo"}
            </AppText>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Cancelar ditado"
              onPress={voice.cancel}
              style={({ pressed }) => [styles.cancel, pressed && styles.sendPressed]}
            >
              <Phosphor name="x" size={22} color={colors.text} />
            </Pressable>
          </View>
        ) : (
          <View style={styles.field}>
            <TextInput
              accessibilityLabel="Mensagem para o agente"
              placeholder="Mensagem"
              placeholderTextColor={colors.muted}
              multiline
              maxLength={MAX_INPUT}
              value={value}
              onChangeText={onChange}
              style={styles.input}
            />
          </View>
        )}
        {voice.isListening ? (
          <DockButton key="finish" icon="arrowUp" label="Enviar o que falei" onPress={voice.finish} />
        ) : isMic ? (
          <DockButton key="mic" icon="microphone" label="Ditar mensagem" isDisabled={!canSend} onPress={listen} />
        ) : (
          <DockButton key="send" icon="arrowUp" label="Enviar mensagem" isDisabled={!value.trim() || !canSend} onPress={() => submit(value, false)} />
        )}
        <LiveAnnouncement message={voice.isListening ? "Ouvindo. Quando você parar de falar, a mensagem é enviada." : ""} />
      </View>
    </View>
  );
}

const useStyles = makeStyles((colors, scheme) => ({
  dock: { gap: 10, paddingTop: 12, paddingHorizontal: PADDING, backgroundColor: colors.bg },
  counter: { alignSelf: "flex-end", fontVariant: ["tabular-nums"] },
  /** "+", campo e o botão que fala ou envia. */
  form: { flexDirection: "row", alignItems: "flex-end", gap: 8 },
  field: {
    flex: 1,
    minWidth: 0,
    flexDirection: "row",
    alignItems: "flex-end",
    minHeight: 48,
    paddingLeft: 16,
    paddingRight: 2,
    paddingVertical: 2,
    borderRadius: 16,
    backgroundColor: colors.surface2,
  },
  listening: { alignItems: "center", gap: 12, boxShadow: `0px 0px 0px 1px ${colors.text}` },
  heard: { flex: 1, minWidth: 0, paddingVertical: 9 },
  cancel: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  bars: { flexDirection: "row", alignItems: "center", gap: 3, height: 22 },
  bar: { width: 3, height: 22, borderRadius: 2, backgroundColor: colors.tomato },
  input: {
    flex: 1,
    minHeight: 44,
    maxHeight: 140,
    paddingVertical: 11,
    paddingHorizontal: 0,
    color: colors.text,
    fontFamily: fontFamily(),
    fontSize: textSize(fontSize.md, scheme),
  },
  send: {
    width: 44,
    height: 44,
    marginBottom: 2,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.action,
  },
  sendDisabled: { opacity: 0.45 },
  sendPressed: { transform: [{ scale: 0.94 }] },
}));
