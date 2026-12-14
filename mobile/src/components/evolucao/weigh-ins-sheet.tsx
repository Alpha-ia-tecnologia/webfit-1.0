import { CalendarClock } from "@/components/ui/icons";
import { View } from "react-native";
import { localDate, withMeasurements } from "@shared/lib/domain";
import { nextWeighIn } from "@shared/lib/evolution";
import { weighInRows } from "@shared/lib/measures";
import type { Measurement } from "@shared/types";
import { AppText, Sheet, SheetNotice, useSheetNotice } from "@/components/ui";
import { useApp } from "@/state/app-context";
import { makeStyles, useThemeColors } from "@/theme/theme";
import { fontSize } from "@/theme/tokens";
import { WeighInList } from "./weigh-in-list";

/**
 * Folha "Pesagens": a próxima (sem cobrança) e todas as pesagens em linhas, com excluir e desfazer. Perfil calmo vê só
 * o peso, sem variação; com os números do corpo ocultos, nem ele. O aviso (com o "Desfazer") fica dentro da folha, que
 * cobriria o da janela principal.
 */
export function WeighInsSheet({ visible, calm, hidden, onClose }: { visible: boolean; calm: boolean; hidden: boolean; onClose: () => void }) {
  const styles = useStyles();
  const colors = useThemeColors();
  const { state, commit, notify } = useApp();
  const sheetNotice = useSheetNotice(notify);
  const today = localDate();
  const next = nextWeighIn(state, today);
  const first = state.measurements.reduce((a, m) => (m.date < a ? m.date : a), today);
  const rows = weighInRows(state.measurements, first, today, calm || hidden);
  const restore = async (m: Measurement) => {
    // Uma medição por data: se outra foi registrada no mesmo dia, ela prevalece.
    let restored = false;
    await commit((s) => {
      if (s.measurements.some((v) => v.id === m.id || v.date === m.date)) return s;
      restored = true;
      return withMeasurements(s, [...s.measurements, m], today);
    });
    sheetNotice.showLocal(
      restored ? "Medição restaurada." : "Já existe uma medição nessa data; a anterior não foi restaurada.",
      restored ? "success" : "info",
    );
  };
  const remove = async (id: string) => {
    const m = state.measurements.find((v) => v.id === id);
    if (!m) return;
    const saved = await commit((s) => withMeasurements(s, s.measurements.filter((v) => v.id !== id), today));
    if (saved) sheetNotice.showLocal("Medição excluída.", "success", { label: "Desfazer", onAction: () => void restore(m) });
  };
  const close = () => {
    onClose();
    sheetNotice.clear();
  };
  return (
    <Sheet visible={visible} title="Pesagens" onClose={close}>
      {next && (
        <View style={styles.next} testID="journey-next">
          <CalendarClock size={18} color={colors.text} />
          <AppText size={fontSize.md} style={styles.tabular}>
            {next.label}
          </AppText>
        </View>
      )}
      <SheetNotice notice={sheetNotice.notice} onDismiss={sheetNotice.clear} />
      <WeighInList rows={rows} canDelete={state.measurements.length > 1} onDelete={(id) => void remove(id)} hidden={hidden} />
    </Sheet>
  );
}

const useStyles = makeStyles(() => ({
  next: { alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: 8 },
  tabular: { fontVariant: ["tabular-nums"] },
}));
