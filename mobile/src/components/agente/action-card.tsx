import { useEffect, useRef, useState, type RefObject } from "react";
import { View } from "react-native";
import type { ChatBlock, HabitBlock } from "@shared/lib/agent-blocks";
import { localDate, uid } from "@shared/lib/domain";
import { habitIcon } from "@shared/lib/habit-icon";
import { habitSchema } from "@shared/types";
import { webAttrs } from "@/components/refeicao/web-a11y";
import { AppText } from "@/components/ui";
import { Phosphor } from "@/components/ui/icons";
import { focusNode } from "@/lib/focus";
import { successHaptic } from "@/lib/haptics";
import { useApp } from "@/state/app-context";
import { makeStyles, useThemeColors } from "@/theme/theme";
import { fontSize } from "@/theme/tokens";
import { MealTurn } from "./meal-turn";
import { DonePill, PromptPill } from "./prompt-pill";
import { SquareButton } from "./square-button";

type ActionBlock = Extract<ChatBlock, { tipo: "acao" }>;

/** O mesmo combinado, ignorando espaços e maiúsculas. */
const sameTitle = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** "15:00" → "15h"; "07:30" → "7h30" (rótulo curto do chip, shortHour do web). */
function shortHour(time: string): string {
  const [hour = "", minute = ""] = time.split(":");
  const h = String(Number(hour));
  return minute === "00" ? `${h}h` : `${h}h${minute}`;
}

/**
 * Criar o combinado proposto (useHabitCreate do web): só quando a pessoa confirma, com "Desfazer". O estado "já está"
 * vem dos combinados salvos (sobrevive à recarga); depois de criar, o foco vai para o aviso que substitui o botão.
 */
function useHabitCreate(block: HabitBlock, done: RefObject<View | null>) {
  const { state, commit, notify } = useApp();
  const [isBusy, setBusy] = useState(false);
  const busy = useRef(false);
  const shouldFocusDone = useRef(false);
  const exists = state.habits.some((h) => sameTitle(h.title, block.titulo));
  useEffect(() => {
    if (!exists || !shouldFocusDone.current) return;
    shouldFocusDone.current = false;
    requestAnimationFrame(() => focusNode(done.current));
  }, [exists, done]);
  const create = async () => {
    if (busy.current) return;
    const id = uid();
    const parsed = habitSchema.safeParse({ id, title: block.titulo, timeOfDay: block.horario, createdDate: localDate(), completedDates: [] });
    if (!parsed.success) {
      notify("Confira o nome e o horário do combinado.", "warning");
      return;
    }
    const habit = parsed.data;
    busy.current = true;
    setBusy(true);
    shouldFocusDone.current = true;
    try {
      const saved = await commit(
        (s) => (s.habits.some((h) => sameTitle(h.title, habit.title)) ? s : { ...s, habits: [...s.habits, habit] }),
        "Combinado criado.",
        {
          label: "Desfazer",
          onAction: () => void commit((s) => ({ ...s, habits: s.habits.filter((h) => h.id !== id) }), "Combinado desfeito."),
        },
      );
      if (saved) successHaptic();
      else shouldFocusDone.current = false;
    } finally {
      busy.current = false;
      setBusy(false);
    }
  };
  return { exists, isBusy, create };
}

/** Proposta de combinado numa linha: o "+" cria (com Desfazer) e vira o visto. */
function HabitProposal({ block }: { block: HabitBlock }) {
  const styles = useStyles();
  const colors = useThemeColors();
  const done = useRef<View>(null);
  const { exists, isBusy, create } = useHabitCreate(block, done);
  const note = exists ? "Já está nos seus combinados" : `todo dia às ${shortHour(block.horario)}`;
  return (
    <View style={styles.line} testID="habit-line">
      <Phosphor name={habitIcon(block.titulo)} size={28} color={colors.text} />
      <View ref={done} accessible accessibilityLabel={`${block.titulo}, ${note}`} {...webAttrs({ tabIndex: -1 })} style={styles.copy}>
        <AppText size={fontSize.lg} lineHeight={fontSize.lg * 1.25}>
          {block.titulo}
        </AppText>
        <AppText size={fontSize.md} color={colors.muted} lineHeight={fontSize.md * 1.3}>
          {note}
        </AppText>
      </View>
      {exists ? (
        <Phosphor name="check" size={24} color={colors.text} style={styles.check} />
      ) : (
        <SquareButton icon="plus" label={`Criar combinado: ${block.titulo}`} isBusy={isBusy} onPress={() => void create()} />
      )}
    </View>
  );
}

/** O mesmo combinado em pílula, embaixo da semana: "Garrafa de 1 L às 15h" e, depois, "… · nos combinados". */
export function HabitChip({ block }: { block: HabitBlock }) {
  const done = useRef<View>(null);
  const { exists, isBusy, create } = useHabitCreate(block, done);
  if (exists) return <DonePill ref={done} text={`${block.titulo} · nos combinados`} />;
  return (
    <PromptPill
      icon="plus"
      text={`${block.titulo} às ${shortHour(block.horario)}`}
      accessibilityLabel={`Criar combinado: ${block.titulo}`}
      isBusy={isBusy}
      onPress={() => void create()}
    />
  );
}

/** Ações propostas pelo agente: nada é executado sem a confirmação da pessoa. */
export function ActionCard({ block, sensitive }: { block: ActionBlock; sensitive: boolean }) {
  if (block.acao === "criar_habito") return <HabitProposal block={block} />;
  const option = { nome: block.refeicao, emoji: "", minutos: null, itens: block.itens };
  return <MealTurn block={{ tipo: "opcoes_refeicao", titulo: null, refeicao: block.refeicao, opcoes: [option] }} sensitive={sensitive} />;
}

const useStyles = makeStyles((colors) => ({
  line: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    minHeight: 64,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: colors.borderSoft,
  },
  copy: { flex: 1, minWidth: 0 },
  check: { marginRight: 12 },
}));
