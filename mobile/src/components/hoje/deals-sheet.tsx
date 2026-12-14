import { useState } from "react";
import { Pressable, View } from "react-native";
import { HABIT_SUGGESTIONS } from "@shared/data/habit-suggestions";
import { habitIcon } from "@shared/lib/habit-icon";
import type { HabitItem } from "@shared/types";
import { AppText, Button, Field, Sheet, TextField, TimeField } from "@/components/ui";
import { Phosphor } from "@/components/ui/icons";
import { makeStyles, useThemeColors } from "@/theme/theme";
import { fontSize } from "@/theme/tokens";

type Props = {
  habits: HabitItem[];
  onCreate: (title: string, time: string) => Promise<boolean>;
  onRemove: (habit: HabitItem) => void;
  onClose: () => void;
};

function DealsForm({ habits, onCreate, onRemove, onClose }: Props) {
  const styles = useStyles();
  const colors = useThemeColors();
  const [title, setTitle] = useState("");
  const [time, setTime] = useState("09:00");
  const [isSaving, setSaving] = useState(false);
  const ideas = HABIT_SUGGESTIONS.filter((idea) => !habits.some((habit) => habit.title === idea.title));
  const save = async () => {
    if (isSaving) return;
    setSaving(true);
    const isSaved = await onCreate(title, time);
    setSaving(false);
    if (isSaved) onClose();
  };
  return (
    <>
      <Field label="Nome do combinado">
        <TextField
          value={title}
          onChangeText={setTitle}
          maxLength={150}
          placeholder="Ex.: fazer uma pausa para caminhar"
          accessibilityLabel="Nome do combinado"
        />
      </Field>
      {ideas.length > 0 && !title && (
        <View>
          {ideas.map((idea) => (
            <Pressable
              key={idea.title}
              accessibilityRole="button"
              accessibilityLabel={idea.title}
              onPress={() => {
                setTitle(idea.title);
                setTime(idea.timeOfDay);
              }}
              style={({ pressed }) => [styles.idea, pressed && styles.pressed]}
            >
              <Phosphor name={habitIcon(idea.title)} size={22} color={colors.text} />
              <AppText size={fontSize.md} style={styles.grow}>
                {idea.title}
              </AppText>
            </Pressable>
          ))}
        </View>
      )}
      <TimeField label="Horário" value={time} onChange={setTime} />
      <Button label={isSaving ? "Salvando…" : "Salvar combinado"} busy={isSaving} wide onPress={() => void save()} />
      {habits.length > 0 && (
        <View role="list" style={styles.list}>
          {habits.map((habit) => (
            <View key={habit.id} role="listitem" style={styles.item}>
              <Phosphor name={habitIcon(habit.title)} size={24} color={colors.text} />
              <View style={styles.grow}>
                <AppText size={fontSize.md} lineHeight={18.8}>
                  {habit.title}
                </AppText>
                <AppText size={fontSize.sm} color={colors.muted} lineHeight={16}>
                  {habit.timeOfDay}
                </AppText>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Excluir combinado ${habit.title}`}
                onPress={() => onRemove(habit)}
                style={({ pressed }) => [styles.remove, pressed && styles.pressed]}
              >
                <Phosphor name="trash" size={22} color={colors.text} />
              </Pressable>
            </View>
          ))}
        </View>
      )}
    </>
  );
}

/** Folha "Combinados" (DealsSheet do web): o nome e o horário de um novo, com sugestões, e os que já existem, para excluir. */
export function DealsSheet({ visible, ...form }: Props & { visible: boolean }) {
  return (
    <Sheet visible={visible} title="Combinados" isBare onClose={form.onClose}>
      {visible && <DealsForm {...form} />}
    </Sheet>
  );
}

const useStyles = makeStyles((colors) => ({
  idea: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minHeight: 48,
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: colors.tableLine,
  },
  pressed: { backgroundColor: colors.wash },
  grow: { flex: 1, minWidth: 0 },
  list: { marginTop: 6, borderTopWidth: 1, borderTopColor: colors.tableLine },
  item: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 60, borderBottomWidth: 1, borderBottomColor: colors.tableLine },
  remove: { width: 48, height: 48, alignItems: "center", justifyContent: "center", borderRadius: 14 },
}));
