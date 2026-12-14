import { Check, ChevronDown, Plus, type AppIcon } from "@/components/ui/icons";
import { useId, type Ref } from "react";
import { Pressable, View, useWindowDimensions } from "react-native";
import { spaceKey } from "@/components/refeicao/web-a11y";
import { AppText } from "@/components/ui";
import { EmojiArt } from "@/components/ui/emoji-art";
import { makeStyles, useThemeColors } from "@/theme/theme";
import { fontSize } from "@/theme/tokens";
import { useQuestionScale } from "./q-block";

// Até esta largura o web (.choice-grid) usa uma coluna só.
const NARROW_MAX_WIDTH = 480;

/** Coluna única em telas estreitas, como o .choice-grid do web. */
export function useIsNarrowGrid() {
  return useWindowDimensions().width <= NARROW_MAX_WIDTH;
}

/**
 * aria-pressed e aria-haspopup não estão nos tipos do React Native, mas o react-native-web os
 * repassa ao DOM (no aparelho são ignorados): o mesmo estado de alternância dos botões do web.
 */
export const webAria = (props: { "aria-pressed"?: boolean; "aria-haspopup"?: "dialog" }): object => props;

type Props = {
  /** Texto visível (o curto, quando houver). */
  text: string;
  /** Nome acessível quando difere do texto visível (começa por ele: rótulo no nome). */
  name?: string;
  hint?: string;
  /** Decorativo, antes do texto (comida, alergias e atividade física); fora do nome acessível. */
  emoji?: string;
  /** Ícone da opção (condições, excludentes); marcada, a pílula troca o ícone pelo ✓. */
  icon?: AppIcon;
  isOn: boolean;
  /** Excludentes lado a lado no topo: crescem e centralizam o texto. */
  isExclusive?: boolean;
  /** "Outros": sinal de mais no lugar da marca. */
  isOther?: boolean;
  /** Pílula compacta (listas sem descrição) em vez de cartão. */
  isPill?: boolean;
  /** Múltipla escolha: marca quadrada; escolha única: redonda. */
  isMulti?: boolean;
  isNarrow: boolean;
  /** radio: escolha única (cartões de enum); button: chips de uma ou mais opções. */
  role?: "button" | "radio";
  /** Etiqueta curta ao lado do texto (ex.: "Sugerido"); `spoken` completa o nome acessível. */
  tag?: { text: string; spoken: string };
  onPress: () => void;
  /** Permite levar o foco à pílula (ex.: primeira opção revelada por "Mostrar outras opções"). */
  ref?: Ref<View>;
};

/**
 * Escolha (.choice-chip) em dois formatos: linha com indicador à esquerda e dica opcional (listas com descrição) ou
 * pílula compacta de 44 px com ícone, que troca o ícone pelo ✓ quando escolhida. Escolhida, as duas ficam cheias, com
 * texto branco. Na página da anamnese (escala diferente de "base") as linhas são separadas só por um fio.
 */
export function ChoiceChip({
  text,
  name,
  hint,
  emoji,
  icon: Icon,
  isOn,
  isExclusive = false,
  isOther = false,
  isPill = false,
  isMulti = false,
  isNarrow,
  role = "button",
  tag,
  onPress,
  ref,
}: Props) {
  const styles = useStyles();
  const colors = useThemeColors();
  const isRadio = role === "radio";
  const isPage = useQuestionScale() !== "base";
  const showIcon = isPill && !!Icon && !isOn;
  // Pílula sem marca quando não escolhida (exceto "Outros", que mostra o sinal de mais).
  const showCheck = !showIcon && (!isPill || isOn || isOther);
  const textColor = isOn ? colors.white : colors.text;
  const label = name ?? text;
  // A dica também descreve a opção no export web (o accessibilityHint só existe no aparelho).
  const hintId = `choice-hint-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  return (
    <Pressable
      ref={ref}
      accessibilityRole={role}
      accessibilityLabel={tag ? `${label}, ${tag.spoken}` : label}
      accessibilityHint={hint}
      {...(hint ? { "aria-describedby": hintId } : null)}
      accessibilityState={isRadio ? { checked: isOn } : { selected: isOn }}
      aria-checked={isRadio ? isOn : undefined}
      {...(isRadio ? spaceKey(onPress) : webAria({ "aria-pressed": isOn }))}
      onPress={onPress}
      style={({ pressed }) => [
        isPill ? styles.pill : styles.chip,
        !isPill && isNarrow && styles.chipNarrow,
        !isPill && isPage && styles.chipPage,
        isOn && styles.on,
        isOn && !isPill && isPage && styles.chipPageOn,
        isExclusive && styles.exclusive,
        pressed && styles.pressed,
      ]}
    >
      {showIcon && Icon ? <Icon size={20} color={colors.text} /> : null}
      {showCheck ? (
        <View style={[styles.check, isPill && styles.checkPill, isOn && styles.checkOn, isMulti && !isOther && !isPill && styles.checkSquare]}>
          {isOther ? (
            <Plus size={isPill ? 16 : 12} color={isOn ? colors.plateInk : colors.muted} />
          ) : isOn ? (
            <Check size={12} color={colors.plateInk} strokeWidth={3} />
          ) : null}
        </View>
      ) : null}
      {emoji ? <EmojiArt emoji={emoji} size={22} /> : null}
      <View style={isPill ? styles.pillText : styles.text}>
        <AppText size={fontSize.md} lineHeight={20} color={textColor}>
          {text}
        </AppText>
        {tag ? (
          <View style={styles.tag}>
            <AppText size={fontSize.sm} color={isOn ? colors.white : colors.text}>
              {tag.text}
            </AppText>
          </View>
        ) : null}
        {hint ? (
          <AppText nativeID={hintId} size={fontSize.sm} color={isOn ? colors.onFillSoft : colors.muted} style={styles.hint}>
            {hint}
          </AppText>
        ) : null}
      </View>
    </Pressable>
  );
}

/** "Ver mais N": abre a folha com todas as opções e a busca. */
export function MorePill({ label, onPress }: { label: string; onPress: () => void }) {
  const styles = useStyles();
  const colors = useThemeColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      {...webAria({ "aria-haspopup": "dialog" })}
      onPress={onPress}
      style={({ pressed }) => [styles.pill, styles.more, pressed && styles.pressed]}
    >
      <AppText size={fontSize.md}>
        {label}
      </AppText>
      <ChevronDown size={18} color={colors.text} />
    </Pressable>
  );
}

/** Grade das escolhas (.choice-grid), compartilhada pelas listas de opções; as linhas da página ficam rentes. */
export function useChoiceGrid(isRows = false) {
  const styles = useGridStyles();
  return isRows ? styles.rows : styles.grid;
}

// Espelha .choice-grid / .choice-pill-row / .choice-chip / .choice-check de AnamneseInputs.css (≤ 800 px).
const useGridStyles = makeStyles(() => ({
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  rows: { flexDirection: "row", flexWrap: "wrap" },
}));

const useStyles = makeStyles((colors) => ({
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minWidth: "47%",
    flexGrow: 1,
    flexBasis: "47%",
    minHeight: 52,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 12,
    backgroundColor: colors.surface2,
  },
  chipNarrow: { minWidth: "100%", flexBasis: "100%", minHeight: 48 },
  // Página da anamnese: linhas rentes, separadas por um fio.
  chipPage: { minHeight: 58, borderRadius: 0, borderTopWidth: 1, borderTopColor: colors.borderSoft, backgroundColor: "transparent" },
  chipPageOn: { borderRadius: 14, borderTopColor: "transparent" },
  pill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    maxWidth: "100%",
    minHeight: 44,
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 12,
    backgroundColor: colors.surface2,
  },
  on: { backgroundColor: colors.fill },
  exclusive: { justifyContent: "center" },
  more: { paddingHorizontal: 8, backgroundColor: "transparent" },
  pressed: { transform: [{ scale: 0.98 }] },
  check: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: colors.inkOff,
    alignItems: "center",
    justifyContent: "center",
  },
  checkPill: { width: 18, height: 18, borderWidth: 0 },
  checkOn: { borderColor: colors.plate, backgroundColor: colors.plate },
  checkSquare: { borderRadius: 6 },
  text: { flex: 1, minWidth: 0 },
  pillText: { flexShrink: 1, minWidth: 0 },
  hint: { marginTop: 2 },
  // .choice-tag: "Sugerido" (sugestão, nunca marcação automática).
  tag: { alignSelf: "flex-start", marginTop: 4 },
}));
