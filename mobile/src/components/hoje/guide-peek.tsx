import { useRouter } from "expo-router";
import { useEffect } from "react";
import { Pressable, useWindowDimensions, View } from "react-native";
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { usePeek, useTalk } from "@shared/lib/use-guide";
import { Phosphor } from "@/components/ui/icons";
import { useApp } from "@/state/app-context";
import { makeStyles, useThemeColors } from "@/theme/theme";
import { fontSize } from "@/theme/tokens";
import { BalloonTail, TalkDots, TypedText } from "./balloon";

/** Abas de leitura: na própria conversa, o agente não interrompe. */
const READING: ReadonlySet<string> = new Set(["/diario", "/evolucao", "/espaco"]);
const OPEN = { duration: 320, easing: Easing.bezier(0.16, 1, 0.3, 1) } as const;
/** Barra: 8 px de cada lado, quatro abas iguais e o botão da mesa (72 com a folga) no meio; o agente é a segunda. A ponta fica a 5 px do início do desenho. */
const BAR = { side: 8, table: 72, tip: 5, height: 70 } as const;

/** O balão que sai do ícone do agente quando chega a hora de algo e a pessoa está em outra aba (GuidePeek do web). */
export function GuidePeek({ pathname }: { pathname: string }) {
  const { state, clock, isQuickOpen } = useApp();
  const router = useRouter();
  const isHome = pathname === "/";
  const { talk, close } = usePeek(state, clock, { isHome, isPaused: isQuickOpen || !(isHome || READING.has(pathname)) });
  if (!talk) return null;
  return (
    <PeekBalloon
      key={talk.key}
      text={talk.text}
      talkKey={`espia:${talk.key}`}
      onOpen={() => {
        close();
        router.navigate("/");
      }}
      onClose={close}
    />
  );
}

function PeekBalloon({ text, talkKey, onOpen, onClose }: { text: string; talkKey: string; onOpen: () => void; onClose: () => void }) {
  const styles = useStyles();
  const colors = useThemeColors();
  const isReduced = useReducedMotion();
  const bottom = BAR.height + useSafeAreaInsets().bottom;
  const tab = BAR.side + ((useWindowDimensions().width - 2 * BAR.side - BAR.table) / 4) * 1.5;
  const { phase, shown } = useTalk(talkKey, text, isReduced);
  const open = useSharedValue(isReduced ? 1 : 0);
  useEffect(() => {
    open.value = isReduced ? 1 : withTiming(1, OPEN);
  }, [open, isReduced]);
  const rise = useAnimatedStyle(() => ({ transform: [{ translateY: (1 - open.value) * 10 }, { scale: 0.8 + open.value * 0.2 }] }));
  return (
    <Animated.View pointerEvents="box-none" style={[styles.place, { bottom }, rise]} testID="guide-peek">
      <View accessibilityLiveRegion="polite" style={styles.balloon}>
        <Pressable accessibilityRole="button" accessibilityLabel={text} onPress={onOpen} style={({ pressed }) => [styles.say, pressed && styles.pressed]}>
          <TypedText text={text} shown={phase === "dots" ? 0 : shown} size={fontSize.lg} lineHeight={22} color={colors.bg} />
          {phase === "dots" && <TalkDots color={colors.bg} />}
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Fechar o balão do agente"
          onPress={onClose}
          style={({ pressed }) => [styles.close, pressed && styles.pressed]}
        >
          <Phosphor name="x" size={20} color={colors.bg} />
        </Pressable>
      </View>
      <View style={styles.tail}>
        <BalloonTail color={colors.text} left={tab - BAR.tip} />
      </View>
    </Animated.View>
  );
}

const useStyles = makeStyles((colors) => ({
  place: { position: "absolute", left: 0, right: 0, alignItems: "center", transformOrigin: "center bottom" },
  balloon: { flexDirection: "row", alignItems: "center", maxWidth: "92%", borderRadius: 20, backgroundColor: colors.text },
  say: { flexShrink: 1, minHeight: 52, justifyContent: "center", paddingVertical: 12, paddingLeft: 18, paddingRight: 4 },
  close: { width: 48, height: 48, alignItems: "center", justifyContent: "center" },
  pressed: { opacity: 0.6 },
  tail: { alignSelf: "stretch" },
}));
