import { ChevronDown, NotebookPen } from "@/components/ui/icons";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { AppText, TextField } from "@/components/ui";
import { makeStyles, useThemeColors } from "@/theme/theme";
import { fontSize } from "@/theme/tokens";

const NOTES_MAX = 2000;

/** "Adicionar observação": o campo fica recolhido, aberto de saída quando já há texto (edição). */
export function NoteRow({ notes, onNotes }: { notes: string; onNotes: (notes: string) => void }) {
  const styles = useStyles();
  const colors = useThemeColors();
  const [isOpen, setOpen] = useState(notes.trim().length > 0);
  return (
    <View style={styles.note}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Adicionar observação"
        accessibilityState={{ expanded: isOpen }}
        aria-expanded={isOpen}
        onPress={() => setOpen(!isOpen)}
        style={({ pressed }) => [styles.toggle, pressed && styles.pressed]}
      >
        <NotebookPen size={18} color={colors.muted} />
        <AppText size={fontSize.lg} style={styles.label}>
          Adicionar observação
        </AppText>
        <View style={isOpen && styles.chevronOpen}>
          <ChevronDown size={16} color={colors.text} />
        </View>
      </Pressable>
      {isOpen && (
        <View style={styles.field}>
          <AppText size={fontSize.md}>
            Observação
          </AppText>
          <TextField
            multiline
            maxLength={NOTES_MAX}
            placeholder="Ex.: lote do frasco ou como se sentiu depois"
            value={notes}
            onChangeText={onNotes}
            accessibilityLabel="Observação"
          />
        </View>
      )}
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  note: { gap: 8, borderTopWidth: 1, borderTopColor: colors.borderSoft },
  toggle: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 56, paddingRight: 4 },
  label: { flex: 1, minWidth: 0 },
  pressed: { opacity: 0.7 },
  chevronOpen: { transform: [{ rotate: "180deg" }] },
  field: { gap: 7 },
}));
