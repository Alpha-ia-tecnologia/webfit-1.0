import { View } from "react-native";
import { AppText } from "@/components/ui";
import { makeStyles, useThemeColors } from "@/theme/theme";
import { fontSize } from "@/theme/tokens";

/** Etiqueta "Opcional" ao lado do nome da pergunta (.q-optional; substitui o sufixo "(opcional)"). */
export function OptionalTag() {
  const styles = useStyles();
  const colors = useThemeColors();
  return (
    <View style={styles.tag}>
      <AppText size={fontSize.xs} color={colors.muted}>
        Opcional
      </AppText>
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  tag: { alignSelf: "center" },
}));
