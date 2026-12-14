import { View } from "react-native";
import { makeStyles } from "@/theme/theme";

/** Risca do pano: 2 px a cada 24. */
const STRIPE = { every: 24, width: 2 } as const;

/** As riscas do jogo americano (o `.cloth` do web): fica dentro do pano, atrás dos pratos. */
export function ClothStripes({ width }: { width: number }) {
  const styles = useStyles();
  return Array.from({ length: Math.floor(width / STRIPE.every) }, (_, i) => (
    <View key={i} pointerEvents="none" style={[styles.stripe, { left: STRIPE.every * (i + 1) - STRIPE.width }]} />
  ));
}

const useStyles = makeStyles((colors) => ({
  stripe: { position: "absolute", top: 0, bottom: 0, width: STRIPE.width, backgroundColor: colors.tableStripe },
}));
