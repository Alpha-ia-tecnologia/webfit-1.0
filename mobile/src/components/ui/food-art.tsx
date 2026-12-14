import { useId, useMemo } from "react";
import { View } from "react-native";
import { SvgXml } from "react-native-svg";
import { FOOD_DRAWINGS } from "@shared/design/food-drawings";
import type { FoodArt as FoodArtName } from "@shared/lib/food-art";
import { greyDrawing, scopeDrawing } from "@shared/lib/food-drawing";
import { makeStyles } from "@/theme/theme";

const ART_SIZE = 27;

/**
 * Um alimento desenhado (Noto), o FoodArt do web. Só enfeite: o nome está no texto ou no botão ao lado. `isIdle` é a
 * comida que ainda não veio, em cinza e apagada.
 */
export function FoodArt({ art, size = ART_SIZE, isIdle = false }: { art: FoodArtName; size?: number; isIdle?: boolean }) {
  const styles = useStyles();
  const scope = useId().replace(/\W/g, "");
  const xml = useMemo(() => {
    const drawing = FOOD_DRAWINGS[art];
    return scopeDrawing(isIdle ? greyDrawing(drawing) : drawing, scope);
  }, [art, isIdle, scope]);
  return (
    <View
      aria-hidden
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
      pointerEvents="none"
      testID={`food-${art}`}
      style={isIdle && styles.idle}
    >
      <SvgXml xml={xml} width={size} height={size} />
    </View>
  );
}

/** Os alimentos de uma refeição, lado a lado. */
export function FoodArtRow({ arts, size }: { arts: readonly FoodArtName[]; size?: number }) {
  const styles = useStyles();
  if (!arts.length) return null;
  return (
    <View style={styles.row}>
      {arts.map((art) => (
        <FoodArt key={art} art={art} size={size} />
      ))}
    </View>
  );
}

const useStyles = makeStyles(() => ({
  idle: { opacity: 0.36 },
  row: { flexDirection: "row", gap: 3 },
}));
