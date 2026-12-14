import { useEffect, useMemo, useRef, useState } from "react";
import type { AppState, ChatAskItem, ChatMessage, FoodItem, MealItem, ToastAction } from "../types";
import { CHAT_ASK_ITEMS_MAX } from "../types";
import {
  askAllergens,
  askDial,
  askQuestion,
  confirmAsk,
  dropAsk,
  editAsk,
  joinNames,
  mealTimeTold,
  openAsk,
  undoRecord,
  withCategory,
  type MealAsk,
} from "./chat-ask";
import { withGrams } from "./chat-view";
import { localDate, localTime } from "./dates";
import { uid } from "./domain";
import type { DialRange, TableMode } from "./one-table";
import { defaultMealCategory, MEAL_CHOICES, mealEntry } from "./meals";

/**
 * O prato sendo montado na mesa única, igual na web e no app: o que a pessoa tocou em volta, o que ela contou na
 * conversa (a pergunta aberta) ou a refeição do plano, ainda apagada. Nada entra no dia antes do "sim". Só hooks do
 * React, sem DOM.
 */

type Commit = (update: (state: AppState) => AppState, message?: string, action?: ToastAction) => Promise<boolean>;

/** A refeição do plano que o agente oferece agora. */
export interface TableOffer {
  category: string;
  items: readonly MealItem[];
  /** Anota como está no plano; devolve se anotou. */
  eat: () => Promise<unknown>;
}
export interface TableNote {
  key: string;
  text: string;
  /** Há mais para ler na conversa. */
  hasMore?: boolean;
}
interface Draft {
  day: string;
  category: string;
  items: ChatAskItem[];
}
/** O prato montado continua na mesa enquanto o app está aberto, mesmo depois de ver outra tela. */
let kept: Draft | null = null;
/** Ofertas do plano que a pessoa já dispensou hoje. */
const refused = new Set<string>();

const freezeDial = (item: ChatAskItem): DialRange & { gramsPer: number } => {
  const { min, max, step, gramsPer } = askDial(item);
  return { min, max, step, gramsPer };
};

export function useTable({
  state,
  commit,
  notify,
  offer,
}: {
  state: AppState;
  commit: Commit;
  notify: (message: string, type?: "success" | "info" | "warning" | "error", action?: ToastAction) => void;
  offer: TableOffer | null;
}) {
  const profile = state.profile!;
  const today = localDate();
  const [mode, setModeState] = useState<TableMode>("mesa");
  const [note, setNote] = useState<TableNote | null>(null);
  const [draft, setDraftState] = useState<Draft | null>(() => (kept?.day === today ? kept : null));
  const [picked, setPicked] = useState<string | null>(null);
  const [isBusy, setBusy] = useState(false);
  const [, setRefusals] = useState(0);
  /** A volta de cada alimento não muda de escala enquanto ele está no prato. */
  const dials = useRef(new Map<string, DialRange & { gramsPer: number }>());
  const setDraft = (next: Draft | null) => {
    kept = next;
    setDraftState(next);
  };

  const waiting = openAsk(state, today);
  const saved = waiting?.ask.kind === "refeicao" ? { message: waiting.message, ask: waiting.ask as MealAsk } : null;
  /** A correção que ainda não foi guardada na pergunta: só enquanto o dedo gira a borda. */
  const [turning, setTurning] = useState<{ id: string; items: ChatAskItem[] } | null>(null);
  const ask = saved && (turning?.id === saved.message.id ? { ...saved, ask: { ...saved.ask, items: turning.items } } : saved);

  const offerKey = offer && `${today}:${offer.category}`;
  const isGhost = !ask && !draft && !!offer && offer.items.length > 0 && !refused.has(offerKey!);
  const items: ChatAskItem[] = ask ? ask.ask.items : draft ? draft.items : isGhost ? [...offer!.items] : [];
  const category = ask ? ask.ask.category : (draft?.category ?? (isGhost ? offer!.category : defaultMealCategory(localTime(), profile)));
  const isOpen = items.length > 0;
  const found = isGhost ? -1 : items.findIndex((item) => item.food.id === picked);
  const selected = isGhost || !items.length ? -1 : found >= 0 ? found : items.length - 1;
  const dialFor = (item: ChatAskItem) => {
    const known = dials.current.get(item.food.id);
    if (known) return known;
    const dial = freezeDial(item);
    dials.current.set(item.food.id, dial);
    return dial;
  };

  // Alguém tocou em alimentos e depois contou mais pela conversa: é um prato só.
  const askId = saved?.message.id ?? null;
  const merging = useRef<string | null>(null);
  useEffect(() => {
    if (!askId || !draft || merging.current === askId) return;
    merging.current = askId;
    const before = draft.items;
    setDraft(null);
    void commit(
      (s) =>
        editAsk(s, askId, (current) =>
          current.kind === "refeicao"
            ? {
                ...current,
                items: [...before.filter((b) => current.items.every((i) => i.food.id !== b.food.id)), ...current.items].slice(
                  0,
                  CHAT_ASK_ITEMS_MAX,
                ),
              }
            : current,
        ),
      "",
    );
  }, [askId, draft, commit]);

  /** Guarda a lista nova onde ela mora: na pergunta da conversa ou no rascunho da mesa. */
  const put = (next: ChatAskItem[], to = category) => {
    setNote(null);
    if (ask) {
      const { id } = ask.message;
      if (!next.length) return void commit((s) => dropAsk(s, id), "");
      setTurning({ id, items: next });
      return void commit(
        (s) => editAsk(s, id, (current) => (current.kind === "refeicao" ? { ...current, items: next } : current)),
        "",
      ).then(() => setTurning(null));
    }
    setDraft(next.length ? { day: today, category: to, items: next } : null);
  };
  const add = (food: FoodItem, grams: number) => {
    // Tocar num alimento com o prato do plano à espera é dizer que foi outra coisa.
    const base = isGhost ? [] : items;
    if (base.length >= CHAT_ASK_ITEMS_MAX) return notify("O prato está cheio. Anote e comece outro.", "info");
    setPicked(food.id);
    if (base.some((item) => item.food.id === food.id)) return;
    put([...base, { food, grams }]);
  };
  const remove = (index: number) => {
    dials.current.delete(items[index]!.food.id);
    put(items.filter((_, i) => i !== index));
  };
  const select = (index: number) => {
    const { food } = items[index]!;
    setPicked(food.id);
    if (isGhost) put([...items]);
  };
  /** A porção em medidas da borda; `isHeld` enquanto o dedo não soltou. */
  const turn = (value: number, isHeld = false) => {
    const item = items[selected];
    if (!item) return;
    const grams = Math.max(1, Math.round(value * dialFor(item).gramsPer));
    const next = items.map((other, i) => (i === selected ? withGrams(other, grams) : other));
    if (ask && isHeld) setTurning({ id: ask.message.id, items: next });
    else put(next);
  };
  /** Soltou a borda: a correção vai para a pergunta. */
  const settle = () => {
    if (turning) put(turning.items);
  };
  const place = (next: readonly MealItem[], to: string) => {
    dials.current.clear();
    setPicked(null);
    setNote(null);
    setDraft({ day: today, category: to, items: next.slice(0, CHAT_ASK_ITEMS_MAX) });
  };
  const nextCategory = () => {
    const to = MEAL_CHOICES[(MEAL_CHOICES.indexOf(category) + 1) % MEAL_CHOICES.length]!;
    if (ask) {
      const { id } = ask.message;
      return void commit(
        (s) => editAsk(s, id, (current) => (current.kind === "refeicao" ? withCategory(current, to, s.profile!, ask.message) : current)),
        "",
      );
    }
    if (isOpen) setDraft({ day: today, category: to, items });
  };
  const clear = () => {
    dials.current.clear();
    setPicked(null);
    setTurning(null);
  };

  /** O "sim": grava e devolve se entrou no dia. */
  const keep = async (): Promise<boolean> => {
    if (!isOpen || isBusy) return false;
    setBusy(true);
    try {
      if (isGhost) return Boolean(await offer!.eat());
      if (ask) {
        const { id } = ask.message;
        const done: { message: ChatMessage | null } = { message: null };
        await commit((s) => {
          const ready = editAsk(s, id, (current) => (current.kind === "refeicao" ? { ...current, items } : current));
          const next = confirmAsk(ready, id, { now: new Date(), uid });
          done.message = next === ready ? null : (next.messages.find((m) => m.id === id) ?? null);
          return done.message ? next : s;
        }, "");
        if (!done.message) {
          notify("Não foi possível anotar. Abra a conversa e confira.", "warning");
          return false;
        }
        const index = (done.message.turn?.records?.length ?? 1) - 1;
        clear();
        notify("Anotado.", "success", {
          label: "Desfazer",
          onAction: () => void commit((s) => undoRecord(s, id, index, new Date()), "Registro desfeito."),
        });
        return true;
      }
      const time = localTime();
      const id = uid();
      const result = mealEntry({
        id,
        userId: state.userId,
        date: today,
        time: mealTimeTold(profile, category, { date: today, time }, today),
        category,
        items: items.map(({ food, grams }) => ({ food, grams })),
        now: new Date().toISOString(),
        today,
      });
      if (!result.success) {
        notify("Não foi possível anotar. Confira as porções.", "warning");
        return false;
      }
      const isSaved = await commit((s) => ({ ...s, diary: [...s.diary, result.entry] }), "Anotado.", {
        label: "Desfazer",
        onAction: () => void commit((s) => ({ ...s, diary: s.diary.filter((entry) => entry.id !== id) }), "Registro desfeito."),
      });
      if (isSaved) {
        clear();
        setDraft(null);
      }
      return isSaved;
    } finally {
      setBusy(false);
    }
  };
  /** O "não": limpa o prato. A oferta do plano não volta hoje. */
  const drop = () => {
    const wasGhost = isGhost;
    clear();
    if (ask) void commit((s) => dropAsk(s, ask.message.id), "");
    else if (draft) setDraft(null);
    else if (offerKey) {
      refused.add(offerKey);
      setRefusals((n) => n + 1);
    }
    setNote(wasGhost ? { key: `outra:${offerKey}`, text: "O que foi, então?" } : null);
  };

  const meal: MealAsk = useMemo(
    () => ({
      kind: "refeicao",
      status: "open",
      date: ask?.ask.date ?? today,
      time: ask?.ask.time ?? "12:00",
      category,
      items,
      missing: ask?.ask.missing ?? [],
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `items` é refeito a cada desenho; muda com estes
    [ask?.ask, draft, offer, isGhost, category, today],
  );
  const allergens = isOpen ? askAllergens(meal, profile.allergyDetails) : [];
  /** A frase do prato: sempre com o que está nele agora. */
  const question = !isOpen
    ? null
    : allergens.length
      ? `Tem ${joinNames(allergens)}, que está nas suas alergias. Comeu mesmo?`
      : isGhost
        ? null
        : askQuestion(meal, today);

  const setMode = (next: TableMode) => {
    setModeState(next);
    setNote(null);
  };
  return {
    mode,
    setMode,
    note,
    setNote,
    /** A pergunta da conversa que não é de refeição fica com o próprio cartão. */
    otherAsk: waiting && !saved ? waiting : null,
    isBusy,
    isOpen,
    isGhost,
    items,
    category,
    selected,
    dialOf: dialFor,
    question,
    questionKey: ask ? `prato:${ask.message.id}` : "prato:mesa",
    add,
    remove,
    select,
    turn,
    settle,
    place,
    nextCategory,
    keep,
    drop,
  };
}
export type OneTable = ReturnType<typeof useTable>;
