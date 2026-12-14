import type { AppIcon } from "@/components/ui/icons";
import type { Ref } from "react";
import {
  Pressable,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { makeStyles, useThemeColors } from "@/theme/theme";

/** Toque mínimo: 44 px em volta do desenho de 40 (ou 30, no pequeno), sem mudar o layout; os do cabeçalho já têm 44. */
const MIN_TOUCH = 44;
/** Traço dos ícones, como no web. */
export const TABLE_STROKE = 1.4;
const SIZE = { default: 40, small: 30, header: 44, headerRound: 44, ghost: 44, soft: 36 } as const;

type Props = {
  icon: AppIcon;
  accessibilityLabel: string;
  onPress?: () => void;
  /**
   * Todos são só o desenho em tinta, sem caixa. default = .icon-btn, small = .icon-btn-sm, header e headerRound = ações
   * do cabeçalho (ícone de 24); ghost = o ⋯ das linhas, com fundo claro quando aberto; soft = o ⋯ dos combinados.
   */
  variant?: "default" | "small" | "header" | "headerRound" | "ghost" | "soft";
  /** inverse = sobre um fundo escuro; primary = preenchido, com o ícone claro (.icon-btn.is-primary). */
  tone?: "default" | "danger" | "inverse" | "primary";
  active?: boolean;
  /** Estado de um painel ou menu controlado pelo botão (anunciado como expandido/recolhido). */
  expanded?: boolean;
  disabled?: boolean;
  /** Ponto de aviso (notificações não lidas): tomate, com aro da página. */
  badge?: boolean;
  iconSize?: number;
  style?: StyleProp<ViewStyle>;
  /** Permite devolver o foco do leitor de tela ao próprio botão (ex.: ao fechar um menu). */
  ref?: Ref<View>;
};

export function IconButton({
  icon: Icon,
  accessibilityLabel,
  onPress,
  variant = "default",
  tone = "default",
  active = false,
  expanded,
  disabled = false,
  badge = false,
  iconSize,
  style,
  ref,
}: Props) {
  const styles = useStyles();
  const colors = useThemeColors();
  const color =
    tone === "danger"
      ? colors.rose600
      : tone === "primary"
        ? colors.onAction
        : tone === "inverse"
          ? colors.white
          : variant === "small"
            ? colors.muted
            : colors.text;
  const isHeader = variant === "header" || variant === "headerRound";
  const size = iconSize ?? (variant === "small" ? 18 : isHeader ? 24 : 22);
  // O react-native-web ignora hitSlop no Pressable: a área de 44 px é real e transparente, e a margem
  // negativa devolve o espaço; o quadro visível (e o estilo do chamador) fica na View de dentro.
  const inset = (MIN_TOUCH - SIZE[variant]) / 2;
  return (
    <Pressable
      ref={ref}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled, selected: active, expanded }}
      aria-expanded={expanded}
      disabled={disabled}
      onPress={onPress}
      style={[styles.hit, { margin: -inset }]}
    >
      {({ pressed }) => (
        <View
          style={[
            styles.base,
            variant === "small" && styles.small,
            isHeader && styles.header,
            tone === "inverse" && styles.inverse,
            tone === "primary" && styles.primary,
            variant === "ghost" && styles.ghost,
            variant === "soft" && styles.soft,
            active && styles.active,
            pressed && !disabled && styles.pressed,
            disabled && styles.disabled,
            style,
          ]}
        >
          <Icon size={size} color={color} strokeWidth={TABLE_STROKE} />
          {badge && <View style={isHeader ? styles.headerBadge : styles.badge} />}
        </View>
      )}
    </Pressable>
  );
}

const useStyles = makeStyles((colors) => ({
  hit: { width: MIN_TOUCH, height: MIN_TOUCH, alignItems: "center", justifyContent: "center" },
  base: { width: SIZE.default, height: SIZE.default, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  small: { width: SIZE.small, height: SIZE.small },
  header: { width: SIZE.header, height: SIZE.header },
  ghost: { width: SIZE.ghost, height: SIZE.ghost },
  soft: { width: SIZE.soft, height: SIZE.soft },
  inverse: { backgroundColor: colors.onFillOverlayFaint },
  primary: { backgroundColor: colors.action },
  active: { backgroundColor: colors.surface2 },
  pressed: { transform: [{ scale: 0.9 }] },
  disabled: { opacity: 0.35 },
  badge: {
    position: "absolute",
    top: 8,
    right: 8,
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: colors.tomato,
    borderWidth: 2,
    borderColor: colors.surface,
  },
  /** Ponto do sino no cabeçalho (.notification-dot): 8 px, com aro da página. */
  headerBadge: {
    position: "absolute",
    top: 9,
    right: 10,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.tomato,
    boxShadow: `0px 0px 0px 2px ${colors.surface}`,
  },
}));
