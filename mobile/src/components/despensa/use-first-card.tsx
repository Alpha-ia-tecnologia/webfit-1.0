import { ChefHat } from "@/components/ui/icons";
import type { Ref } from "react";
import { Pressable, useWindowDimensions, View, type LayoutChangeEvent } from "react-native";
import { compactExpiry, pantryEmoji } from "@shared/lib/pantry-view";
import { USE_FIRST_COPY, USE_FIRST_REMINDER, type UseFirstChip, type UseFirstModel } from "@shared/lib/use-first";
import { srOnly, webAttrs } from "@/components/refeicao/web-a11y";
import { AppText } from "@/components/ui";
import { EmojiArt } from "@/components/ui/emoji-art";
import { makeStyles, useThemeColors } from "@/theme/theme";
import { fontSize } from "@/theme/tokens";

const HIDDEN = {
  "aria-hidden": true,
  accessibilityElementsHidden: true,
  importantForAccessibility: "no-hide-descendants",
} as const;
/** Abaixo desta largura (o @media 359px do web) o botão desce para baixo do título. */
const NARROW_BELOW_WIDTH = 360;

/** Uma linha do que vence: o desenho, o nome e "2 dias" à direita; o leitor de tela ouve a frase completa. */
function UseFirstLine({ chip, today }: { chip: UseFirstChip; today: string }) {
  const styles = useStyles();
  return (
    <View role="listitem" testID="use-first-chip" style={styles.row}>
      <View style={styles.rowGlyph} {...HIDDEN}>
        <EmojiArt emoji={pantryEmoji(chip.name)} size={30} />
      </View>
      <AppText size={fontSize.lg} numberOfLines={1} style={styles.lineName} {...HIDDEN}>
        {chip.name}
      </AppText>
      <View style={styles.when} {...HIDDEN}>
        <AppText size={fontSize.base} numberOfLines={1} style={styles.tabular}>
          {compactExpiry(chip.expiresOn, today)}
        </AppText>
      </View>
      <AppText style={srOnly}>{chip.aria}</AppText>
    </View>
  );
}

type CardProps = {
  model: UseFirstModel;
  today: string;
  /** Título que recebe o foco quando o Hoje abre a Despensa aqui ("Receitas com eles"). */
  headingRef?: Ref<View>;
  /** Posição do cartão na rolagem da tela (o aparelho rola até ele no "Receitas com eles"). */
  onLayout?: (event: LayoutChangeEvent) => void;
  canCreate: boolean;
  /** Por que não dá para criar receitas agora (sem dieta, revisão aberta…); vazio = pode. Vai como descrição do botão. */
  reason: string;
  onCreate: () => void;
};

/**
 * "Use primeiro" no topo da Despensa (AGENTE-13): o título com "Receitas com eles" e uma linha por alimento que
 * vence nos próximos 3 dias, pela validade que a pessoa informou. Tom de "confira antes de usar", nunca
 * alarme nem vermelho. A frase e "A validade é a que você informou." ficam para o leitor de tela.
 */
export function UseFirstCard({ model, today, headingRef, onLayout, canCreate, reason, onCreate }: CardProps) {
  const styles = useStyles();
  const colors = useThemeColors();
  const { width } = useWindowDimensions();
  const isNarrow = width < NARROW_BELOW_WIDTH;
  const isDisabled = !canCreate || !!reason;
  return (
    <View testID="use-first-card" onLayout={onLayout} style={styles.hero}>
      <View style={[styles.heroHead, isNarrow && styles.heroHeadNarrow]}>
        <View style={styles.heroTitle}>
          <View ref={headingRef} collapsable={false} accessible role="heading" {...webAttrs({ tabIndex: -1 })} style={styles.headingBox}>
            <AppText heading size={fontSize["2xl"]}>
              {USE_FIRST_REMINDER.title}
            </AppText>
          </View>
          <AppText size={fontSize.md} color={colors.muted}>
            {USE_FIRST_COPY.window}
          </AppText>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={USE_FIRST_COPY.create}
          accessibilityHint={isDisabled && reason ? reason : undefined}
          accessibilityState={{ disabled: isDisabled }}
          disabled={isDisabled}
          onPress={onCreate}
          style={({ pressed }) => [styles.go, pressed && styles.pressed, isDisabled && styles.disabled]}
        >
          <ChefHat size={18} color={colors.white} />
          <AppText heading size={fontSize.md} color={colors.white} numberOfLines={1}>
            {USE_FIRST_COPY.recipes}
          </AppText>
        </Pressable>
      </View>
      <View role="list" aria-label={USE_FIRST_COPY.listLabel}>
        {model.chips.map((chip) => (
          <UseFirstLine key={chip.id} chip={chip} today={today} />
        ))}
        {model.more > 0 ? (
          <View role="listitem" testID="use-first-more" style={styles.row}>
            <AppText heading size={fontSize.md} color={colors.muted} aria-hidden>
              {USE_FIRST_COPY.more(model.more)}
            </AppText>
            <AppText style={srOnly}>{USE_FIRST_COPY.moreLabel(model.more)}</AppText>
          </View>
        ) : null}
      </View>
      <AppText style={srOnly}>{`${model.lead} ${USE_FIRST_COPY.note}`}</AppText>
      {isDisabled && reason ? <AppText style={srOnly}>{reason}</AppText> : null}
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  hero: { gap: 8, paddingTop: 4, paddingBottom: 8 },
  heroHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 },
  heroHeadNarrow: { flexDirection: "column", alignItems: "stretch" },
  heroTitle: { flexShrink: 1, minWidth: 0, gap: 2 },
  headingBox: { alignSelf: "flex-start" },
  go: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
    gap: 6,
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: 12,
    backgroundColor: colors.fill,
  },
  pressed: { transform: [{ scale: 0.97 }] },
  disabled: { opacity: 0.5 },
  row: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 52, paddingVertical: 4 },
  rowGlyph: { width: 34, alignItems: "center" },
  when: { minHeight: 26, justifyContent: "center", paddingHorizontal: 9, borderRadius: 8, backgroundColor: colors.sunWash },
  tabular: { fontVariant: ["tabular-nums"] },
  lineItem: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 40 },
  lineName: { flex: 1, minWidth: 0 },
}));
