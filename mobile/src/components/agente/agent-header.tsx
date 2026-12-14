import { Pressable, View } from "react-native";
import Svg, { Circle, Path } from "react-native-svg";
import type { DayRing } from "@shared/lib/agent-day";
import { arcDash } from "@shared/lib/charts";
import { toneOf } from "@/components/evolucao/evol-stage";
import { circlePath } from "@/components/hoje/ring-path";
import { webAttrs } from "@/components/refeicao/web-a11y";
import { Phosphor } from "@/components/ui/icons";
import { makeStyles, useTheme } from "@/theme/theme";
import { mixColors, themeMacroColor } from "@/theme/tokens";

const SIZE = 48;
const RADIUS = 21;
const STROKE = 4;
/** Quanto da cor do anel vai na trilha. */
const TRACK = 0.18;

/** Avatar do agente no cabeçalho, com o ponto que diz se ele está no ar; tocar mostra o que ele leva em conta. */
export function AgentAvatar({ isLive, status, onOpen }: { isLive: boolean; status: string; onOpen: () => void }) {
  const styles = useStyles();
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`O que o agente considera. ${status}`}
      {...webAttrs({ "aria-haspopup": "dialog" })}
      onPress={onOpen}
      style={({ pressed }) => [styles.avatar, pressed && styles.pressed]}
    >
      <Phosphor name="chatCircle" size={24} color={colors.text} />
      <View style={[styles.dot, !isLive && styles.dotOff]} />
    </Pressable>
  );
}

/** Ler as respostas em voz alta: nasce desligado e fica assim neste aparelho até a pessoa trocar. */
export function VoiceToggle({ isOn, onToggle }: { isOn: boolean; onToggle: () => void }) {
  const styles = useStyles();
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Ouvir as respostas"
      accessibilityState={{ selected: isOn }}
      {...webAttrs({ "aria-pressed": isOn })}
      onPress={onToggle}
      style={({ pressed }) => [styles.voice, isOn && styles.voiceOn, pressed && styles.pressed]}
    >
      <Phosphor name={isOn ? "speakerHigh" : "speakerSlash"} size={24} color={isOn ? colors.text : colors.muted} />
    </Pressable>
  );
}

/** Como o dia vai, em três anéis no cabeçalho; tocar diz o número. Passar da meta nunca muda a cor. */
export function DayRings({ rings, onRing }: { rings: readonly DayRing[]; onRing: (label: string) => void }) {
  const styles = useStyles();
  const { colors, scheme } = useTheme();
  return (
    <View role="group" accessibilityLabel="Seu dia" style={styles.rings}>
      {rings.map(({ metric, icon, percent, label }) => {
        const tone = toneOf(metric, colors, themeMacroColor(scheme).protein);
        return (
          <Pressable
            key={metric}
            accessibilityRole="button"
            accessibilityLabel={label}
            onPress={() => onRing(label)}
            style={({ pressed }) => [styles.ring, pressed && styles.pressed]}
          >
            <View pointerEvents="none" style={styles.ringArt}>
              <Svg width={SIZE} height={SIZE} viewBox={`0 0 ${SIZE} ${SIZE}`}>
                <Circle cx={SIZE / 2} cy={SIZE / 2} r={RADIUS} fill="none" stroke={mixColors(tone, colors.bg, TRACK)} strokeWidth={STROKE} />
                {percent !== null && percent > 0 && (
                  <Path d={circlePath(SIZE / 2, RADIUS)} fill="none" stroke={tone} strokeWidth={STROKE} strokeLinecap="round" strokeDasharray={arcDash(RADIUS, percent)} />
                )}
              </Svg>
            </View>
            <Phosphor name={icon} size={22} color={colors.text} />
          </Pressable>
        );
      })}
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  avatar: { width: SIZE, height: SIZE, borderRadius: SIZE / 2, alignItems: "center", justifyContent: "center", backgroundColor: colors.avatar },
  dot: {
    position: "absolute",
    right: -1,
    bottom: -1,
    width: 15,
    height: 15,
    borderRadius: 8,
    borderWidth: 2,
    borderColor: colors.bg,
    backgroundColor: colors.text,
  },
  dotOff: { backgroundColor: colors.inkOff },
  voice: { width: SIZE, height: SIZE, borderRadius: SIZE / 2, alignItems: "center", justifyContent: "center" },
  voiceOn: { backgroundColor: colors.wash },
  rings: { flexDirection: "row", gap: 10 },
  ring: { width: SIZE, height: SIZE, alignItems: "center", justifyContent: "center" },
  ringArt: { position: "absolute", top: 0, left: 0 },
  pressed: { transform: [{ scale: 0.95 }] },
}));
