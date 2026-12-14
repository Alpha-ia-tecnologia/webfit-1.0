import type { AppIcon } from "@/components/ui/icons";
import { useEffect, useRef, useState } from "react";
import {
  Pressable,
  useWindowDimensions,
  View,
  type LayoutChangeEvent,
} from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { makeStyles, useThemeColors } from "@/theme/theme";
import { fontSize, radius } from "@/theme/tokens";
import { AppText } from "./text";

export type Segment<T extends string> = {
  value: T;
  /** Rótulo curto visível; o nome acessível completo vai em accessibilityLabel e deve contê-lo. */
  label: string;
  accessibilityLabel?: string;
  icon?: AppIcon;
};

type Props<T extends string> = {
  /** Nome do grupo para o leitor de tela (ex.: "Seções do Meu espaço"). */
  label: string;
  segments: readonly Segment<T>[];
  value: T;
  onChange: (value: T) => void;
  /**
   * md = abas de uma tela (42 px); sm = seletor compacto de 36 px, com toque real de 44 px; xs = na linha de um título
   * (1M · 3M · 6M · Tudo do Peso, conceito 09): segmentos de 26 px e 40 de largura, texto de 12, toque de 44.
   */
  size?: "md" | "sm" | "xs";
  /** Mostra os ícones em qualquer largura (Saúde · Exames · Ajustes do Meu espaço); sem isso, só acima de 420 pt. */
  showIcons?: boolean;
  /** Só no xs: largura de cada segmento (padrão 40, o 1M · 3M · 6M · Tudo; "Frente | Costas" da Seringa usa 56). */
  segmentWidth?: number;
  /** Abas de uma tela (Saúde · Exames · Ajustes): linha inteira com um traço embaixo da aberta, em vez do fundo. */
  isTabs?: boolean;
};

/** Altura visível de cada segmento; o toque do sm vai a 44 px com margem negativa (o web usa ::after). */
const SEGMENT_HEIGHT = { md: 42, sm: 30, xs: 26 } as const;
/** Largura de cada segmento no xs (o controle fica na largura do conteúdo, não da linha). */
const XS_SEGMENT_WIDTH = 40;
const MIN_TOUCH = 44;
const SLIDE_MS = 300;
/** Mesma curva do web (--wf-ease). */
const EASE = Easing.bezier(0.16, 1, 0.3, 1);
/** Como no web, os ícones só aparecem acima de 420 pt de largura. */
const ICONS_ABOVE = 420;

/** Escolha lado a lado (.segmented): o fundo claro desliza até a escolhida, sem trilho; sem animação com movimento reduzido. */
export function SegmentedControl<T extends string>({
  label,
  segments,
  value,
  onChange,
  size = "md",
  showIcons = false,
  segmentWidth: tinyWidth = XS_SEGMENT_WIDTH,
  isTabs = false,
}: Props<T>) {
  const styles = useStyles();
  const colors = useThemeColors();
  const { width: screenWidth } = useWindowDimensions();
  const isReduced = useReducedMotion();
  const [trackWidth, setTrackWidth] = useState(0);
  const offset = useSharedValue(0);
  const isPlaced = useRef(false);
  const index = Math.max(
    0,
    segments.findIndex((segment) => segment.value === value),
  );
  const segmentWidth =
    trackWidth > 0
      ? trackWidth / segments.length
      : 0;
  useEffect(() => {
    if (segmentWidth <= 0) return;
    const target = index * segmentWidth;
    // A primeira posição (ex.: aberta direto em "Dados") não desliza a partir da primeira aba.
    offset.value =
      isReduced || !isPlaced.current
        ? target
        : withTiming(target, { duration: SLIDE_MS, easing: EASE });
    isPlaced.current = true;
  }, [index, segmentWidth, isReduced, offset]);
  const indicatorStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: offset.value }],
  }));
  const hasIcons = showIcons || screenWidth > ICONS_ABOVE;
  const isSmall = size === "sm";
  const isTiny = size === "xs";
  const touchInset = size === "md" ? 0 : (MIN_TOUCH - SEGMENT_HEIGHT[size]) / 2;
  return (
    <View
      accessibilityRole="tablist"
      accessibilityLabel={label}
      onLayout={(event: LayoutChangeEvent) =>
        setTrackWidth(event.nativeEvent.layout.width)
      }
      style={[styles.track, isTiny && styles.trackTiny, isTabs && styles.trackTabs]}
    >
      {segmentWidth > 0 && (
        <Animated.View
          pointerEvents="none"
          style={[styles.indicator, isTiny && styles.indicatorTiny, isTabs && styles.indicatorTabs, { width: segmentWidth }, indicatorStyle]}
        />
      )}
      {segments.map(
        ({ value: key, label: text, accessibilityLabel, icon: Icon }) => {
          const isActive = key === value;
          return (
            <Pressable
              key={key}
              accessibilityRole="tab"
              accessibilityLabel={accessibilityLabel ?? text}
              accessibilityState={{ selected: isActive }}
              aria-selected={isActive}
              onPress={() => onChange(key)}
              style={({ pressed }) => [
                styles.segment,
                isTabs && styles.segmentTabs,
                isSmall && { minHeight: MIN_TOUCH, marginVertical: -touchInset, paddingVertical: 0, paddingHorizontal: 10 },
                // flex: 0 vira "0 1 0%" no export web (largura zero): base automática com a largura fixa.
                isTiny && { flexGrow: 0, flexShrink: 0, flexBasis: "auto", width: tinyWidth, minHeight: MIN_TOUCH, marginVertical: -touchInset, paddingVertical: 0, paddingHorizontal: 0 },
                pressed && !isActive && styles.pressed,
              ]}
            >
              {Icon && hasIcons ? (
                <Icon
                  size={16}
                  color={isActive ? colors.text : colors.muted}
                />
              ) : null}
              <AppText
                size={isTiny ? fontSize.sm : isTabs ? fontSize.md : fontSize.base}
                color={isActive ? colors.text : colors.muted}
                numberOfLines={1}
              >
                {text}
              </AppText>
            </Pressable>
          );
        },
      )}
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  track: { flexDirection: "row", borderRadius: 12 },
  indicator: { position: "absolute", top: 0, bottom: 0, left: 0, borderRadius: 10, backgroundColor: colors.surface2 },

  /** Na linha de um título: na largura do conteúdo (4 × 40 + respiro), 32 px de altura. */
  trackTiny: { alignSelf: "flex-start", borderRadius: 10 },
  indicatorTiny: { borderRadius: 9 },
  trackTabs: { borderRadius: 0, borderBottomWidth: 1, borderBottomColor: colors.borderSoft },
  indicatorTabs: { top: "auto", bottom: -1, height: 2, borderRadius: 1, backgroundColor: colors.text },
  segmentTabs: { minHeight: 50, borderRadius: 0 },
  segment: {
    flex: 1,
    minWidth: 0,
    minHeight: SEGMENT_HEIGHT.md,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 8,
    paddingHorizontal: 6,
    borderRadius: radius.sm,
  },
  pressed: { opacity: 0.7 },
}));
