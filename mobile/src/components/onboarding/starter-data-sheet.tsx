import { Download, ShieldCheck } from "@/components/ui/icons";
import { View } from "react-native";
import { localDate } from "@shared/lib/domain";
import { backupStatus } from "@shared/lib/space";
import { RestoreBackup } from "@/components/restore-backup";
import { AppText, Button, Sheet } from "@/components/ui";
import { confirmAsync } from "@/lib/confirm";
import { exportBackup, useLastBackup } from "@/lib/last-backup";
import { useApp } from "@/state/app-context";
import { makeStyles, useThemeColors } from "@/theme/theme";
import { fontSize } from "@/theme/tokens";

/**
 * "Backup e dados" do primeiro acesso: situação do backup, exportar, restaurar e o recomeço
 * (com a mesma confirmação de antes). O cartão "Seus dados" continua na tela.
 */
export function StarterDataSheet({ onClose, onReset }: { onClose: () => void; onReset: () => void }) {
  const styles = useStyles();
  const colors = useThemeColors();
  const { state, notify, reset } = useApp();
  const lastBackup = useLastBackup();
  const backup = lastBackup === undefined ? null : backupStatus(lastBackup);
  const startOver = async () => {
    if (
      !(await confirmAsync(
        "Excluir seus dados deste aparelho?",
        "Exporte um backup antes se quiser mantê-los. Esta ação não pode ser desfeita.",
        "Excluir dados",
        true,
      ))
    )
      return;
    try {
      onClose();
      await reset();
      onReset();
    } catch (cause) {
      notify(cause instanceof Error ? cause.message : "Não foi possível excluir os dados.", "warning");
    }
  };
  return (
    <Sheet visible title="Backup e dados" onClose={onClose}>
      {backup ? (
        <View style={[styles.backup, backup.tone === "attention" && styles.attention]} accessible accessibilityLabel={backup.label}>
          <ShieldCheck size={18} color={colors.text} />
          <AppText size={fontSize.md}>{backup.label}</AppText>
        </View>
      ) : null}
      <View style={styles.actions}>
        <Button
          label="Exportar backup"
          variant="secondary"
          icon={Download}
          onPress={() =>
            void exportBackup(state, `webfit-${localDate()}.json`).catch((cause: Error) => notify(cause.message, "warning"))
          }
        />
        <RestoreBackup />
      </View>
      <Button label="Excluir dados e recomeçar" variant="text" tone="danger" onPress={() => void startOver()} />
    </Sheet>
  );
}

const useStyles = makeStyles((colors) => ({
  backup: { flexDirection: "row", alignItems: "center", alignSelf: "flex-start", gap: 6 },
  attention: { paddingVertical: 6, paddingHorizontal: 10, borderRadius: 10, backgroundColor: colors.sunWash },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
}));
