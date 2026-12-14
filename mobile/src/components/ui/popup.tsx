import { Bell, Bot, CheckCircle2, Droplets, Sparkles, type AppIcon } from "@/components/ui/icons";
import { Modal, Pressable, ScrollView, View } from "react-native";
import { makeStyles, useThemeColors } from "@/theme/theme";
import { fontSize } from "@/theme/tokens";
import { Button } from "./button";
import { ProgressBar } from "./progress";
import { AppText } from "./text";

export type PopupKind = "meal" | "water" | "habit" | "ai" | "reminder";
export interface PopupContent {
  kind?: PopupKind;
  title: string;
  text: string;
  /** Progresso em relação à meta (0–100 ou mais); null ou ausente esconde a barra. */
  percent?: number | null;
  action?: { label: string; onPress: () => void };
}

const ICONS: Record<PopupKind, AppIcon> = { meal: Sparkles, water: Droplets, habit: CheckCircle2, ai: Bot, reminder: Bell };
const MAX_TEXT_HEIGHT = 320;

/** Pop-up central para incentivos após registros, alertas de lembrete e o resumo do agente. */
export function Popup({ popup, onClose }: { popup: PopupContent | null; onClose: () => void }) {
  const styles = useStyles();
  const colors = useThemeColors();
  if (!popup) return null;
  const kind = popup.kind ?? "meal";
  const Icon = ICONS[kind];
  const percent = popup.percent ?? null;
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Fechar" />
      <View style={styles.center} pointerEvents="box-none">
        <View style={styles.card} accessibilityViewIsModal accessibilityLiveRegion="polite">
          <Icon size={36} color={colors.text} />
          <AppText heading size={fontSize["2xl"]} align="center" accessibilityRole="header">
            {popup.title}
          </AppText>
          <ScrollView style={styles.textBox} contentContainerStyle={styles.textContent} showsVerticalScrollIndicator={false}>
            <AppText size={fontSize.base} lineHeight={21} align="center">
              {popup.text}
            </AppText>
          </ScrollView>
          {percent !== null && (
            <View style={styles.progress}>
              <ProgressBar percent={percent} color={kind === "water" ? colors.waterDeep : colors.tomato} height={6} accessibilityLabel="Progresso em relação à meta" />
              <AppText size={fontSize["2xs"]} color={colors.muted} align="center">
                {Math.min(999, Math.round(percent))}% da meta
              </AppText>
            </View>
          )}
          <View style={styles.actions}>
            {popup.action && (
              <Button
                label={popup.action.label}
                onPress={() => {
                  onClose();
                  popup.action?.onPress();
                }}
                wide
              />
            )}
            <Button label={popup.action ? "Depois" : "Continuar"} variant={popup.action ? "text" : "secondary"} onPress={onClose} wide />
          </View>
        </View>
      </View>
    </Modal>
  );
}

const useStyles = makeStyles((colors) => ({
  backdrop: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: colors.scrim },
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24 },
  card: { width: "100%", maxWidth: 380, gap: 12, padding: 22, borderRadius: 22, backgroundColor: colors.surface, alignItems: "center" },
  textBox: { maxHeight: MAX_TEXT_HEIGHT, alignSelf: "stretch" },
  textContent: { paddingHorizontal: 4 },
  progress: { alignSelf: "stretch", gap: 6 },
  actions: { alignSelf: "stretch", gap: 8, marginTop: 4 },
}));
