import { View } from "react-native";
import Svg, { Circle, G, Path, Rect } from "react-native-svg";
import { mesa } from "@shared/design/tokens";
import { makeStyles } from "@/theme/theme";
import { fontSize } from "@/theme/tokens";
import { AppText } from "@/components/ui/text";

/** Marca WebFit em SVG: três barras verdes inclinadas, duas azuis e o selo, nas cores do logo em qualquer tema. */
export function LogoMark({ size = 32 }: { size?: number }) {
  return (
    <Svg viewBox="0 0 118 100" width={size} height={Math.round(size * (100 / 118))} accessibilityElementsHidden>
      <G fill={mesa.logoGreen}>
        <Rect x={9} y={22} width={14} height={60} rx={7} transform="rotate(22 16 52)" />
        <Rect x={29} y={22} width={14} height={60} rx={7} transform="rotate(22 36 52)" />
        <Rect x={49} y={22} width={14} height={60} rx={7} transform="rotate(22 56 52)" />
      </G>
      <G fill={mesa.logoBlue} transform="skewX(-22)">
        <Rect x={88} y={14} width={32} height={12} rx={6} />
        <Rect x={88} y={33} width={32} height={12} rx={6} />
      </G>
      <G fill="none" stroke={mesa.logoGreen} strokeWidth={2.4} strokeLinecap="round">
        <Circle cx={86} cy={76} r={6.5} />
        <Path d="M88.6 73.9a3.1 3.1 0 1 0 0 4.2" strokeWidth={1.7} />
      </G>
    </Svg>
  );
}

/** Marca completa: o símbolo nas cores dele e "WebFit" na tinta do tema. */
export function Logo({ size = 36, wordmark = true, wordSize = fontSize["2xl"] }: { size?: number; wordmark?: boolean; wordSize?: number }) {
  const styles = useStyles();
  return (
    <View style={styles.brand} accessibilityRole="image" accessibilityLabel="WebFit">
      <LogoMark size={size} />
      {wordmark && (
        <AppText heading size={wordSize} style={styles.word}>
          WebFit
        </AppText>
      )}
    </View>
  );
}

const useStyles = makeStyles(() => ({
  brand: { flexDirection: "row", alignItems: "center", gap: 10 },
  word: { letterSpacing: -1 },
}));
