import { Check } from "@/components/ui/icons";
import type { ReactNode } from "react";
import { Pressable, View } from "react-native";
import { spaceKey, webAttrs } from "@/components/refeicao/web-a11y";
import { makeStyles, useThemeColors } from "@/theme/theme";
import { fontSize } from "@/theme/tokens";
import { AppText } from "./text";

type Props<T extends string> = {
  /** name do grupo (no web, o input[name]); aqui vira o id "{name}-{value}". O grupo é um View com accessibilityRole="radiogroup". */
  name: string;
  value: T;
  checked: boolean;
  onChange: (value: T) => void;
  title: ReactNode;
  subtitle?: ReactNode;
  /** Bloco à esquerda (row) ou em cima (tile): emoji, ícone. */
  media?: ReactNode;
  /** Pílulas ou dica abaixo do texto. */
  footer?: ReactNode;
  /** radio: bolinha vazia/cheia · check: círculo com ✓ quando marcado. */
  indicator?: "radio" | "check";
  /** row: cartão largo (opções de refeição) · tile: bloco grande lado a lado (Sim/Não). */
  layout?: "row" | "tile";
  /** Nome acessível quando o título é um nó (padrão: o título em texto). */
  accessibilityLabel?: string;
  isInvalid?: boolean;
  disabled?: boolean;
  testID?: string;
};

const MARK = 22;

/**
 * Cartão selecionável (RadioCard do web): marcado = fundo cheio com texto branco.
 * Para o leitor de tela é um rádio com o estado marcado (no export web, aria-checked).
 */
export function RadioCard<T extends string>({
  name,
  value,
  checked,
  onChange,
  title,
  subtitle,
  media,
  footer,
  indicator = "check",
  layout = "row",
  accessibilityLabel,
  isInvalid = false,
  disabled = false,
  testID,
}: Props<T>) {
  const styles = useStyles();
  const colors = useThemeColors();
  const isTile = layout === "tile";
  const mark = (
    <View
      style={[
        styles.mark,
        isTile && styles.markTile,
        checked && (indicator === "check" ? styles.checkOn : styles.radioOn),
      ]}
    >
      {checked && indicator === "check" ? <Check size={14} strokeWidth={2} color={colors.plateInk} /> : null}
      {checked && indicator === "radio" ? <View style={styles.radioDot} /> : null}
    </View>
  );
  const titleNode =
    typeof title === "string" ? (
      <AppText size={isTile ? fontSize["2xl"] : fontSize.lg} lineHeight={isTile ? 30 : 22} color={checked ? colors.white : undefined}>
        {title}
      </AppText>
    ) : (
      title
    );
  const subtitleNode =
    typeof subtitle === "string" ? (
      <AppText size={fontSize.base} color={checked ? colors.onFillSoft : colors.muted} numberOfLines={1}>
        {subtitle}
      </AppText>
    ) : (
      subtitle
    );
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityLabel={accessibilityLabel ?? (typeof title === "string" ? title : undefined)}
      accessibilityState={{ checked, disabled }}
      {...webAttrs({ "aria-checked": checked, "aria-invalid": isInvalid || undefined })}
      nativeID={`${name}-${value}`}
      disabled={disabled}
      {...(disabled ? {} : spaceKey(() => onChange(value)))}
      onPress={() => onChange(value)}
      testID={testID}
      style={({ pressed }) => [
        styles.card,
        isTile ? styles.tile : styles.row,
        checked && styles.cardOn,
        isInvalid && !checked && styles.cardInvalid,
        disabled && styles.disabled,
        pressed && !disabled && styles.pressed,
      ]}
    >
      {media ? <View style={styles.media}>{media}</View> : null}
      <View style={[styles.body, isTile && styles.bodyTile]}>
        {titleNode}
        {subtitle ? subtitleNode : null}
        {footer ? <View style={styles.footer}>{footer}</View> : null}
      </View>
      {mark}
    </Pressable>
  );
}

const useStyles = makeStyles((colors) => ({
  card: { minHeight: 44, borderRadius: 16, backgroundColor: colors.surface2 },
  row: { flexDirection: "row", alignItems: "center", gap: 12, padding: 14 },
  /** Bloco grande lado a lado (Sim/Não da caneta): mídia no topo, indicador no canto. */
  tile: { flex: 1, minWidth: 0, minHeight: 118, alignItems: "flex-start", gap: 12, padding: 16 },
  cardInvalid: { borderColor: colors.errorText, borderWidth: 1.5 },
  disabled: { opacity: 0.55 },
  pressed: { transform: [{ scale: 0.99 }] },

  media: { flexShrink: 0 },
  body: { flex: 1, minWidth: 0, gap: 4 },
  /** No bloco, o indicador fica no canto de cima (sobre a mídia); o texto usa a largura toda. */
  bodyTile: { flex: 0, alignSelf: "stretch" },
  footer: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 4 },
  mark: {
    width: MARK,
    height: MARK,
    borderRadius: MARK / 2,
    borderWidth: 1.5,
    borderColor: colors.inkOff,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  markTile: { position: "absolute", top: 12, right: 12 },
  checkOn: { backgroundColor: colors.plate, borderColor: colors.plate },
  radioOn: { borderColor: colors.white },
  radioDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.white },
  cardOn: { backgroundColor: colors.fill },
}));
