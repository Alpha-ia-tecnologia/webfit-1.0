import { useEffect, useRef, type ReactNode } from "react";
import { Pressable, View } from "react-native";
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from "react-native-reanimated";
import Svg, { Path } from "react-native-svg";
import { titleTier } from "@shared/lib/day";
import type { GuideReply } from "@shared/lib/guide";
import { useTalk } from "@shared/lib/use-guide";
import { webAttrs } from "@/components/refeicao/web-a11y";
import { AppText } from "@/components/ui";
import { TablePill } from "@/components/ui/table-pill";
import { makeStyles, useThemeColors } from "@/theme/theme";
import { fontSize } from "@/theme/tokens";

/** O que o balão diz: `key` muda com o assunto e faz o agente digitar de novo. */
export interface Voice {
  key: string;
  text: string;
}

const EASE = Easing.bezier(0.16, 1, 0.3, 1);
const OPEN_MS = 320;
const DOT_MS = 270;
const DOT_REST_MS = 360;
const DOT_STEP_MS = 140;
/** O balão nasce deste tamanho e visível: uma animação que não rode nunca deixa a tela sem a fala. */
const BORN = 0.8;
/** O balão pequeno, com os três pontos. */
const SMALL = { width: 84, height: 52 } as const;
const TAIL = { width: 22, height: 14, left: 26, path: "M0 0 H22 C14 2 9 7 5 14 C6 8 4 3 0 0 Z" } as const;
const SIZES: Record<ReturnType<typeof titleTier>, { size: number; lineHeight: number }> = {
  base: { size: fontSize["2xl"], lineHeight: 27 },
  long: { size: fontSize.xl, lineHeight: 24.5 },
  xlong: { size: fontSize.xl, lineHeight: 25.5 },
};

/** A ponta do balão. */
export function BalloonTail({ color, left = TAIL.left }: { color: string; left?: number }) {
  return (
    <View pointerEvents="none" style={{ marginTop: -1, marginLeft: left, width: TAIL.width, height: TAIL.height }}>
      <Svg width={TAIL.width} height={TAIL.height}>
        <Path d={TAIL.path} fill={color} />
      </Svg>
    </View>
  );
}

function Dot({ index, color }: { index: number; color: string }) {
  const styles = useStyles();
  const up = useSharedValue(0);
  useEffect(() => {
    up.value = withDelay(
      index * DOT_STEP_MS,
      withRepeat(
        withSequence(withTiming(1, { duration: DOT_MS }), withTiming(0, { duration: DOT_MS }), withTiming(0, { duration: DOT_REST_MS })),
        -1,
      ),
    );
    return () => cancelAnimation(up);
  }, [index, up]);
  const bounce = useAnimatedStyle(() => ({ opacity: 0.35 + up.value * 0.65, transform: [{ translateY: -5 * up.value }] }));
  return <Animated.View style={[styles.dot, { backgroundColor: color }, bounce]} />;
}

/** Os três pontos de quem está digitando. */
export function TalkDots({ color }: { color: string }) {
  const styles = useStyles();
  return (
    <View pointerEvents="none" style={styles.dots} aria-hidden testID="talk-dots">
      {[0, 1, 2].map((index) => (
        <Dot key={index} index={index} color={color} />
      ))}
    </View>
  );
}

/** A frase letra a letra. O que ainda não apareceu já ocupa o lugar: nada pula quando ela cresce. */
export function TypedText({ text, shown, size, lineHeight, color }: { text: string; shown: number; size: number; lineHeight: number; color: string }) {
  return (
    <AppText size={size} lineHeight={lineHeight} color={color}>
      {text.slice(0, shown)}
      {shown < text.length && (
        <AppText size={size} lineHeight={lineHeight} color="transparent">
          {text.slice(shown)}
        </AppText>
      )}
    </AppText>
  );
}

/**
 * O lugar do balão tem a altura da fala, sem sobra em cima. Enquanto o agente só comenta um registro (`isAside`), a
 * altura da fala fica guardada: a mesa não foge do dedo de quem está tocando no copo.
 */
export function BalloonPlace({ isAside, children }: { isAside: boolean; children: ReactNode }) {
  const height = useRef(0);
  return (
    <View
      style={{ minHeight: isAside ? height.current : 0, justifyContent: "flex-end" }}
      onLayout={({ nativeEvent }) => {
        if (!isAside) height.current = nativeEvent.layout.height;
      }}
      testID="balloon-place"
    >
      {children}
    </View>
  );
}

/** O fundo do balão: pequeno com os pontos, do tamanho da frase quando ela começa. */
function Growing({ isSmall, isReduced, color, children }: { isSmall: boolean; isReduced: boolean; color: string; children: ReactNode }) {
  const styles = useStyles();
  const size = useSharedValue({ width: 0, height: 0 });
  const open = useSharedValue(isSmall ? 0 : 1);
  const enter = useSharedValue(isReduced ? 1 : 0);
  useEffect(() => {
    enter.value = isReduced ? 1 : withTiming(1, { duration: OPEN_MS, easing: EASE });
  }, [enter, isReduced]);
  useEffect(() => {
    open.value = isReduced ? 1 : withTiming(isSmall ? 0 : 1, { duration: OPEN_MS, easing: EASE });
  }, [open, isSmall, isReduced]);
  // Sem filhos e fora do fluxo: mudar o tamanho não mexe no resto da tela, e o canto continua redondo.
  const back = useAnimatedStyle(() => {
    const { width, height } = size.value;
    if (!width) return { left: 0, bottom: 0, width: "100%", height: "100%" };
    return {
      left: 0,
      bottom: 0,
      width: SMALL.width + (width - SMALL.width) * open.value,
      height: SMALL.height + (height - SMALL.height) * open.value,
    };
  });
  const rise = useAnimatedStyle(() => ({ transform: [{ scale: BORN + enter.value * (1 - BORN) }] }));
  return (
    <Animated.View style={[styles.balloon, rise]}>
      <View
        onLayout={({ nativeEvent: { layout } }) => {
          size.value = { width: layout.width, height: layout.height };
        }}
      >
        <Animated.View pointerEvents="none" collapsable={false} style={[styles.back, { backgroundColor: color }, back]} />
        {children}
      </View>
      <BalloonTail color={color} />
    </Animated.View>
  );
}

/**
 * O balão do agente, com a ponta voltada para a mesa (Balloon do web): os três pontos, a frase sendo digitada e, pronta,
 * um botão que abre os motivos (`onOpen`). `onSpoken` avisa que acabou de falar agora (não quando já tinha dito).
 */
export function Balloon({ voice, onOpen, onSpoken, testID }: { voice: Voice; onOpen?: () => void; onSpoken?: () => void; testID?: string }) {
  const styles = useStyles();
  const colors = useThemeColors();
  const isReduced = useReducedMotion();
  const { phase, shown } = useTalk(voice.key, voice.text, isReduced);
  const isTalking = phase !== "done";
  const wasTalking = useRef(false);
  const spoken = useRef(onSpoken);
  useEffect(() => {
    spoken.current = onSpoken;
  });
  useEffect(() => {
    if (!isTalking && wasTalking.current) spoken.current?.();
    wasTalking.current = isTalking;
  }, [isTalking, voice.key]);
  const line = (
    <>
      <TypedText text={voice.text} shown={phase === "dots" ? 0 : shown} color={colors.text} {...SIZES[titleTier(voice.text)]} />
      {phase === "dots" && <TalkDots color={colors.muted} />}
    </>
  );
  return (
    <Growing isSmall={phase === "dots"} isReduced={isReduced} color={colors.surface2}>
      <View role="heading" aria-level={2} accessibilityLabel={onOpen ? undefined : voice.text}>
        {onOpen ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={voice.text}
            {...webAttrs({ "aria-haspopup": "dialog" })}
            onPress={onOpen}
            testID={testID}
            style={({ pressed }) => [styles.say, pressed && styles.pressed]}
          >
            {line}
          </Pressable>
        ) : (
          <View style={styles.say} testID={testID}>
            {line}
          </View>
        )}
      </View>
    </Growing>
  );
}

/** O agente lendo o que a pessoa acabou de dizer: o balão pequeno, só com os três pontos. */
export function Thinking() {
  const styles = useStyles();
  const colors = useThemeColors();
  return (
    <View role="status" accessibilityLabel="O agente está pensando" style={styles.balloon} testID="thinking">
      <View collapsable={false} style={[SMALL, styles.thinking, { backgroundColor: colors.surface2 }]}>
        <TalkDots color={colors.muted} />
      </View>
      <BalloonTail color={colors.surface2} />
    </View>
  );
}

/** As respostas de um toque, que chegam quando o agente termina de falar. O lugar delas já fica guardado. */
export function Replies({
  replies,
  isReady,
  isBusy,
  onReply,
}: {
  replies: readonly GuideReply[];
  isReady: boolean;
  isBusy: boolean;
  onReply: (reply: GuideReply) => void;
}) {
  const styles = useStyles();
  const isReduced = useReducedMotion();
  const show = useSharedValue(isReady ? 1 : 0);
  useEffect(() => {
    show.value = isReduced || !isReady ? Number(isReady) : withTiming(1, { duration: 250, easing: EASE });
  }, [show, isReady, isReduced]);
  const rise = useAnimatedStyle(() => ({ transform: [{ translateY: (1 - show.value) * 8 }] }));
  return (
    <Animated.View
      role="group"
      accessibilityLabel="Responder ao agente"
      aria-hidden={!isReady}
      importantForAccessibility={isReady ? "auto" : "no-hide-descendants"}
      accessibilityElementsHidden={!isReady}
      pointerEvents={isReady ? "auto" : "none"}
      style={[styles.replies, !isReady && styles.waiting, rise]}
      testID="guide-replies"
    >
      {replies.map((reply, index) => (
        <TablePill
          key={`${reply.kind}:${reply.label}`}
          label={reply.label}
          icon={reply.icon}
          isMain={index === 0}
          isDisabled={isBusy}
          onPress={() => onReply(reply)}
        />
      ))}
    </Animated.View>
  );
}

const useStyles = makeStyles(() => ({
  balloon: { alignSelf: "flex-start", maxWidth: "100%", transformOrigin: "left bottom" },
  back: { position: "absolute", borderRadius: 22 },
  thinking: { borderRadius: 22 },
  say: { minHeight: 52, justifyContent: "center", paddingVertical: 12, paddingHorizontal: 18 },
  pressed: { opacity: 0.6 },
  dots: { position: "absolute", bottom: 22, left: 24, flexDirection: "row", gap: 6 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  /** Aparecer é do React, não da animação: as respostas só deslizam. */
  waiting: { opacity: 0 },
  replies: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
}));
