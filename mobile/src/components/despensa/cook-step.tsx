import { Sun } from "@/components/ui/icons";
import type { Ref } from "react";
import { Pressable, useWindowDimensions, View } from "react-native";
import { COOK_COPY, newTimer, type StepTimer as Timer } from "@shared/lib/cook-timer";
import { srOnly } from "@/components/refeicao/web-a11y";
import { AppText } from "@/components/ui";
import { useIosAnnouncement } from "@/lib/announce";
import { makeStyles, useThemeColors } from "@/theme/theme";
import { fontSize } from "@/theme/tokens";
import { StepExtras } from "./recipe-chips";
import { StepTimer, type TimerAction } from "./step-timer";
import type { KeepAwakeState } from "./use-keep-awake";

/** Abaixo desta largura o texto do passo desce um degrau (o @media 390px do web). */
const WIDE_STEP_TEXT = 390;
const MIN_TOUCH = 44;

type Props = {
  /** Índice do passo (0 = primeiro). */
  step: number;
  total: number;
  /** Texto do passo já mascarado. */
  text: string;
  extras: string[];
  timerMin: number | null;
  /** Timer do passo (null = ainda não tocado: mostra o tempo cheio). */
  timer: Timer | null;
  now: number;
  awake: KeepAwakeState;
  /** Último anúncio do timer ("Timer do passo 2 iniciado: 25 min."), lido pelo leitor de tela. */
  announcement: string;
  headingRef: Ref<View>;
  onTimer: (action: TimerAction) => void;
  onFullRecipe: () => void;
};

/**
 * Um passo do modo preparo em tela cheia (AGENTE-11): título que recebe o foco, segmentos do
 * progresso, texto grande, tempo e temperatura, o timer do passo e o aviso de tela acesa.
 */
export function CookStep({ step, total, text, extras, timerMin, timer, now, awake, announcement, headingRef, onTimer, onFullRecipe }: Props) {
  const styles = useStyles();
  const colors = useThemeColors();
  const { width } = useWindowDimensions();
  const textSize = width < WIDE_STEP_TEXT ? fontSize["4xl"] : fontSize["5xl"];
  // Timer iniciado, pausado ou no fim: região viva no Android e no web; no iOS, o leitor de tela fala.
  useIosAnnouncement(announcement);
  return (
    <View testID="recipe-step-mode" style={styles.root}>
      <View style={styles.top}>
        <View ref={headingRef} accessible accessibilityRole="header" tabIndex={-1} accessibilityLiveRegion="polite">
          <AppText heading size={fontSize.lg} color={colors.muted}>
            {`Passo ${step + 1} de ${total}`}
          </AppText>
        </View>
        {awake === "on" ? (
          <View role="status" style={styles.awake}>
            <Sun size={16} color={colors.muted} />
            <AppText size={fontSize.base} color={colors.muted}>
              {COOK_COPY.awake}
            </AppText>
          </View>
        ) : null}
      </View>
      <View style={styles.progress} aria-hidden importantForAccessibility="no-hide-descendants">
        {Array.from({ length: total }, (_, i) => (
          <View key={i} style={[styles.segment, i <= step && styles.segmentOn]} />
        ))}
      </View>
      <AppText size={textSize} lineHeight={textSize * 1.3} testID="recipe-step-text">
        {text}
      </AppText>
      <StepExtras extras={extras} />
      {timerMin !== null ? (
        <StepTimer minutes={timerMin} timer={timer ?? newTimer(timerMin)} now={now} onAction={onTimer} />
      ) : null}
      {awake === "unavailable" ? (
        <AppText size={fontSize.base} color={colors.muted} align="center" testID="cook-awake-hint">
          {COOK_COPY.awakeHint}
        </AppText>
      ) : null}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Ver receita completa"
        onPress={onFullRecipe}
        style={({ pressed }) => [styles.link, pressed && styles.pressed]}
      >
        <AppText size={fontSize.md}>
          Ver receita completa
        </AppText>
      </Pressable>
      <AppText role="status" accessibilityLiveRegion="polite" style={srOnly}>
        {announcement}
      </AppText>
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  root: { gap: 22 },
  top: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 8 },
  progress: { flexDirection: "row", gap: 4, marginTop: -8 },
  segment: { flex: 1, height: 3, borderRadius: 2, backgroundColor: colors.borderSoft },
  segmentOn: { backgroundColor: colors.text },
  awake: { flexDirection: "row", alignItems: "center", gap: 6 },
  link: { alignSelf: "center", minHeight: MIN_TOUCH, justifyContent: "center" },
  pressed: { opacity: 0.7 },
}));
