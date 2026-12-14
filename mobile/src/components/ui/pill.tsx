import type { AppIcon } from "@/components/ui/icons";
import type { ReactNode } from "react";
import { View, type StyleProp, type ViewStyle } from "react-native";
import { srOnly } from "@/components/refeicao/web-a11y";
import { makeStyles, useTheme, useThemeColors } from "@/theme/theme";
import { fontSize, themeDomainTone, themePillTones, type Domain, type DomainTones, type PillTone, type ThemeColors } from "@/theme/tokens";
import { EmojiArt } from "./emoji-art";
import { AppText } from "./text";

type PillProps = {
  label: string;
  tone?: PillTone;
  style?: StyleProp<ViewStyle>;
};

/** .prot-pill: etiqueta compacta de um registro. */
export function TagPill({ label, tone = "emerald", style }: PillProps) {
  const styles = useStyles();
  const t = themePillTones(useTheme().scheme)[tone];
  return (
    <View
      style={[styles.tag, { backgroundColor: t.bg }, style]}
    >
      <AppText size={fontSize["2xs"]} color={t.fg} numberOfLines={1}>
        {label}
      </AppText>
    </View>
  );
}

/** .count-pill: contador cinza ao lado de um título. */
export function CountPill({ count }: { count: number }) {
  const styles = useStyles();
  const colors = useThemeColors();
  return (
    <View style={styles.count}>
      <AppText size={fontSize["2xs"]} color={colors.muted}>
        {count}
      </AppText>
    </View>
  );
}

type TonePillProps = {
  /** Domínio da cor: neutral (padrão), food, water, warn (validade), danger (só vencido/erro), mind… */
  tone?: Domain;
  /**
   * soft e outline: fundo claro, sem contorno (o outline é sempre o neutro) · solid: preenchido, com texto claro (só
   * food e neutral; nos outros tons vira soft).
   */
  variant?: "soft" | "outline" | "solid";
  icon?: AppIcon;
  /** Emoji antes do texto (decorativo): sai o desenho dele. */
  emoji?: string;
  /** Texto só para leitores de tela, depois do visível (" que vence em 2 dias"). */
  srText?: string;
  /** sm 28 px (13 px) · md 34 px (14 px). */
  size?: "sm" | "md";
  testID?: string;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
};

type LegacyPillProps = { label: string; style?: StyleProp<ViewStyle> };

/**
 * Pílula de informação (Pill do web; não é botão): kcal/proteína das opções do agente, "O que considerei",
 * validade na despensa, selo da receita, estratégia do plano. `label` sozinho é a etiqueta simples.
 */
export function Pill(props: TonePillProps | LegacyPillProps) {
  if ("label" in props) return <LegacyPill {...props} />;
  return <TonePill {...props} />;
}

/** Texto (AA sobre o fundo) e fundo de cada tom, como o .pill-chip do web: só água, aviso e erro têm cor. */
function pillColors(tone: Domain, colors: ThemeColors, domain: DomainTones): { fg: string; bg: string } {
  if (tone === "danger") return { fg: colors.rose700, bg: domain.danger.bg };
  const hasColor = tone === "water" || tone === "attention" || tone === "warn";
  return { fg: colors.text, bg: hasColor ? domain[tone].bg : colors.surface2 };
}

function TonePill({ tone = "neutral", variant = "soft", icon: Icon, emoji, srText, size = "sm", testID, children, style }: TonePillProps) {
  const styles = useStyles();
  const { scheme, colors } = useTheme();
  const t = pillColors(variant === "outline" ? "neutral" : tone, colors, themeDomainTone(scheme));
  const solid = variant === "solid" && (tone === "food" || tone === "neutral");
  const bg = solid ? colors.fill : t.bg;
  const fg = solid ? colors.white : t.fg;
  const text = size === "md" ? fontSize.base : fontSize.sm;
  return (
    <View testID={testID} style={[styles.tone, size === "md" ? styles.toneMd : styles.toneSm, { backgroundColor: bg }, style]}>
      {emoji ? <EmojiArt emoji={emoji} size={size === "sm" ? 18 : 20} /> : null}
      {Icon ? <Icon size={size === "sm" ? 16 : 18} color={fg} /> : null}
      <AppText size={text} color={fg} numberOfLines={1} lineHeight={Math.round(text * 1.2)} style={styles.toneText}>
        {children}
      </AppText>
      {srText ? <AppText style={srOnly}>{` ${srText}`}</AppText> : null}
    </View>
  );
}

/** .pill: etiqueta simples. */
function LegacyPill({ label, style }: LegacyPillProps) {
  const styles = useStyles();
  return (
    <View style={[styles.pill, style]}>
      <AppText heading size={fontSize["2xs"]}>
        {label}
      </AppText>
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  tag: { alignSelf: "flex-start", paddingVertical: 2, paddingHorizontal: 8, borderRadius: 9 },
  count: { paddingVertical: 0, paddingHorizontal: 2 },
  tone: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    maxWidth: "100%",
    gap: 6,
    borderRadius: 9,
  },
  toneSm: { minHeight: 28, paddingHorizontal: 10 },
  toneMd: { minHeight: 34, paddingHorizontal: 12 },
  toneText: { flexShrink: 1, fontVariant: ["tabular-nums"] },
  pill: {
    alignSelf: "flex-start",
    paddingVertical: 5,
    paddingHorizontal: 11,
    borderRadius: 9,
    backgroundColor: colors.surface2,
  },
}));
