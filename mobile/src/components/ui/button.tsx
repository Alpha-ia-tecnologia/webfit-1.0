import type { AppIcon } from "@/components/ui/icons";
import {
  Pressable,
  StyleSheet,
  View,
  type PressableProps,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { webAttrs } from "@/components/refeicao/web-a11y";
import { makeStyles, useThemeColors } from "@/theme/theme";
import { fontSize, radius } from "@/theme/tokens";
import { TABLE_STROKE } from "./icon-button";
import { AppText } from "./text";

export type ButtonVariant = "primary" | "secondary" | "danger" | "text" | "link";

type Props = {
  label: string;
  onPress?: () => void;
  variant?: ButtonVariant;
  size?: "md" | "sm" | "lg";
  icon?: AppIcon;
  iconRight?: AppIcon;
  /** Texto e link vermelhos para ações destrutivas (.text-btn.danger). */
  tone?: "default" | "danger";
  disabled?: boolean;
  /**
   * Ação em andamento (ex.: "Salvando…"): ignora toques e é anunciado como ocupado e
   * indisponível, mas continua focável, para o foco não se perder enquanto grava.
   */
  busy?: boolean;
  /** Estado de um painel controlado pelo botão (anunciado como expandido/recolhido). */
  expanded?: boolean;
  /** id (nativeID) do painel que o botão abre e fecha: aria-controls no export web. */
  controls?: string;
  /** O toque abre uma folha: aria-haspopup="dialog" no export web (o aparelho ignora). */
  hasPopup?: "dialog";
  /** Ocupa toda a largura disponível. */
  wide?: boolean;
  /** Área de toque extra só no aparelho (o react-native-web ignora hitSlop no Pressable). */
  hitSlop?: PressableProps["hitSlop"];
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
  testID?: string;
  labelSize?: number;
};

/** Altura mínima de toque (pt) e altura visual de cada formato sem minHeight. */
const MIN_TOUCH = 44;
const VISUAL_HEIGHT = { text: 32, link: 30, sm: 34, md: 41, lg: 52 };
/** Borda transparente do botão: a camada do desenho a cobre (o absoluto começa dentro da borda). */
const BORDER = 1;
/** Botão cheio (.btn de mesa.css): alto e de canto menos redondo que uma pílula. */
const TALL_HEIGHT = 50;
const CORNER = 14;

/**
 * Faixa transparente acima e abaixo do desenho para o toque chegar a 44 px. O react-native-web ignora
 * hitSlop no Pressable: a área é real (altura mínima) e a margem negativa devolve o espaço, sem mudar
 * o layout. Estilos do chamador que mudam a altura por padding ou height ficam como estão.
 */
function touchPad(size: "md" | "sm" | "lg", variant: ButtonVariant, custom: ViewStyle, isTall: boolean): number {
  if (isTall) return 0;
  if (
    custom.height !== undefined ||
    custom.padding !== undefined ||
    custom.paddingVertical !== undefined ||
    custom.paddingTop !== undefined ||
    custom.paddingBottom !== undefined
  )
    return 0;
  // O link usa a fonte de título (linha menor): 30pt de altura, não 32.
  const base =
    size === "lg"
      ? VISUAL_HEIGHT.lg
      : variant === "text" || variant === "link"
        ? VISUAL_HEIGHT[variant]
        : VISUAL_HEIGHT[size];
  const height = Math.max(base, typeof custom.minHeight === "number" ? custom.minHeight : 0);
  return Math.max(0, MIN_TOUCH - height) / 2;
}

/** Margem vertical do chamador (topo e base) para somar à margem negativa da faixa de toque. */
function marginOf(custom: ViewStyle, side: "marginTop" | "marginBottom"): number {
  const value = custom[side] ?? custom.marginVertical ?? custom.margin ?? 0;
  return typeof value === "number" ? value : 0;
}

/**
 * Botões .btn, .btn-secondary, .btn-danger, .text-btn e .link-btn: o principal é de cor cheia, o secundário tem o fundo
 * claro dos painéis e nenhum tem contorno nem sombra.
 */
export function Button({
  label,
  onPress,
  variant = "primary",
  size = "md",
  icon: Icon,
  iconRight: IconRight,
  tone = "default",
  disabled = false,
  busy = false,
  expanded,
  controls,
  hasPopup,
  wide = false,
  hitSlop,
  style,
  accessibilityLabel,
  testID,
  labelSize,
}: Props) {
  const styles = useStyles();
  const colors = useThemeColors();
  // Ocupado bloqueia o toque como o desativado, mas mantém o botão na ordem de foco
  // (no export web, desativado sai do Tab e o foco se perde no meio da gravação).
  const isInactive = disabled || busy;
  const isBusyOnly = busy && !disabled;
  const isFilled = variant === "primary" || variant === "danger";
  const isPlain = variant === "text" || variant === "link";
  const foreground = isFilled
    ? variant === "primary"
      ? colors.onAction
      : colors.white
    : variant === "secondary"
      ? colors.text
      : tone === "danger"
        ? colors.errorText
        : colors.text;
  const iconSize = size === "sm" || isPlain ? 18 : 20;
  const custom = StyleSheet.flatten(style) ?? {};
  const corner =
    typeof custom.borderRadius === "number" ? custom.borderRadius : size === "sm" ? radius.sm : CORNER;
  const isTall = !isPlain && size !== "sm";
  const pad = touchPad(size, variant, custom, isTall);
  const touch = pad
    ? {
        minHeight: MIN_TOUCH,
        marginTop: marginOf(custom, "marginTop") - pad,
        marginBottom: marginOf(custom, "marginBottom") - pad,
      }
    : null;
  // Fundo, borda e sombra ficam numa camada recuada pela faixa de toque: o desenho não cresce.
  const surface = !isPlain && (
    <View
      pointerEvents="none"
      style={[
        styles.surface,
        { top: pad - BORDER, bottom: pad - BORDER, borderRadius: corner },
        variant === "secondary" && styles.secondary,
        variant === "primary" && styles.primary,
        variant === "danger" && styles.danger,
      ]}
    />
  );
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: isInactive, busy, expanded }}
      aria-expanded={expanded}
      aria-busy={busy || undefined}
      {...webAttrs({ "aria-controls": controls, "aria-haspopup": hasPopup })}
      disabled={isInactive}
      tabIndex={isBusyOnly ? 0 : undefined}
      onPress={onPress}
      hitSlop={hitSlop}
      testID={testID}
      style={({ pressed }) => [
        styles.base,
        { borderRadius: corner },
        size === "sm" && styles.small,
        size === "lg" && styles.large,
        isTall && styles.tall,
        isPlain && styles.plain,
        wide && styles.wide,
        pressed && !isInactive && styles.pressed,
        disabled && styles.disabled,
        isBusyOnly && styles.busy,
        style,
        touch,
      ]}
    >
      {surface}
      {/* No export web, um <svg> solto ficaria sob a camada absoluta do fundo; a View o mantém por cima. */}
      {Icon && (
        <View>
          <Icon size={iconSize} color={foreground} strokeWidth={TABLE_STROKE} />
        </View>
      )}
      <AppText
        size={labelSize ?? (isTall ? fontSize.lg : fontSize.md)}
        color={foreground}
        align="center"
      >
        {label}
      </AppText>
      {IconRight && (
        <View>
          <IconRight size={iconSize - 2} color={foreground} strokeWidth={TABLE_STROKE} />
        </View>
      )}
    </Pressable>
  );
}

const useStyles = makeStyles((colors) => ({
  base: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    alignSelf: "flex-start",
    gap: 8,
    paddingVertical: 11,
    paddingHorizontal: 18,
    borderWidth: BORDER,
    borderColor: "transparent",
  },
  small: { paddingVertical: 8, paddingHorizontal: 12, gap: 6 },
  large: { minHeight: 52, paddingVertical: 14, paddingHorizontal: 24 },
  surface: { position: "absolute", left: -BORDER, right: -BORDER, borderWidth: BORDER, borderColor: "transparent" },
  secondary: { backgroundColor: colors.surface2 },
  primary: { backgroundColor: colors.action },
  danger: { backgroundColor: colors.rose700 },
  tall: { minHeight: TALL_HEIGHT, paddingVertical: 10 },
  plain: { paddingVertical: 6, paddingHorizontal: 0, gap: 5 },
  wide: { alignSelf: "stretch" },
  pressed: { transform: [{ scale: 0.97 }] },
  disabled: { opacity: 0.45 },
  /** [aria-disabled] da tela de refeição no web: esmaecido, mas ainda legível. */
  busy: { opacity: 0.6 },
}));
