import { useRouter } from "expo-router";
import { FileText, PencilLine } from "@/components/ui/icons";
import { useState } from "react";
import { View } from "react-native";
import { ESSENTIAL_COPY, essentialSummary, type EssentialKey } from "@shared/lib/essential";
import { sectionIndexOf } from "@shared/lib/profile-summary";
import { AppText, Button, Sheet } from "@/components/ui";
import { useApp } from "@/state/app-context";
import { makeStyles, useThemeColors } from "@/theme/theme";
import { fontSize } from "@/theme/tokens";
import { ReportSheet } from "./report-sheet";

/** As alergias aparecem no amarelo do aviso; o resto, neutro (nunca vermelho). */
const WARNING_GROUPS: ReadonlySet<EssentialKey> = new Set(["alergias"]);

/**
 * "Essencial" (ESPACO-08) numa folha, aberta pelo mosaico do perfil de saúde (EssentialSheet do web): alergias,
 * condições, medicamentos (só o nome), cuidados e profissionais, para mostrar numa consulta ou emergência. A face do
 * Meu espaço nunca mostra condições nem os remédios da anamnese; aqui, só quando a pessoa abre. Sem números do corpo
 * e sem calorias.
 */
export function EssentialSheet({ onClose }: { onClose: () => void }) {
  const styles = useStyles();
  const colors = useThemeColors();
  const { state } = useApp();
  const router = useRouter();
  const [isReportOpen, setReportOpen] = useState(false);
  const essential = essentialSummary(state);
  // Navegar (não abrir outra folha): fechar e ir para a anamnese no mesmo toque vale também no iOS.
  const editAnamnese = () => {
    const index = sectionIndexOf("conditions");
    onClose();
    router.push({ pathname: "/anamnese", params: { secao: String(index >= 0 ? index : 0) } });
  };
  return (
    <Sheet visible title={ESSENTIAL_COPY.title} onClose={onClose}>
      <View style={styles.body} testID="essential-card">
        <AppText size={fontSize.base} color={colors.muted}>
          {ESSENTIAL_COPY.sub}
        </AppText>
        <AppText size={fontSize.md} testID="essential-summary">
          {essential.summary}
        </AppText>
        {!essential.isEmpty ? (
          <View style={styles.details} testID="essential-details">
            {essential.groups.map((group) => (
                <View key={group.key} style={styles.group}>
                  <AppText size={fontSize.md} accessibilityRole="header">
                    {group.title}
                  </AppText>
                  <View role="list" aria-label={group.title} style={styles.chips}>
                    {group.chips.map((chip) => (
                      <View key={chip} role="listitem" style={[styles.chip, WARNING_GROUPS.has(group.key) && styles.chipWarning]}>
                        <AppText size={fontSize.md}>
                          {chip}
                        </AppText>
                      </View>
                    ))}
                  </View>
                  {group.note ? (
                    <AppText size={fontSize.sm} color={colors.muted}>
                      {group.note}
                    </AppText>
                  ) : null}
                </View>
            ))}
          </View>
        ) : null}
        <View style={styles.actions}>
          <Button label={ESSENTIAL_COPY.edit} variant="text" icon={PencilLine} onPress={editAnamnese} />
          <Button label={ESSENTIAL_COPY.report} icon={FileText} hasPopup="dialog" onPress={() => setReportOpen(true)} />
        </View>
      </View>
      {isReportOpen ? <ReportSheet onClose={() => setReportOpen(false)} /> : null}
    </Sheet>
  );
}

const useStyles = makeStyles((colors) => ({
  body: { gap: 12 },
  details: { gap: 12 },
  group: { gap: 6 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  chip: {
    paddingVertical: 4,
    paddingHorizontal: 10,
    borderRadius: 9,
    maxWidth: "100%",
    backgroundColor: colors.surface2,
  },
  actions: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 10 },
  chipWarning: { backgroundColor: colors.sunWash },
}));
