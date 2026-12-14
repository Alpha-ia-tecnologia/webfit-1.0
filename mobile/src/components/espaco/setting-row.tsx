import { ChevronRight, type AppIcon } from "@/components/ui/icons";
import type { ReactNode } from "react";
import { Pressable, View } from "react-native";
import { webAttrs } from "@/components/refeicao/web-a11y";
import { AppText, IconTile, Switch } from "@/components/ui";
import { makeStyles, useThemeColors } from "@/theme/theme";
import { fontSize } from "@/theme/tokens";


/** Grupo de linhas com divisórias suaves (.set-group). */
export function SettingGroup({ children }: { children: ReactNode }) {
  const styles = useStyles();
  return <View style={styles.group}>{children}</View>;
}

/** Interruptor com rótulo: o nome acessível é só o rótulo (as verificações usam o texto exato). */
export function SwitchRow({
  icon,
  label,
  value,
  disabled,
  onChange,
}: {
  icon: AppIcon;
  label: string;
  value: boolean;
  disabled?: boolean;
  onChange: (value: boolean) => void;
}) {
  const styles = useStyles();
  return (
    <View style={styles.row} testID="setting-row">
      <IconTile icon={icon} size="md" tone="neutral" />
      <AppText size={fontSize.lg} style={styles.grow}>
        {label}
      </AppText>
      <Switch
        accessibilityLabel={label}
        value={value}
        disabled={disabled}
        onValueChange={onChange}
      />
    </View>
  );
}

/**
 * Linha com o valor atual e seta: abre uma folha (horário de silêncio, água) ou leva ao editor da
 * seção da anamnese. O nome acessível traz rótulo e valor.
 */
export function ValueRow({
  icon,
  label,
  value,
  opensSheet = true,
  onPress,
}: {
  icon: AppIcon;
  label: string;
  value: string;
  /** Abre um painel (aria-haspopup="dialog"); false para navegação. */
  opensSheet?: boolean;
  onPress: () => void;
}) {
  const styles = useStyles();
  const colors = useThemeColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${value}`}
      {...(opensSheet ? webAttrs({ "aria-haspopup": "dialog" }) : {})}
      onPress={onPress}
      testID="setting-row"
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      <IconTile icon={icon} size="md" tone="neutral" />
      <AppText size={fontSize.lg} style={styles.grow}>
        {label}
      </AppText>
      <AppText size={fontSize.md} color={colors.muted} style={styles.value} numberOfLines={1}>
        {value}
      </AppText>
      <ChevronRight size={18} color={colors.muted} />
    </Pressable>
  );
}

type StatusTone = "ok" | "attention" | "neutral";

/** Linha de situação (ex.: "Agente · Pronto · DeepSeek"); o tom nunca é vermelho. */
export function StatusRow({
  icon,
  label,
  status,
  tone,
  testID,
}: {
  icon: AppIcon;
  label: string;
  status: string;
  tone: StatusTone;
  /** Só a linha do agente usa "agent-status" (as outras situações não repetem o id). */
  testID?: string;
}) {
  const styles = useStyles();
  const colors = useThemeColors();
  const isAttention = tone === "attention";
  return (
    <View style={styles.row} accessible accessibilityLabel={`${label}: ${status}`} testID={testID}>
      <IconTile icon={icon} size="md" tone="neutral" />
      <AppText size={fontSize.lg} style={styles.grow}>
        {label}
      </AppText>
      <View style={[styles.status, isAttention && styles.attention]}>
        <AppText size={fontSize.md} align="right" color={isAttention ? colors.text : colors.muted} numberOfLines={2}>
          {status}
        </AppText>
      </View>
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  group: {},
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minHeight: 56,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderSoft,
  },
  grow: { flex: 1, minWidth: 0 },
  value: { flexShrink: 1, maxWidth: "45%", textAlign: "right" },
  pressed: { opacity: 0.7 },
  status: { flexShrink: 1, maxWidth: "60%" },
  attention: { paddingVertical: 4, paddingHorizontal: 10, borderRadius: 9, backgroundColor: colors.sunWash },
}));
