import { useRef, type Ref } from "react";
import { Pressable, ScrollView, View } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";
import type { ThreadItem } from "@shared/lib/one-table";
import { webAttrs } from "@/components/refeicao/web-a11y";
import { FoodArt } from "@/components/ui/food-art";
import { Phosphor } from "@/components/ui/icons";
import { makeStyles, useThemeColors } from "@/theme/theme";

const DOT = 44;

/**
 * O fio do dia no alto da mesa (DayThread do web): um desenho por registro, o mais novo à direita. Tocar faz o balão
 * contar o que foi. `last` é o lugar onde o próximo registro pousa.
 */
export function DayThread({
  items,
  picked,
  last,
  onPick,
  onUndo,
}: {
  items: readonly ThreadItem[];
  picked: string | null;
  last: Ref<View>;
  onPick: (item: ThreadItem) => void;
  /** Tira o registro que acabou de pousar; some quando o prazo do aviso acaba. */
  onUndo?: () => void;
}) {
  const styles = useStyles();
  const colors = useThemeColors();
  const row = useRef<ScrollView>(null);
  if (!items.length) return null;
  return (
    <ScrollView
      ref={row}
      horizontal
      showsHorizontalScrollIndicator={false}
      role="group"
      accessibilityLabel="O que foi registrado hoje"
      onContentSizeChange={() => row.current?.scrollToEnd({ animated: false })}
      contentContainerStyle={styles.row}
      testID="day-thread"
    >
      {items.map((item, i) => {
        const isPicked = item.key === picked;
        return (
          <Pressable
            key={item.key}
            ref={i === items.length - 1 ? last : undefined}
            accessibilityRole="button"
            accessibilityLabel={item.text}
            accessibilityState={{ selected: isPicked }}
            {...webAttrs({ "aria-pressed": isPicked })}
            onPress={() => onPick(item)}
            style={[styles.dot, item.kind === "agua" && styles.water, isPicked && styles.picked]}
          >
            {item.art ? <FoodArt art={item.art} size={26} /> : <Phosphor name={item.kind === "agua" ? "drop" : "smiley"} size={22} color={colors.text} />}
          </Pressable>
        );
      })}
      {onUndo && (
        <Animated.View entering={FadeIn.duration(200)}>
          <Pressable accessibilityRole="button" accessibilityLabel="Desfazer" onPress={onUndo} testID="thread-undo" style={[styles.dot, styles.undo]}>
            <Phosphor name="arrowCounterClockwise" size={22} color={colors.white} />
          </Pressable>
        </Animated.View>
      )}
    </ScrollView>
  );
}

const useStyles = makeStyles((colors) => ({
  row: { gap: 6 },
  dot: {
    width: DOT,
    height: DOT,
    borderRadius: DOT / 2,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1.5,
    borderColor: colors.tableLine,
    backgroundColor: colors.bg,
  },
  water: { borderColor: colors.waterWash, backgroundColor: colors.waterWash },
  undo: { borderColor: colors.fill, backgroundColor: colors.fill },
  picked: { borderWidth: 2, borderColor: colors.text },
}));
