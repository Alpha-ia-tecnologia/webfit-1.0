import { Pressable, useWindowDimensions, View } from "react-native";
import Svg, { Circle, Path } from "react-native-svg";
import { arcDash } from "@shared/lib/charts";
import type { HomeTool, HomeToolKey } from "@shared/lib/home-tools";
import { webAttrs } from "@/components/refeicao/web-a11y";
import { AppText } from "@/components/ui";
import { Phosphor } from "@/components/ui/icons";
import { makeStyles, useThemeColors } from "@/theme/theme";
import { fontSize } from "@/theme/tokens";
import { circlePath } from "./ring-path";

const DISC = 48;
const CENTER = DISC / 2;
const RADIUS = 22;
const STROKE = 2;
const PAGE_PADDING = 16;
/** Largura mínima de um atalho: define quantos cabem por linha. */
const MIN_TOOL = 68;
/** Os que abrem outra tela em vez de uma folha. */
const IS_SCREEN: Partial<Record<HomeToolKey, true>> = { pantry: true, diet: true };

/**
 * Os atalhos do Hoje em ícones (HomeTools do web); o que pede um toque agora vem primeiro, com o círculo cheio.
 */
export function HomeTools({ tools, onOpen }: { tools: HomeTool[]; onOpen: (key: HomeToolKey) => void }) {
  const styles = useStyles();
  const colors = useThemeColors();
  const fits = Math.max(1, Math.floor((useWindowDimensions().width - PAGE_PADDING * 2) / MIN_TOOL));
  if (!tools.length) return null;
  const width = `${100 / Math.min(fits, tools.length)}%` as const;
  return (
    <View role="group" accessibilityLabel="Atalhos" testID="home-tools" style={styles.tools}>
      {tools.map(({ key, icon, label, spoken, ring, isNow }) => (
        <Pressable
          key={key}
          accessibilityRole="button"
          accessibilityLabel={spoken}
          {...webAttrs({ "aria-haspopup": IS_SCREEN[key] ? undefined : "dialog" })}
          onPress={() => onOpen(key)}
          testID={`tool-${key}`}
          style={({ pressed }) => [styles.tool, { width }, pressed && styles.pressed]}
        >
          <View collapsable={false} style={[styles.disc, isNow && styles.now]}>
            {ring !== null && !isNow && (
              <View pointerEvents="none" style={styles.ring}>
                <Svg width={DISC} height={DISC} viewBox={`0 0 ${DISC} ${DISC}`}>
                  <Circle cx={CENTER} cy={CENTER} r={RADIUS} fill="none" stroke={colors.tableLine} strokeWidth={STROKE} />
                  {ring > 0 && (
                    <Path
                      d={circlePath(CENTER, RADIUS)}
                      fill="none"
                      stroke={colors.text}
                      strokeWidth={STROKE}
                      strokeLinecap="round"
                      strokeDasharray={arcDash(RADIUS, ring)}
                    />
                  )}
                </Svg>
              </View>
            )}
            <Phosphor name={icon} size={28} color={isNow ? colors.onFillSoft : colors.text} />
          </View>
          <AppText size={fontSize.base} lineHeight={16.8} align="center" maxFontSizeMultiplier={1.3}>
            {label}
          </AppText>
        </Pressable>
      ))}
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  tools: { flexDirection: "row", flexWrap: "wrap", paddingTop: 12, borderTopWidth: 1, borderTopColor: colors.tableLine },
  tool: { minHeight: 76, alignItems: "center", gap: 4, paddingVertical: 4, borderRadius: 14 },
  pressed: { backgroundColor: colors.wash },
  disc: { width: DISC, height: DISC, borderRadius: DISC / 2, alignItems: "center", justifyContent: "center" },
  now: { backgroundColor: colors.fill },
  ring: { position: "absolute", top: 0, left: 0 },
}));
