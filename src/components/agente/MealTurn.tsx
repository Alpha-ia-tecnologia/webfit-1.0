import { useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { consideredChips, mealPrep, optionsTitle, type ChatBlock, type MealOption } from "../../lib/agent-blocks";
import { useApp } from "../../lib/context";
import { localDate } from "../../lib/dates";
import { isCalmOn } from "../../lib/day";
import { dailyTargets, totalsFor, uid } from "../../lib/domain";
import { fmtNumber } from "../../lib/format";
import { tapFeedback } from "../../lib/haptics";
import {
  portionItems,
  portionLabel,
  turnAllergens,
  turnArts,
  turnFacts,
  turnLeft,
  turnLines,
  TURN_PORTION,
} from "../../lib/meal-turn";
import { saveMealFavorite } from "../../lib/meals";
import { plannedPreset, plateGroups, plateLabel, resolvePlanned, type ResolvedItem } from "../../lib/taco-match";
import { Dial } from "../Dial";
import { FoodArt } from "../FoodArt";
import { Phosphor } from "../icons";
import { usePlannedMealLog } from "../usePlannedMeal";
import { ConsideredChips } from "./ConsideredChips";
import "./MealTurn.css";

type OptionsBlock = Extract<ChatBlock, { tipo: "opcoes_refeicao" }>;

/** Um prato da roda: os alimentos desenhados e, no verso, o nome e quanto de cada um. */
function TurnPlate({
  option,
  resolved,
  meal,
  portion,
  sensitive,
  isSelected,
  isOpen,
  onTap,
  onKeyDown,
}: {
  option: MealOption;
  resolved: readonly ResolvedItem[];
  meal: string;
  portion: number;
  sensitive: boolean;
  isSelected: boolean;
  isOpen: boolean;
  onTap: () => void;
  onKeyDown: (event: KeyboardEvent) => void;
}) {
  const arts = turnArts(option, resolved, meal);
  const lines = turnLines(portionItems(resolved, portion), sensitive);
  const spoken = lines.map(({ name, amount }) => (amount ? `${name}, ${amount}` : name)).join("; ");
  return (
    <button
      type="button"
      className="turn-plate"
      data-arts={arts.length}
      aria-label={`${option.nome}: ${spoken}`}
      aria-current={isSelected || undefined}
      aria-expanded={isSelected ? isOpen : undefined}
      onClick={onTap}
      onKeyDown={onKeyDown}
    >
      {isOpen ? (
        <span className="turn-lines" aria-hidden="true">
          {lines.map(({ name, amount }) => (
            <span key={name}>
              <span>{name}</span> {amount}
            </span>
          ))}
        </span>
      ) : (
        <span className="turn-arts" style={{ "--grow": 0.72 + 0.28 * portion } as CSSProperties}>
          {arts.map((art) => (
            <FoodArt key={art} art={art} />
          ))}
        </span>
      )}
    </button>
  );
}

/**
 * As opções de refeição do agente num prato sobre o pano: passar para o lado troca a opção, girar a borda muda a
 * porção e tocar no prato vira para os alimentos e as quantidades. "Registrar" grava agora, com Desfazer; quando falta
 * um alimento na tabela ou há possível alérgeno, abre Registrar refeição para conferir. Números só da tabela de
 * alimentos; perfil sensível vê o prato, sem números nem anel.
 */
export function MealTurn({ block, sensitive }: { block: OptionsBlock; sensitive: boolean }) {
  const { state, commit, notify } = useApp();
  const log = usePlannedMealLog();
  const track = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);
  const [portion, setPortion] = useState(1);
  const [isOpen, setOpen] = useState(false);
  const [loggedId, setLoggedId] = useState<string | null>(null);
  const [isBusy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const profile = state.profile!;
  const today = localDate();
  const { hideCalories, allergyDetails } = profile;
  const plates = useMemo(
    () => block.opcoes.map((option) => resolvePlanned(option.itens, { allergyDetails })),
    [block.opcoes, allergyDetails],
  );
  const last = block.opcoes.length - 1;
  const at = Math.min(index, last);
  const option = block.opcoes[at]!;
  const resolved = plates[at]!;
  const items = portionItems(resolved, portion);
  const facts = turnFacts(resolved, portion, { sensitive, hideCalories });
  const allergens = turnAllergens(resolved);
  const groups = sensitive ? plateGroups(resolved) : [];
  const isLogged = loggedId !== null && state.diary.some((entry) => entry.id === loggedId);
  const goal = hideCalories || isCalmOn(profile, today) ? null : dailyTargets(state, today).calories;
  const left = goal ? goal - totalsFor(state.diary, today).calories : null;
  const rest = isLogged ? null : turnLeft(facts.kcal, left);
  const saveItems = plannedPreset(block.refeicao, resolvePlanned(items, { allergyDetails })).items;
  const approx = facts.isPartial ? "≈ " : "";

  const select = (next: number) => {
    if (next === at) return;
    tapFeedback();
    setIndex(next);
    setOpen(false);
    setLoggedId(null);
  };
  const goTo = (next: number) => {
    const slide = track.current?.children[Math.min(last, Math.max(0, next))] as HTMLElement | undefined;
    if (!slide || !track.current) return;
    const isStill = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    track.current.scrollTo({
      left: slide.offsetLeft + slide.offsetWidth / 2 - track.current.clientWidth / 2,
      behavior: isStill ? "auto" : "smooth",
    });
  };
  const onScroll = () => {
    const el = track.current;
    const slide = el?.firstElementChild as HTMLElement | null;
    if (el && slide) select(Math.min(last, Math.max(0, Math.round(el.scrollLeft / slide.offsetWidth))));
  };
  const onKeyDown = (event: KeyboardEvent) => {
    const step = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    goTo(at + step);
  };
  /** Um toque por vez: o segundo, no mesmo tique, não grava de novo. */
  const once = async (action: () => Promise<void>) => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    await action().finally(() => {
      busyRef.current = false;
      setBusy(false);
    });
  };
  const register = () => {
    if (isLogged) return;
    void once(async () =>
      setLoggedId(await log(block.refeicao, items, (time) => `Refeição registrada: ${block.refeicao}, hoje às ${time}.`)),
    );
  };
  const save = () =>
    once(async () => {
      const input = { id: uid(), name: option.nome, categoryTag: block.refeicao, items: saveItems };
      try {
        saveMealFavorite(state, input);
      } catch (error) {
        notify((error as Error).message, "warning");
        return;
      }
      await commit((s) => saveMealFavorite(s, input), "Salvo em Seus pratos.", {
        label: "Desfazer",
        onAction: () =>
          void commit(
            (s) => ({ ...s, savedMeals: s.savedMeals.filter((meal) => meal.id !== input.id) }),
            "Removido de Seus pratos.",
          ),
      });
    });

  return (
    <div className="meal-turn" role="group" aria-label={optionsTitle(block)} data-testid="meal-options">
      <ConsideredChips chips={consideredChips({ allergyDetails, kcalGoal: null })} />
      <div className="cloth turn-cloth">
        <div ref={track} className="turn-track" onScroll={onScroll}>
          {block.opcoes.map((item, i) => (
            <div key={`${item.nome}-${i}`} className="turn-slide">
              <TurnPlate
                option={item}
                resolved={plates[i]!}
                meal={block.refeicao}
                portion={portion}
                sensitive={sensitive}
                isSelected={i === at}
                isOpen={i === at && isOpen}
                onTap={() => (i === at ? setOpen(!isOpen) : goTo(i))}
                onKeyDown={onKeyDown}
              />
            </div>
          ))}
        </div>
        {!sensitive && (
          <Dial
            value={portion}
            {...TURN_PORTION}
            label={`Porção de ${option.nome}`}
            text={portionLabel(portion)}
            color="var(--wf-mesa-tomato)"
            onChange={setPortion}
          />
        )}
      </div>
      <p className="turn-name">
        {option.nome}
        {!sensitive && <span>{portionLabel(portion)}</span>}
      </p>
      <ul className="turn-facts" data-testid={facts.kcal !== null || facts.protein !== null ? "macro-estimate" : undefined}>
        {facts.kcal !== null && (
          <li>
            <span className="sr-only">Estimativa {facts.source}: </span>
            <Phosphor name="fireSimple" size={22} />
            {approx}
            {fmtNumber(facts.kcal)}
            <span className="sr-only"> kcal</span>
          </li>
        )}
        {facts.protein !== null && (
          <li>
            <Phosphor name="egg" size={22} />
            {approx}
            {fmtNumber(facts.protein)} g<span className="sr-only"> de proteína</span>
          </li>
        )}
        {groups.length > 0 && <li>{plateLabel(groups)}</li>}
        {option.minutos !== null && (
          <li>
            <span className="sr-only">Preparo de cerca de </span>
            <Phosphor name="timer" size={22} />
            {option.minutos} min
          </li>
        )}
        {rest && <li className="turn-left">{rest}</li>}
      </ul>
      {allergens.length > 0 && (
        <p className="turn-allergen">
          <Phosphor name="warning" size={22} />
          Possível alérgeno: {allergens.join(", ")}
        </p>
      )}
      <div className="turn-actions">
        <button
          type="button"
          className="btn"
          aria-label={`${isLogged ? "Registrado" : "Registrar"} ${mealPrep(block.refeicao)}: ${option.nome}`}
          aria-disabled={isLogged || undefined}
          disabled={isBusy}
          onClick={register}
        >
          {isLogged && <Phosphor name="check" size={22} />}
          {isLogged ? "Registrado" : "Registrar"}
        </button>
        {saveItems.length > 0 && (
          <button
            type="button"
            aria-label={`Salvar ${option.nome} em Seus pratos`}
            disabled={isBusy}
            onClick={() => void save()}
          >
            <Phosphor name="bookmarkSimple" size={24} />
          </button>
        )}
        {last > 0 && (
          <>
            <button type="button" aria-label="Prato anterior" disabled={at === 0} onClick={() => goTo(at - 1)}>
              <Phosphor name="caretLeft" size={24} />
            </button>
            <button type="button" aria-label="Próximo prato" disabled={at === last} onClick={() => goTo(at + 1)}>
              <Phosphor name="caretRight" size={24} />
            </button>
          </>
        )}
      </div>
    </div>
  );
}
