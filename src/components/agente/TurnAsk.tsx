import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import {
  askAllergens,
  askArts,
  askDial,
  askIsAllergy,
  askPortion,
  askProtein,
  confirmAsk,
  dropAsk,
  editAsk,
  withCategory,
  type MealAsk,
} from "../../lib/chat-ask";
import { foodChoices, swapFood } from "../../lib/chat-foods";
import { askItemName, plateArtSize, withGrams } from "../../lib/chat-view";
import { useApp } from "../../lib/context";
import { isSensitive } from "../../lib/day";
import { uid } from "../../lib/domain";
import { foodArt } from "../../lib/food-art";
import { fmtKg, fmtMl, fmtNumber } from "../../lib/format";
import { tapFeedback } from "../../lib/haptics";
import { mealChoices } from "../../lib/meals";
import type { ChatAsk, ChatAskItem, ChatMessage } from "../../types";
import { Dial } from "../Dial";
import { FoodArt } from "../FoodArt";
import { Phosphor } from "../icons";
import { useBodyNumbersHidden } from "../useBodyNumbersHidden";
import "./MealTurn.css";
import "./TurnAsk.css";

const SAVE_AFTER_MS = 500;
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/** A correção aparece na hora e é gravada quando a mão para: girar a porção não grava a cada passo. */
function useAskDraft(message: ChatMessage, saved: ChatAsk) {
  const { commit } = useApp();
  const [draft, setDraft] = useState<ChatAsk | null>(null);
  const pending = useRef<ChatAsk | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const { id } = message;
  const save = useCallback(async () => {
    clearTimeout(timer.current);
    const next = pending.current;
    if (!next) return;
    pending.current = null;
    await commit((s) => editAsk(s, id, () => next), "");
    if (!pending.current) setDraft(null);
  }, [commit, id]);
  const latest = useRef(save);
  useEffect(() => {
    latest.current = save;
  }, [save]);
  useEffect(() => () => void latest.current(), []);
  const edit = (next: ChatAsk) => {
    pending.current = next;
    setDraft(next);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => void latest.current(), SAVE_AFTER_MS);
  };
  return { ask: draft ?? saved, edit, save };
}

/** A borda do prato muda a porção do alimento escolhido, na medida de casa dele. Os limites saem da porção de antes. */
function PortionRing({ item, name, onChange }: { item: ChatAskItem; name: string; onChange: (grams: number) => void }) {
  const [{ gramsPer, min, max, step }] = useState(() => askDial(item));
  return (
    <Dial
      value={clamp(Math.round(item.grams / gramsPer / step) * step, min, max)}
      min={min}
      max={max}
      step={step}
      label={`Porção de ${name}`}
      text={askPortion(item)}
      color="var(--wf-mesa-tomato)"
      onChange={(next) => onChange(Math.round(next * gramsPer * 10) / 10)}
    />
  );
}

function MealAskCard({
  ask,
  message,
  onEdit,
}: {
  ask: MealAsk;
  message: ChatMessage;
  onEdit: (ask: MealAsk) => void;
}) {
  const { state } = useApp();
  const profile = state.profile!;
  const sensitive = isSensitive(profile);
  // Começa pelo alimento cuja porção a pessoa não disse: é o que mais vale conferir.
  const [picked, setPicked] = useState(() => Math.max(0, ask.items.findIndex((item) => item.isGuess)));
  const [panel, setPanel] = useState<"food" | "meal" | null>(null);
  const at = Math.min(picked, ask.items.length - 1);
  const item = ask.items[at]!;
  const name = askItemName(item);
  const arts = askArts(ask);
  const choices = useMemo(() => foodChoices(item, state.foods), [item, state.foods]);
  const protein = askProtein(ask, profile);
  const allergens = askAllergens(ask, profile.allergyDetails);
  const isMany = ask.items.length > 1;

  const setItem = (next: ChatAskItem) =>
    onEdit({ ...ask, items: ask.items.map((other, i) => (i === at ? next : other)) });
  const removeItem = () => {
    setPanel(null);
    setPicked(0);
    onEdit({ ...ask, items: ask.items.filter((_, i) => i !== at) });
  };
  const toggle = (next: "food" | "meal") => setPanel((open) => (open === next ? null : next));

  return (
    <>
      <div className="cloth turn-cloth ask-cloth">
        <div
          className="turn-plate ask-plate"
          role="group"
          aria-label="No prato"
          style={{ "--art": `${plateArtSize(ask.items.length)}px` } as CSSProperties}
        >
          {ask.items.map((food, i) => (
            <button
              key={`${food.food.id}-${i}`}
              type="button"
              className="ask-food"
              aria-pressed={i === at}
              aria-label={`${askItemName(food)}, ${askPortion(food)}`}
              onClick={() => {
                tapFeedback();
                setPicked(i);
                setPanel(null);
              }}
            >
              <FoodArt art={arts[i]!} />
            </button>
          ))}
        </div>
        {!sensitive && (
          <PortionRing
            key={`${at}:${item.food.id}`}
            item={item}
            name={name}
            onChange={(grams) => setItem(withGrams(item, grams))}
          />
        )}
      </div>
      <div className="ask-line">
        {choices.length > 1 ? (
          <button type="button" className="ask-name" aria-expanded={panel === "food"} onClick={() => toggle("food")}>
            {name}
            <Phosphor name={panel === "food" ? "caretUp" : "caretDown"} size={20} />
          </button>
        ) : (
          <span className="ask-name">{name}</span>
        )}
        <span className="ask-portion">{askPortion(item)}</span>
        {isMany && (
          <button type="button" className="ask-remove" aria-label={`Tirar ${name}`} onClick={removeItem}>
            <Phosphor name="trash" size={22} />
          </button>
        )}
      </div>
      {panel === "food" && (
        <div className="ask-choices" role="group" aria-label={`Trocar ${name}`}>
          {choices.map((food) => {
            const art = foodArt(food);
            return (
              <button
                key={food.id}
                type="button"
                className="prompt-pill"
                aria-pressed={food.id === item.food.id}
                onClick={() => {
                  setItem(swapFood(item, food));
                  setPanel(null);
                }}
              >
                {art && <FoodArt art={art} />}
                {askItemName({ food })}
              </button>
            );
          })}
        </div>
      )}
      <div className="ask-line">
        <button type="button" className="table-pill" aria-expanded={panel === "meal"} onClick={() => toggle("meal")}>
          <Phosphor name="clock" size={22} />
          {ask.category}, {ask.time}
          <Phosphor name={panel === "meal" ? "caretUp" : "caretDown"} size={18} />
        </button>
        {protein !== null && protein > 0 && (
          <span className="ask-protein">
            <Phosphor name="egg" size={22} />
            {fmtNumber(protein)} g<span className="sr-only"> de proteína</span>
          </span>
        )}
      </div>
      {panel === "meal" && (
        <div className="ask-choices" role="group" aria-label="Qual refeição">
          {mealChoices(ask.category).map((category) => (
            <button
              key={category}
              type="button"
              className="prompt-pill"
              aria-pressed={category === ask.category}
              onClick={() => {
                onEdit(withCategory(ask, category, profile, message));
                setPanel(null);
              }}
            >
              {category}
            </button>
          ))}
        </div>
      )}
      {allergens.length > 0 && (
        <p className="turn-allergen">
          <Phosphor name="warning" size={22} />
          Possível alérgeno: {allergens.join(", ")}
        </p>
      )}
    </>
  );
}

/** Um número com menos e mais ao lado: o peso de 0,1 em 0,1 kg, a água de 50 em 50 ml. */
function NumberAsk({ label, text, onStep }: { label: string; text: string; onStep: (direction: -1 | 1) => void }) {
  return (
    <div className="ask-number" role="group" aria-label={label}>
      <button type="button" aria-label="Diminuir" onClick={() => onStep(-1)}>
        <Phosphor name="minus" size={24} />
      </button>
      <strong aria-live="polite">{text}</strong>
      <button type="button" aria-label="Aumentar" onClick={() => onStep(1)}>
        <Phosphor name="plus" size={24} />
      </button>
    </div>
  );
}

const WATER_STEP_ML = 50;

/**
 * A pergunta que espera o "sim", sem prazo: o prato desenhado, o peso ou a água, com a correção feita ali mesmo.
 * "Anotar" grava com a data e a hora em que a pessoa contou; "Não é isso" fecha sem gravar.
 */
export function TurnAsk({ message, ask: saved, onDone }: { message: ChatMessage; ask: ChatAsk; onDone: () => void }) {
  const { commit, notify } = useApp();
  const { ask, edit, save } = useAskDraft(message, saved);
  const hideBody = useBodyNumbersHidden();
  const [isBusy, setBusy] = useState(false);
  const { id } = message;

  const answer = async (change: Parameters<typeof commit>[0]) => {
    if (isBusy) return;
    setBusy(true);
    await save();
    let isDone = false;
    const isSaved = await commit((s) => {
      const next = change(s);
      isDone = next !== s;
      return next;
    }, "");
    setBusy(false);
    if (isSaved && isDone) onDone();
    else if (isSaved) notify("Não foi possível anotar. Confira os números.", "warning");
  };
  const confirm = () => void answer((s) => confirmAsk(s, id, { now: new Date(), uid }));
  const drop = () => void answer((s) => dropAsk(s, id));

  if (ask.kind === "gosto")
    return (
      <div className="turn-actions ask-either">
        <button type="button" className="btn-secondary" disabled={isBusy} onClick={confirm}>
          É só gosto
        </button>
        <button type="button" className="btn-secondary" disabled={isBusy} onClick={() => void answer((s) => askIsAllergy(s, id))}>
          É alergia
        </button>
      </div>
    );
  return (
    <div className="turn-ask">
      {ask.kind === "refeicao" && <MealAskCard ask={ask} message={message} onEdit={edit} />}
      {ask.kind === "agua" && (
        <NumberAsk
          label="Água"
          text={fmtMl(ask.ml)}
          onStep={(direction) => edit({ ...ask, ml: clamp(ask.ml + direction * WATER_STEP_ML, WATER_STEP_ML, 5000) })}
        />
      )}
      {ask.kind === "medida" && !hideBody && (
        <NumberAsk
          label="Peso"
          text={fmtKg(ask.weight)}
          onStep={(direction) => edit({ ...ask, weight: clamp(Math.round((ask.weight + direction * 0.1) * 10) / 10, 20, 350) })}
        />
      )}
      <div className="turn-actions">
        <button type="button" className="btn" disabled={isBusy} onClick={confirm}>
          Anotar
        </button>
        <button type="button" aria-label="Não é isso" disabled={isBusy} onClick={drop}>
          <Phosphor name="x" size={24} />
        </button>
      </div>
    </div>
  );
}
