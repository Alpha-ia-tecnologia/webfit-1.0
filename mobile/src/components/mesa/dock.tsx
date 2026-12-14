import type { ReactNode } from "react";
import { Pressable, TextInput, useWindowDimensions, View } from "react-native";
import Animated, { useReducedMotion, type CSSAnimationKeyframes } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { TableAct, TableButton, TableDock } from "@shared/lib/table-voice";
import { webAttrs } from "@/components/refeicao/web-a11y";
import { Phosphor } from "@/components/ui/icons";
import { makeStyles, useThemeColors } from "@/theme/theme";
import { fontFamily, fontSize, textSize } from "@/theme/tokens";

/** Altura da barra e do botão do meio: tela baixa encolhe os dois antes de apertar o prato. */
const SIZES = [
  { from: 700, dock: 118, main: 84 },
  { from: 600, dock: 100, main: 72 },
  { from: 0, dock: 88, main: 64 },
] as const;
const SIDE = 56;
const MAX_INPUT = 1000;
const WAVE: CSSAnimationKeyframes = { from: { opacity: 0.35, transform: [{ scale: 1 }] }, to: { opacity: 0, transform: [{ scale: 1.7 }] } };

export function useDockSize(): { dock: number; main: number } {
  const { height } = useWindowDimensions();
  return SIZES.find(({ from }) => height >= from)!;
}

function Side({ button, onAct }: { button: TableButton; onAct: (act: TableAct) => void }) {
  const styles = useStyles();
  const colors = useThemeColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={button.label}
      accessibilityState={{ selected: button.isCurrent, disabled: button.isDisabled }}
      {...webAttrs({ "aria-current": button.isCurrent || undefined })}
      disabled={button.isDisabled}
      onPress={() => onAct(button.act)}
      style={({ pressed }) => [styles.side, button.isCurrent && styles.current, pressed && styles.pressed]}
    >
      <Phosphor name={button.icon} size={29} color={colors.text} />
    </Pressable>
  );
}

/** A barra da mesa (Dock do web): uma ação principal no meio e as outras dos lados, sempre no mesmo lugar do polegar. */
export function Dock({
  before,
  main,
  after,
  isListening,
  onAct,
  children,
}: TableDock & {
  isListening: boolean;
  onAct: (act: TableAct) => void;
  /** O campo de escrever, por cima dos botões. */
  children?: ReactNode;
}) {
  const styles = useStyles();
  const colors = useThemeColors();
  const isReduced = useReducedMotion();
  const size = useDockSize();
  const round = { width: size.main, height: size.main, borderRadius: size.main / 2 };
  return (
    <View style={{ paddingBottom: useSafeAreaInsets().bottom, backgroundColor: colors.bg }}>
      <View role="group" accessibilityLabel="Ações da mesa" style={[styles.dock, { height: size.dock }]} testID="dock">
        <View style={styles.duo}>
          {before.map((button) => (
            <Side key={button.label} button={button} onAct={onAct} />
          ))}
        </View>
        <View style={round}>
          {isListening &&
            !isReduced &&
            (["0s", "0.6s"] as const).map((delay) => (
              <Animated.View
                key={delay}
                pointerEvents="none"
                style={[
                  styles.wave,
                  round,
                  { animationName: WAVE, animationDuration: "1.5s", animationDelay: delay, animationIterationCount: "infinite", animationTimingFunction: "ease-out" },
                ]}
              />
            ))}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={main.label}
            accessibilityState={{ disabled: main.isDisabled }}
            disabled={main.isDisabled}
            onPress={() => onAct(main.act)}
            testID="dock-main"
            style={({ pressed }) => [
              styles.main,
              round,
              isListening && styles.listening,
              main.isDisabled && styles.disabled,
              pressed && styles.pressed,
            ]}
          >
            <Phosphor name={main.icon} size={38} color={colors.onAction} />
          </Pressable>
        </View>
        <View style={styles.duo}>
          {after.map((button) => (
            <Side key={button.label} button={button} onAct={onAct} />
          ))}
        </View>
        {children}
      </View>
    </View>
  );
}

/** Escrever na própria mesa (DockInput do web); o balão à esquerda abre a conversa inteira. */
export function DockInput({
  value,
  isBusy,
  onChange,
  onSend,
  onChat,
  onClose,
}: {
  value: string;
  isBusy: boolean;
  onChange: (value: string) => void;
  onSend: () => void;
  onChat: () => void;
  onClose: () => void;
}) {
  const styles = useStyles();
  const colors = useThemeColors();
  const hasText = !!value.trim();
  const send = () => {
    if (hasText && !isBusy) onSend();
  };
  return (
    <View style={styles.form} testID="dock-input">
      <Pressable accessibilityRole="button" accessibilityLabel="Abrir a conversa" onPress={onChat} style={({ pressed }) => [styles.round, pressed && styles.pressed]}>
        <Phosphor name="chatText" size={26} color={colors.text} />
      </Pressable>
      <TextInput
        autoFocus
        accessibilityLabel="Mensagem para o agente"
        placeholder="comi 2 ovos e pão"
        placeholderTextColor={colors.muted}
        maxLength={MAX_INPUT}
        returnKeyType="send"
        submitBehavior="submit"
        value={value}
        onChangeText={onChange}
        onSubmitEditing={send}
        style={styles.input}
      />
      {hasText ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Enviar"
          accessibilityState={{ disabled: isBusy }}
          disabled={isBusy}
          onPress={send}
          style={({ pressed }) => [styles.round, styles.send, pressed && styles.pressed]}
        >
          <Phosphor name="arrowUp" size={26} color={colors.onAction} />
        </Pressable>
      ) : (
        <Pressable accessibilityRole="button" accessibilityLabel="Fechar o campo" onPress={onClose} style={({ pressed }) => [styles.round, pressed && styles.pressed]}>
          <Phosphor name="x" size={26} color={colors.text} />
        </Pressable>
      )}
    </View>
  );
}

const useStyles = makeStyles((colors, scheme) => ({
  dock: { flexDirection: "row", alignItems: "center", paddingHorizontal: 8 },
  duo: { flex: 1, flexDirection: "row", justifyContent: "space-evenly" },
  side: { width: SIDE, height: SIDE, borderRadius: SIDE / 2, alignItems: "center", justifyContent: "center" },
  current: { backgroundColor: colors.wash },
  main: { alignItems: "center", justifyContent: "center", backgroundColor: colors.action },
  listening: { backgroundColor: colors.tomato },
  wave: { position: "absolute", top: 0, left: 0, backgroundColor: colors.tomato },
  disabled: { opacity: 0.6 },
  pressed: { transform: [{ scale: 0.94 }] },
  form: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 8,
    backgroundColor: colors.bg,
  },
  round: { width: 52, height: 52, borderRadius: 26, alignItems: "center", justifyContent: "center" },
  send: { backgroundColor: colors.action },
  input: {
    flex: 1,
    minWidth: 0,
    height: 56,
    paddingHorizontal: 18,
    borderRadius: 20,
    backgroundColor: colors.wash,
    color: colors.text,
    fontFamily: fontFamily(),
    fontSize: textSize(fontSize.lg, scheme),
  },
}));
