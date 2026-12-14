import { useEffect, useRef, useState, type Ref } from "react";
import { Pressable, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, { cancelAnimation, Easing, ReduceMotion, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from "react-native-reanimated";
import { fmtNumber } from "@shared/lib/format";
import { cupLevel } from "@shared/lib/plate";
import { POUR_DELAY_MS, QUICK_WATER_ML, waterOfGoal } from "@shared/lib/water-entry";
import { CelebrationGlow, useCelebration } from "@/components/hoje/celebration";
import { useHop } from "@/components/hoje/use-hop";
import { usePour } from "@/components/quick/use-pour";
import { webAttrs } from "@/components/refeicao/web-a11y";
import { AppText } from "@/components/ui";
import { Phosphor } from "@/components/ui/icons";
import { CountUp } from "@/components/ui/metric";
import { selectionHaptic } from "@/lib/haptics";
import { makeStyles, useThemeColors } from "@/theme/theme";
import { fontSize, mixColors } from "@/theme/tokens";
import type { Stage } from "./stage";

/** O copo cresce com a mesa, entre estes dois tamanhos. */
const CUP = { of: 23, min: 76, max: 112, right: 12, bottom: 16, rim: 6, water: 5, shade: 5 } as const;
const EASE = Easing.bezier(0.16, 1, 0.3, 1);
const FILL_MS = 500;
/** Enchendo, a água segue o dedo de perto. */
const POUR_MS = 100;
/** Segurado, ele cresce para fora do dedo. */
const HELD_SCALE = 1.6;
/** Uma volta da água. */
const SWAY_MS = 9000;
/** Cantos quase iguais: parece um círculo, mas a borda se mexe quando gira. */
const waterShape = (radius: number) => ({
  borderTopLeftRadius: radius * 0.94,
  borderTopRightRadius: radius,
  borderBottomRightRadius: radius * 0.9,
  borderBottomLeftRadius: radius,
});

/** A água do copo, para a gota que voa até o fio do dia. */
export function CupCopy({ size }: { size: number }) {
  const styles = useStyles();
  return <View style={[styles.copy, { borderRadius: size / 2 }]} />;
}

/**
 * O copo visto de cima (WaterCup do web): tocar soma um copo; segurar faz ele crescer e encher e, ao soltar, entra o que
 * foi servido. Com restrição de líquidos (`onAdd` ausente) o toque abre a folha, onde a pessoa digita o volume.
 */
export function WaterCup({
  stage,
  place,
  day,
  ml,
  goalMl,
  isCalling,
  canCelebrate,
  onAdd,
  onOpen,
}: {
  stage: Stage;
  /** O copo, de onde a gota sai. */
  place: Ref<View>;
  day: string;
  ml: number;
  goalMl: number | null;
  /** O agente acabou de falar da água. */
  isCalling: boolean;
  canCelebrate: boolean;
  onAdd?: (ml: number) => Promise<unknown>;
  onOpen: () => void;
}) {
  const styles = useStyles();
  const colors = useThemeColors();
  /** O que já entrou segurando, a partir do total em que a pessoa começou; null fora disso. */
  const [held, setHeld] = useState<{ from: number; added: number } | null>(null);
  const live = useRef(held);
  const pour = usePour((added) => {
    live.current = { from: live.current?.from ?? ml, added };
    setHeld(live.current);
  }, 0);
  const isCelebrating = useCelebration(goalMl !== null && ml >= goalMl, canCelebrate, ml, day);
  const total = held ? held.from + held.added : ml;

  const level = useSharedValue(cupLevel(total, goalMl));
  const grow = useSharedValue(1);
  const target = cupLevel(total, goalMl);
  const isHeld = held !== null;
  useEffect(() => {
    level.value = withTiming(target, { duration: isHeld ? POUR_MS : FILL_MS, easing: EASE, reduceMotion: ReduceMotion.System });
  }, [level, target, isHeld]);
  useEffect(() => {
    grow.value = withTiming(isHeld ? HELD_SCALE : 1, { duration: 150, easing: EASE, reduceMotion: ReduceMotion.System });
  }, [grow, isHeld]);
  // A água quase redonda gira devagar: a borda balança dentro do copo.
  const sway = useSharedValue(0);
  useEffect(() => {
    sway.value = withRepeat(withTiming(360, { duration: SWAY_MS, easing: Easing.linear }), -1, false, undefined, ReduceMotion.System);
    return () => cancelAnimation(sway);
  }, [sway]);
  const hop = useHop(isCalling ? 0 : null);
  const water = useAnimatedStyle(() => ({ transform: [{ scale: level.value }, { rotate: `${sway.value}deg` }] }));
  const lift = useAnimatedStyle(() => ({ transform: [{ scale: grow.value }] }));

  const release = (isKept: boolean) => {
    pour.stop();
    const poured = live.current;
    if (!poured || !onAdd) return;
    const finish = () => {
      live.current = null;
      setHeld(null);
    };
    if (!isKept) return finish();
    // O número fica no que a pessoa serviu até o registro entrar no dia: nada volta para trás.
    void onAdd(poured.added).finally(finish);
  };
  // Só vira "segurar" depois da espera: antes disso, rolar a tela por cima do copo continua livre; enchendo, o dedo que
  // escorrega não rola a página nem interrompe.
  const hold = Gesture.Pan()
    .runOnJS(true)
    .enabled(onAdd !== undefined)
    .activateAfterLongPress(POUR_DELAY_MS)
    .shouldCancelWhenOutside(false)
    .onStart(() => {
      if (live.current) return;
      selectionHaptic();
      pour.start();
    })
    .onEnd((_event, isDone) => release(isDone));

  const size = Math.max(CUP.min, Math.min(CUP.max, stage.unit * CUP.of));
  const round = { width: size, height: size, borderRadius: size / 2 };
  return (
    <GestureDetector gesture={hold} touchAction="pan-y">
      <Animated.View ref={place} collapsable={false} style={[styles.place, round, lift]}>
        {isCelebrating && <CelebrationGlow color={colors.waterDeep} borderRadius={size / 2} />}
        <Animated.View style={hop}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Água: ${waterOfGoal(ml, goalMl)}. ${onAdd ? `Adicionar ${QUICK_WATER_ML} ml; segurar enche` : "Registrar"}`}
            {...webAttrs({ "aria-haspopup": onAdd ? undefined : "dialog" })}
            onPress={() => {
              // No export web, soltar depois de encher também chega aqui como clique: o volume já foi registrado.
              if (live.current) return;
              if (!onAdd) return onOpen();
              void onAdd(QUICK_WATER_ML);
            }}
            testID="day-cup"
            style={[
              styles.cup,
              round,
              { backgroundColor: mixColors(colors.water, colors.plate, 0.2), boxShadow: `0px ${CUP.shade}px 0px ${colors.tableShade}` },
            ]}
          >
            <Animated.View
              pointerEvents="none"
              style={[styles.water, waterShape(size / 2 - CUP.water), water]}
            />
            {/* A borda branca do copo fica por cima da água. */}
            <View pointerEvents="none" collapsable={false} style={[styles.rim, { borderRadius: size / 2 }]} />
            {!held && <Phosphor name="drop" size={20} color={colors.plateInk} />}
            <AppText isExact size={fontSize.lg} color={colors.plateInk} lineHeight={21} maxFontSizeMultiplier={1.1} style={styles.tabular}>
              {held ? `+${fmtNumber(held.added)}` : <CountUp value={ml} />}
            </AppText>
            <AppText isExact size={fontSize["2xs"]} color={colors.plateInk} lineHeight={14} maxFontSizeMultiplier={1.1}>
              ml
            </AppText>
          </Pressable>
        </Animated.View>
      </Animated.View>
    </GestureDetector>
  );
}

const useStyles = makeStyles((colors) => ({
  place: { position: "absolute", zIndex: 2, right: CUP.right, bottom: CUP.bottom, transformOrigin: "80% 88%" },
  cup: { alignItems: "center", justifyContent: "center" },
  water: { position: "absolute", top: CUP.water, right: CUP.water, bottom: CUP.water, left: CUP.water, backgroundColor: colors.water },
  rim: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0, borderWidth: CUP.rim, borderColor: colors.plate },
  copy: { flex: 1, backgroundColor: colors.water },
  tabular: { fontVariant: ["tabular-nums"] },
}));
