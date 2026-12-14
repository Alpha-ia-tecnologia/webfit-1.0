import { useRef, useState, type ReactNode } from "react";
import { Platform, Pressable, View, type TextStyle } from "react-native";
import { useReducedMotion } from "react-native-reanimated";
import { titleTier, type InsightChip, type InsightSheetAction, type InsightSheetModel } from "@shared/lib/day";
import { sentenceCase } from "@shared/lib/text";
import { webAttrs } from "@/components/refeicao/web-a11y";
import { InsightSheet } from "@/components/signals/insight-sheet";
import { AppText, EnterView, Sheet } from "@/components/ui";
import { Phosphor } from "@/components/ui/icons";
import { makeStyles, useThemeColors } from "@/theme/theme";
import { fontSize } from "@/theme/tokens";

/** Cola a seta à última palavra, para ela não cair sozinha na linha de baixo. O navegador ignora o caractere antes de uma View. */
const WORD_JOINER = "\u2060";
const NO_BREAK = Platform.OS === "web" ? ({ whiteSpace: "nowrap" } as TextStyle) : undefined;
/** A fala desce um degrau quando é longa, para caber em poucas linhas (o data-length do web); a seta tem 0,62 da letra. */
const SAY_SIZES: Record<ReturnType<typeof titleTier>, { size: number; lineHeight: number; caret: number }> = {
  base: { size: fontSize["3xl"], lineHeight: 32, caret: 20 },
  long: { size: fontSize["2xl"], lineHeight: 27.4, caret: 16 },
  xlong: { size: fontSize.xl, lineHeight: 25, caret: 14 },
};

/** A data de outro dia, no alto da mesa (SayLine do web): o toque leva ao Diário. */
export function SayLine({ title, label, onOpen, testID }: { title: string; label: string; onOpen: () => void; testID: string }) {
  const styles = useStyles();
  const colors = useThemeColors();
  const isReduced = useReducedMotion();
  const { caret, ...text } = SAY_SIZES[titleTier(title)];
  const lastWord = title.lastIndexOf(" ") + 1;
  return (
    // A frase nova entra deslizando: a chave segue o título.
    <EnterView key={title} isReduced={isReduced}>
      <View role="heading" aria-level={2}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={label}
          onPress={onOpen}
          testID={testID}
          style={({ pressed }) => [styles.say, pressed && styles.pressed]}
        >
          <AppText {...text}>
            {title.slice(0, lastWord)}
            <AppText {...text} style={NO_BREAK}>
              {title.slice(lastWord)}
              {WORD_JOINER}
              <View style={styles.caret}>
                <Phosphor name="caretRight" size={caret} color={colors.inkOff} />
              </View>
            </AppText>
          </AppText>
        </Pressable>
      </View>
    </EnterView>
  );
}

/** O que sustenta a frase, uma linha para cada motivo; os que têm detalhe abrem a própria folha. */
function SayNotes({ chips, onOpen }: { chips: readonly InsightChip[]; onOpen: (sheet: InsightSheetModel) => void }) {
  const styles = useStyles();
  const colors = useThemeColors();
  if (!chips.length) return null;
  return (
    <View role="list">
      {chips.map((chip) => {
        const text = (
          <AppText size={fontSize.lg} lineHeight={22} style={styles.noteText}>
            {sentenceCase(chip.full)}
          </AppText>
        );
        return (
          <View key={`${chip.kind}:${chip.full}`} role="listitem">
            {chip.sheet ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={sentenceCase(chip.full)}
                {...webAttrs({ "aria-haspopup": "dialog" })}
                onPress={() => onOpen(chip.sheet!)}
                testID={`say-note-${chip.sheet.id}`}
                style={({ pressed }) => [styles.note, pressed && styles.pressed]}
              >
                {text}
                <Phosphor name="caretRight" size={18} color={colors.inkOff} />
              </Pressable>
            ) : (
              <View style={styles.note}>{text}</View>
            )}
          </View>
        );
      })}
    </View>
  );
}

/**
 * A folha da frase: o texto, os motivos em linhas e as respostas embaixo. `actions` recebe `then`, que fecha tudo antes
 * de agir: no iOS, só depois de a folha sair (ele não abre uma folha com outra ainda na tela).
 */
export function SaySheet({
  isOpen,
  title,
  chips,
  children,
  actions,
  note: footnote,
  onSheetAction,
  onDismiss,
  onClose,
}: {
  isOpen: boolean;
  title: string;
  chips: readonly InsightChip[];
  children?: ReactNode;
  actions: (then: (run: () => void) => () => void) => ReactNode;
  /** Linha final da folha ("Resposta de IA"). */
  note?: string;
  onSheetAction: (action: InsightSheetAction) => void;
  onDismiss: (key: string) => void;
  onClose: () => void;
}) {
  const styles = useStyles();
  const colors = useThemeColors();
  const pending = useRef<(() => void) | null>(null);
  /** Folha de um dos motivos, aberta por cima desta. */
  const [note, setNote] = useState<InsightSheetModel | null>(null);
  const close = () => {
    setNote(null);
    onClose();
  };
  const then = (run: () => void) => () => {
    close();
    if (Platform.OS === "ios") pending.current = run;
    else run();
  };
  const runPending = () => {
    const run = pending.current;
    pending.current = null;
    run?.();
  };
  return (
    <Sheet visible={isOpen} title={title} onClose={close} onDismiss={runPending}>
      <View style={styles.body} testID="say-sheet">
        {children}
        <SayNotes chips={chips} onOpen={setNote} />
      </View>
      <View style={styles.actions}>{actions(then)}</View>
      {footnote ? (
        <AppText size={fontSize.base} color={colors.muted}>
          {footnote}
        </AppText>
      ) : null}
      {/* Dentro desta folha: o iOS não apresenta duas folhas irmãs ao mesmo tempo. */}
      <InsightSheet
        sheet={note}
        onAction={(chosen) => then(() => onSheetAction(chosen))()}
        onDismiss={(key) => {
          setNote(null);
          onDismiss(key);
        }}
        onClose={() => setNote(null)}
      />
    </Sheet>
  );
}

const useStyles = makeStyles((colors) => ({
  say: { minHeight: 44, justifyContent: "center" },
  caret: { marginLeft: 5 },
  pressed: { opacity: 0.6 },
  body: { gap: 10 },
  note: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    minHeight: 48,
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: colors.tableLine,
  },
  noteText: { flex: 1, minWidth: 0 },
  actions: { gap: 10 },
}));
