import { useState } from "react";
import { Pressable, View } from "react-native";
import Svg, { Circle } from "react-native-svg";
import { arcDash } from "@shared/lib/charts";
import { localDate } from "@shared/lib/domain";
import { anamneseCompletion } from "@shared/lib/profile-summary";
import { heroFacts } from "@shared/lib/space";
import { webAttrs } from "@/components/refeicao/web-a11y";
import { AppText, Sheet } from "@/components/ui";
import { Phosphor } from "@/components/ui/icons";
import { useApp } from "@/state/app-context";
import { makeStyles, useThemeColors } from "@/theme/theme";
import { fontSize } from "@/theme/tokens";
import { ProfileSectionList } from "./profile-hub";

const AVATAR = 64;
const RING = { size: 76, center: 38, radius: 36, stroke: 2.5 };
const HIDDEN = { "aria-hidden": true, importantForAccessibility: "no-hide-descendants", accessibilityElementsHidden: true } as const;
const initialOf = (name: string) => Array.from(name.trim())[0]?.toLocaleUpperCase("pt-BR") ?? "?";

/** Quem é a pessoa (PersonRow do web): o toque abre as respostas da anamnese. Enquanto falta responder, um anel mostra quanto já foi. */
export function PersonRow() {
  const styles = useStyles();
  const colors = useThemeColors();
  const { state } = useApp();
  const [isOpen, setOpen] = useState(false);
  const p = state.profile!;
  const today = localDate();
  const done = anamneseCompletion(p, today);
  return (
    <View style={styles.person} testID="person-row">
      <View style={styles.avatar} {...HIDDEN}>
        {!done.isComplete && (
          <Svg width={RING.size} height={RING.size} style={styles.ring}>
            <Circle cx={RING.center} cy={RING.center} r={RING.radius} fill="none" stroke={colors.tableLine} strokeWidth={RING.stroke} />
            <Circle
              cx={RING.center}
              cy={RING.center}
              r={RING.radius}
              fill="none"
              stroke={colors.text}
              strokeWidth={RING.stroke}
              strokeLinecap="round"
              strokeDasharray={arcDash(RING.radius, done.percent)}
              transform={`rotate(-90 ${RING.center} ${RING.center})`}
            />
          </Svg>
        )}
        <AppText size={fontSize["3xl"]} heading>
          {initialOf(p.name)}
        </AppText>
      </View>
      <View style={styles.text}>
        <AppText size={fontSize["3xl"]} heading numberOfLines={1} accessibilityRole="header">
          {p.name}
        </AppText>
        <AppText size={fontSize.md} color={colors.muted}>
          {heroFacts(p, today)}
        </AppText>
      </View>
      {/* O toque vale na linha inteira; o nome e a idade continuam lidos à parte. */}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={done.isComplete ? "Suas respostas" : `Suas respostas, ${done.percent}% da anamnese`}
        {...webAttrs({ "aria-haspopup": "dialog" })}
        onPress={() => setOpen(true)}
        style={({ pressed }) => [styles.open, pressed && styles.pressed]}
      >
        <Phosphor name="clipboardText" size={28} color={colors.text} />
      </Pressable>
      <Sheet visible={isOpen} title="Suas respostas" onClose={() => setOpen(false)}>
        <ProfileSectionList onLeave={() => setOpen(false)} />
      </Sheet>
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  person: { flexDirection: "row", alignItems: "center", gap: 18, paddingRight: 48 },
  avatar: {
    width: AVATAR,
    height: AVATAR,
    borderRadius: AVATAR / 2,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.avatar,
  },
  ring: { position: "absolute", top: (AVATAR - RING.size) / 2, left: (AVATAR - RING.size) / 2 },
  text: { flex: 1, minWidth: 0 },
  open: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0, alignItems: "flex-end", justifyContent: "center" },
  pressed: { opacity: 0.5 },
}));
