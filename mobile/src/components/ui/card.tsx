import { createContext, useContext, type ReactNode } from "react";
import { View, type LayoutChangeEvent, type StyleProp, type ViewStyle } from "react-native";
import { makeStyles } from "@/theme/theme";

type Props = {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
  testID?: string;
  /** Posição do cartão na tela (ex.: rolar até ele num atalho). */
  onLayout?: (event: LayoutChangeEvent) => void;
};

const FlatContext = createContext(false);

/**
 * Cartões dentro de uma folha (o `.evol-sheet .card` do web): o cartão de sempre (bem-estar, medicação,
 * medidas) sem a linha de cima nem recuo, porque a folha já é a superfície.
 */
export function FlatCards({ children }: { children: ReactNode }) {
  return <FlatContext.Provider value>{children}</FlatContext.Provider>;
}

/** O cartão está dentro de uma folha, que já tem o título dele. */
export const useIsFlatCard = () => useContext(FlatContext);

/** Bloco de uma tela (.card): uma linha em cima, sem caixa nem sombra. */
export function Card({ children, style, accessibilityLabel, testID, onLayout }: Props) {
  const styles = useStyles();
  const isFlat = useContext(FlatContext);
  return (
    <View style={[styles.card, style, isFlat && styles.flat]} accessibilityLabel={accessibilityLabel} testID={testID} onLayout={onLayout}>
      {children}
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  card: {
    paddingVertical: 16,
    gap: 12,
    borderTopWidth: 1,
    borderTopColor: colors.tableLine,
  },
  flat: { borderTopWidth: 0, paddingVertical: 0 },
}));
