import { useState } from "react";
import { Pressable, View } from "react-native";
import { localDate } from "@shared/lib/domain";
import { SATIETY_COPY, SATIETY_LABELS, asksSatiety, satietyOptions, setMealSatiety } from "@shared/lib/symptoms";
import { shouldShowTreatment } from "@shared/lib/treatment";
import type { DiaryEntry, SatietyKey } from "@shared/types";
import { webAttrs } from "@/components/refeicao/web-a11y";
import { AppText, Button, Sheet } from "@/components/ui";
import { useApp } from "@/state/app-context";
import { makeStyles, useThemeColors } from "@/theme/theme";
import { fontSize, radius } from "@/theme/tokens";

const TITLE = SATIETY_COPY.title;

/**
 * "Como ficou?" sob uma refeição do Diário (SERINGA-07): só com tratamento no perfil, para refeições de
 * hoje ou de ontem sem resposta (pergunta sublinhada) ou com resposta (o texto dela, para alterar). Um toque grava e
 * fecha, com "Desfazer".
 */
export function SatietyLine({ entry }: { entry: DiaryEntry }) {
  const styles = useStyles();
  const colors = useThemeColors();
  const { state, commit } = useApp();
  const [isOpen, setOpen] = useState(false);
  const today = localDate();
  const p = state.profile;
  if (!p || !shouldShowTreatment(p, state.injections)) return null;
  if (!entry.satiety && !asksSatiety(entry, today)) return null;
  const meal = `${entry.title} das ${entry.time}`;
  const current = entry.satiety ?? null;
  const answer = (next: SatietyKey | null) => {
    setOpen(false);
    // O valor que "Desfazer" devolve é lido dentro da gravação, na versão mais recente do estado.
    let previous: SatietyKey | null = null;
    void commit(
      (s) => {
        previous = s.diary.find((e) => e.id === entry.id)?.satiety ?? null;
        return setMealSatiety(s, entry.id, next, new Date().toISOString());
      },
      next ? SATIETY_COPY.saved(next) : SATIETY_COPY.removed,
      {
        label: "Desfazer",
        onAction: () =>
          void commit((s) => setMealSatiety(s, entry.id, previous, new Date().toISOString()), SATIETY_COPY.undone),
      },
    );
  };
  return (
    <View style={styles.line}>
      {/* O mesmo botão nos dois estados: fechar a folha devolve o foco a ele. */}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={current ? SATIETY_COPY.chipLabel(current, meal) : SATIETY_COPY.askLabel(meal)}
        {...webAttrs({ "aria-haspopup": "dialog" })}
        onPress={() => setOpen(true)}
        style={({ pressed }) => [styles.ask, pressed && styles.pressed]}
      >
        <AppText size={fontSize.md} underline={!current} numberOfLines={1}>
          {current ? SATIETY_COPY.chip(current) : TITLE}
        </AppText>
      </Pressable>
      <Sheet visible={isOpen} title={TITLE} onClose={() => setOpen(false)}>
        <AppText size={fontSize.sm} color={colors.muted}>
          {meal}
        </AppText>
        <View role="group" aria-label={TITLE} style={styles.options}>
          {satietyOptions(p, today).map((key) => {
            const isOn = key === current;
            return (
              <Pressable
                key={key}
                accessibilityRole="button"
                accessibilityLabel={SATIETY_LABELS[key]}
                accessibilityState={{ selected: isOn }}
                {...webAttrs({ "aria-pressed": isOn })}
                onPress={() => answer(key)}
                style={({ pressed }) => [styles.option, isOn && styles.optionOn, pressed && styles.pressed]}
              >
                <AppText size={fontSize.base} color={isOn ? colors.text : colors.text}>
                  {SATIETY_LABELS[key]}
                </AppText>
              </Pressable>
            );
          })}
        </View>
        {current ? <Button label={SATIETY_COPY.clear} variant="text" onPress={() => answer(null)} style={styles.clear} /> : null}
      </Sheet>
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  /** A pergunta encosta na refeição de cima (o margin-top do web). */
  line: { marginTop: -8, alignItems: "flex-start" },
  ask: { minHeight: 44, justifyContent: "center" },
  pressed: { opacity: 0.75 },
  options: { gap: 8 },
  option: {
    minHeight: 48,
    justifyContent: "center",
    paddingHorizontal: 16,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  optionOn: { borderColor: "transparent", backgroundColor: colors.wash },
  clear: { alignSelf: "center" },
}));
