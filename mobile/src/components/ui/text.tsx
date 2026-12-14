import { StyleSheet, Text, type TextProps, type TextStyle } from "react-native";
import { useTheme } from "@/theme/theme";
import { fontFamily, textSize } from "@/theme/tokens";

export type AppTextProps = TextProps & {
  /** Degrau de `fontSize`. */
  size?: number;
  /** O tamanho já é o final, medido pelo desenho em volta (números do prato), sem trocar de degrau. */
  isExact?: boolean;
  /** Título: linha mais justa que a do texto corrido. A letra é a mesma, sem negrito. */
  heading?: boolean;
  /** Padrão: o texto do tema. */
  color?: string;
  align?: TextStyle["textAlign"];
  /** Altura da linha para o `size` pedido; cresce junto com a letra. */
  lineHeight?: number;
  /** Palavra que é um botão ou leva a outro lugar ("Adicionar", "Diário"). */
  underline?: boolean;
};

/** Teto da fonte ampliada pelo sistema: números grandes (≥ 28 px) até 1,3×, títulos (≥ 20 px) até 1,5×, texto corrido até 1,8×. */
function fontScaleCap(size: number): number {
  if (size >= 28) return 1.3;
  if (size >= 20) return 1.5;
  return 1.8;
}

const HEADING_TRACKING = -0.01;

/** Os algarismos de origem da Alegreya sobem e descem na linha: pede os alinhados, também com largura fixa. */
const LINING: TextStyle["fontVariant"] = ["lining-nums"];
const LINING_TABULAR: TextStyle["fontVariant"] = ["lining-nums", "tabular-nums"];

/** Todo texto do app passa por aqui: fonte, tamanho e cor dos tokens. */
export function AppText({
  size = 14,
  isExact = false,
  heading = false,
  color,
  align,
  lineHeight,
  underline = false,
  style,
  maxFontSizeMultiplier,
  children,
  ...rest
}: AppTextProps) {
  const { scheme, colors } = useTheme();
  const px = isExact ? size : textSize(size, scheme);
  const line = lineHeight ?? size * (heading ? 1.3 : 1.5);
  const isTabular = !!StyleSheet.flatten(style)?.fontVariant?.includes("tabular-nums");
  return (
    <Text
      {...rest}
      maxFontSizeMultiplier={maxFontSizeMultiplier ?? fontScaleCap(px)}
      style={[
        {
          fontFamily: fontFamily(),
          fontSize: px,
          color: color ?? colors.text,
          textAlign: align,
          lineHeight: Math.round((line * px) / size),
          letterSpacing: heading ? HEADING_TRACKING * px : 0,
          textDecorationLine: underline ? "underline" : "none",
        },
        style,
        { fontVariant: isTabular ? LINING_TABULAR : LINING },
      ]}
    >
      {children}
    </Text>
  );
}
