import { useLayoutEffect, useRef, useState, type RefObject } from "react";
import { Check, Phosphor, Plus } from "../icons";
import type { ChatBlock, HabitBlock } from "../../lib/agent-blocks";
import { useApp } from "../../lib/context";
import { localDate } from "../../lib/dates";
import { uid } from "../../lib/domain";
import { habitIcon } from "../../lib/habit-icon";
import { tapFeedback } from "../../lib/haptics";
import { habitSchema } from "../../types";
import { useFocusAfterBusy } from "../useFocusAfterBusy";
import { MealTurn } from "./MealTurn";

type ActionBlock = Extract<ChatBlock, { tipo: "acao" }>;

const sameTitle = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** "15:00" → "15h"; "07:30" → "7h30" (rótulo curto do chip). */
export function shortHour(time: string): string {
  const [hour = "", minute = ""] = time.split(":");
  const h = String(Number(hour));
  return minute === "00" ? `${h}h` : `${h}h${minute}`;
}

/**
 * Criar o combinado proposto: só quando a pessoa confirma, com "Desfazer". Depois de criar, o
 * foco vai para o aviso "já está nos combinados" (o botão some) no mesmo quadro, antes que o
 * aviso do app leve o foco para o "Desfazer".
 */
function useHabitCreate(block: HabitBlock, doneRef: RefObject<HTMLElement | null>) {
  const { state, commit, notify } = useApp();
  const [isBusy, setBusy] = useState(false);
  // Trava síncrona: um segundo toque antes do próximo render não gera outro id nem outro aviso.
  const busyRef = useRef(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const shouldFocusDone = useRef(false);
  useFocusAfterBusy(isBusy, buttonRef);
  const exists = state.habits.some((habit) => sameTitle(habit.title, block.titulo));
  useLayoutEffect(() => {
    if (!exists || !shouldFocusDone.current) return;
    shouldFocusDone.current = false;
    doneRef.current?.focus();
  }, [exists, doneRef]);
  const create = async () => {
    if (busyRef.current) return;
    const id = uid();
    const parsed = habitSchema.safeParse({
      id,
      title: block.titulo,
      timeOfDay: block.horario,
      createdDate: localDate(),
      completedDates: [],
    });
    if (!parsed.success) {
      notify("Confira o nome e o horário do combinado.", "warning");
      return;
    }
    const habit = parsed.data;
    busyRef.current = true;
    setBusy(true);
    shouldFocusDone.current = true;
    const saved = await commit(
      (s) =>
        s.habits.some((h) => sameTitle(h.title, habit.title))
          ? s
          : { ...s, habits: [...s.habits, habit] },
      "Combinado criado.",
      {
        label: "Desfazer",
        onAction: () =>
          void commit(
            (s) => ({ ...s, habits: s.habits.filter((h) => h.id !== id) }),
            "Combinado desfeito.",
          ),
      },
    ).finally(() => {
      busyRef.current = false;
    });
    setBusy(false);
    if (!saved) {
      shouldFocusDone.current = false;
      return;
    }
    tapFeedback();
  };
  return { exists, isBusy, buttonRef, create };
}

/** Proposta de combinado numa linha: o "+" cria (com Desfazer) e vira o visto. */
function HabitProposal({ block }: { block: HabitBlock }) {
  const doneRef = useRef<HTMLSpanElement>(null);
  const { exists, isBusy, buttonRef, create } = useHabitCreate(block, doneRef);
  return (
    <div className="habit-line">
      <Phosphor name={habitIcon(block.titulo)} size={28} />
      <p>
        {block.titulo}
        {exists ? (
          <span ref={doneRef} tabIndex={-1}>
            Já está nos seus combinados
          </span>
        ) : (
          <span>todo dia às {shortHour(block.horario)}</span>
        )}
      </p>
      {exists ? (
        <Phosphor name="check" size={24} />
      ) : (
        <button
          ref={buttonRef}
          type="button"
          aria-label={`Criar combinado: ${block.titulo}`}
          disabled={isBusy}
          aria-busy={isBusy}
          onClick={() => void create()}
        >
          <Phosphor name="plus" size={24} />
        </button>
      )}
    </div>
  );
}

/**
 * Proposta de combinado em chip ("+ Garrafa de 1 L às 15h"), no cartão da semana: a mesma
 * confirmação, o mesmo "Desfazer" e o foco no chip pronto ("✓ … · nos combinados").
 */
export function HabitChip({ block }: { block: HabitBlock }) {
  const doneRef = useRef<HTMLSpanElement>(null);
  const { exists, isBusy, buttonRef, create } = useHabitCreate(block, doneRef);
  if (exists)
    return (
      <span ref={doneRef} className="prompt-pill is-done" tabIndex={-1}>
        <Check size={15} aria-hidden="true" />
        {block.titulo} · nos combinados
      </span>
    );
  return (
    <button
      ref={buttonRef}
      type="button"
      className="prompt-pill"
      aria-label={`Criar combinado: ${block.titulo}`}
      disabled={isBusy}
      aria-busy={isBusy}
      onClick={() => void create()}
    >
      <Plus size={16} aria-hidden="true" />
      {block.titulo} às {shortHour(block.horario)}
    </button>
  );
}

/** Ações propostas pelo agente: nada é executado sem a confirmação da pessoa. */
export function ActionCard({ block, sensitive }: { block: ActionBlock; sensitive: boolean }) {
  if (block.acao === "criar_habito") return <HabitProposal block={block} />;
  const option = { nome: block.refeicao, emoji: "", minutos: null, itens: block.itens };
  return (
    <MealTurn
      block={{ tipo: "opcoes_refeicao", titulo: null, refeicao: block.refeicao, opcoes: [option] }}
      sensitive={sensitive}
    />
  );
}
