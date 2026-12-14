import type { ReactNode } from "react";
import { View, type StyleProp, type ViewStyle } from "react-native";
import { makeStyles, useThemeColors } from "@/theme/theme";
import { fontSize } from "@/theme/tokens";
import { Button } from "./button";
import { EmptyArt, type EmptyArtKind } from "./empty-art";
import { AppText } from "./text";

/** Largura do texto do estado ilustrado (max-width: 34ch do web). */
const EMPTY_TEXT_WIDTH = 280;

/**
 * Estado vazio (SIS-06): ilustração duotone do domínio, título curto, texto e uma ação opcional.
 * Sem `art`, continua o texto centralizado de antes (.empty).
 */
export function Empty({
  children,
  style,
  art,
  title,
  action,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  art?: EmptyArtKind;
  title?: string;
  action?: { label: string; onPress: () => void };
}) {
  const styles = useStyles();
  const colors = useThemeColors();
  const text =
    typeof children === "string" ? (
      <AppText size={fontSize.base} color={colors.muted} align="center" lineHeight={20} style={art && styles.text}>
        {children}
      </AppText>
    ) : (
      children
    );
  if (!art) return <View style={[styles.empty, style]}>{text}</View>;
  return (
    <View style={[styles.empty, styles.illustrated, style]}>
      <View style={styles.art}>
        <EmptyArt kind={art} />
      </View>
      {title ? (
        <AppText heading size={fontSize.xl} align="center" accessibilityRole="header">
          {title}
        </AppText>
      ) : null}
      {text}
      {action ? <Button label={action.label} variant="secondary" size="sm" onPress={action.onPress} style={styles.action} /> : null}
    </View>
  );
}

/** Aviso em fundo claro, amarelo (atenção, sem julgamento) ou rosado, só para erro (.notice, .notice.error). */
export function Notice({
  children,
  tone = "info",
  style,
}: {
  children: ReactNode;
  tone?: "info" | "attention" | "error";
  style?: StyleProp<ViewStyle>;
}) {
  const styles = useStyles();
  const colors = useThemeColors();
  const isError = tone === "error";
  const isAttention = tone === "attention";
  const textColor = isError ? colors.errorTextStrong : colors.text;
  return (
    <View
      style={[styles.notice, isError && styles.error, isAttention && styles.attention, style]}
      accessibilityRole={isError || isAttention ? "alert" : undefined}
    >
      {typeof children === "string" ? (
        <AppText size={fontSize.base} lineHeight={21} color={textColor}>
          {children}
        </AppText>
      ) : (
        children
      )}
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  empty: { alignItems: "center", paddingVertical: 28, paddingHorizontal: 16, gap: 10 },
  illustrated: { paddingVertical: 24, gap: 8 },
  art: { marginBottom: 4 },
  text: { maxWidth: EMPTY_TEXT_WIDTH },
  action: { alignSelf: "center", marginTop: 6 },
  notice: { backgroundColor: colors.wash, paddingVertical: 14, paddingHorizontal: 16, borderRadius: 14 },
  error: { backgroundColor: colors.rose50 },
  attention: { backgroundColor: colors.sunWash },
}));
