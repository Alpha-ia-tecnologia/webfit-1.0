import { Fragment, useMemo, type ReactNode } from "react";
import {
  layoutSections,
  renderBlock,
  SECTION_LABEL,
  suggestionEmoji,
  weekCardLayout,
  WEEK_TITLE_FALLBACK,
  type ChatBlock,
  type MealOption,
  type WeekCardView,
} from "../../lib/agent-blocks";
import { promptIcon } from "../../lib/agent-presentation";
import { useApp } from "../../lib/context";
import { localDate } from "../../lib/dates";
import { isCalmOn, isSensitive } from "../../lib/day";
import { artOfEmoji } from "../../lib/food-art";
import { maskStructured } from "../../lib/structured";
import type { ChatMessage } from "../../types";
import { FoodArt } from "../FoodArt";
import { Phosphor } from "../icons";
import { RichText } from "../RichText";
import { useBodyNumbersHidden } from "../useBodyNumbersHidden";
import { ActionCard, HabitChip } from "./ActionCard";
import { BlockChart } from "./BlockChart";
import { MealTurn } from "./MealTurn";
import { WeekBars } from "./WeekBars";
import "./ChatBlocks.css";

type Run =
  | { kind: "bubble"; key: number; blocks: ChatBlock[] }
  | { kind: "card"; key: number; block: ChatBlock };

/**
 * Texto e listas seguidos dividem um parágrafo (blocos crus: o RichText desenha a pílula das
 * calorias ocultas); cartões usam a cópia já mascarada, alinhada pelo índice.
 */
function groupBlocks(raw: readonly ChatBlock[], plain: readonly ChatBlock[]): Run[] {
  return raw.reduce<Run[]>((runs, block, index) => {
    if (block.tipo !== "texto" && block.tipo !== "lista")
      return [...runs, { kind: "card", key: index, block: plain[index] ?? block }];
    const last = runs[runs.length - 1];
    if (last?.kind === "bubble")
      return [...runs.slice(0, -1), { ...last, blocks: [...last.blocks, block] }];
    return [...runs, { kind: "bubble", key: index, blocks: [block] }];
  }, []);
}

/**
 * Resposta do agente desenhada por blocos (SIS-02). Os dados são mascarados uma vez na entrada
 * (hideCalories): rótulos, nomes acessíveis e avisos derivados já nascem sem calorias. Com o
 * resumo da semana, o texto curto vira o título do cartão e os combinados e sugestões viram os
 * chips dele. Sem blocos válidos para este perfil, o texto de sempre.
 */
export function ChatBlocks({
  message,
  isLatest,
  onSuggestion,
  footer,
}: {
  message: ChatMessage;
  isLatest: boolean;
  onSuggestion: (text: string) => void;
  /** Linha de revisão e avisos, entre os blocos e as respostas rápidas. */
  footer?: ReactNode;
}) {
  const { state } = useApp();
  const profile = state.profile!;
  const sensitive = isSensitive(profile);
  const hide = profile.hideCalories;
  const allergyDetails = profile.allergyDetails;
  const layout = useMemo(
    () => weekCardLayout(layoutSections(message.blocks ?? [], { sensitive, allergyDetails })),
    [message.blocks, sensitive, allergyDetails],
  );
  const hideBody = useBodyNumbersHidden();
  const plain = useMemo(
    () => maskStructured(layout, hide, { plain: true, hideBodyNumbers: hideBody }),
    [layout, hide, hideBody],
  );
  const endDate = localDate(new Date(message.timestamp));
  // O que o agente disse antes da semana: as barras abrem no assunto que ele citou.
  const said = plain.sections[plain.week?.section ?? -1]?.blocos.find((b) => b.tipo === "texto")?.texto ?? null;
  const options = plain.sections.flatMap((s) =>
    s.blocos.flatMap((b) => (b.tipo === "opcoes_refeicao" ? b.opcoes : [])),
  );
  if (!layout.sections.length)
    return (
      <>
        <div className="chat-bubble">
          <RichText text={message.text} hideCalories={hide} />
        </div>
        {footer}
      </>
    );
  const renderCard = (block: ChatBlock, week: WeekCardView | null) => {
    switch (block.tipo) {
      case "opcoes_refeicao":
        return <MealTurn block={block} sensitive={sensitive} />;
      case "grafico":
        if (block.metrica !== "semana_7d") return <BlockChart metric={block.metrica} />;
        return week ? <WeekAnswer week={week} said={said} endDate={endDate} onSuggestion={onSuggestion} /> : null;
      case "acao":
        return <ActionCard block={block} sensitive={sensitive} />;
      default:
        return null;
    }
  };
  return (
    <>
      {layout.sections.map((section, index) => {
        const isWeek = plain.week?.section === index;
        return (
          <section key={index} className="chat-section">
            {section.papel && !isWeek && (
              <h3 className="chat-section-label">{SECTION_LABEL[section.papel]}</h3>
            )}
            {groupBlocks(section.blocos, plain.sections[index]?.blocos ?? section.blocos).map(
              (run) =>
                run.kind === "bubble" ? (
                  <div key={run.key} className="chat-bubble">
                    <RichText
                      text={run.blocks.map(renderBlock).join("\n\n")}
                      hideCalories={hide}
                    />
                  </div>
                ) : (
                  <Fragment key={run.key}>
                    {renderCard(run.block, isWeek ? plain.week : null)}
                  </Fragment>
                ),
            )}
          </section>
        );
      })}
      {footer}
      {isLatest && (
        <QuickReplies suggestions={plain.suggestions} options={options} onSuggestion={onSuggestion} />
      )}
    </>
  );
}

/**
 * A semana respondida em barras: o texto curto do agente é o título (sem ele, o parágrafo de cima já diz) e os
 * combinados e perguntas propostos viram os toques de baixo.
 */
function WeekAnswer({
  week,
  said,
  endDate,
  onSuggestion,
}: {
  week: WeekCardView;
  said: string | null;
  endDate: string;
  onSuggestion: (text: string) => void;
}) {
  const { state } = useApp();
  const calm = !state.profile || isCalmOn(state.profile, localDate());
  const hasChips = !calm && week.habits.length + week.suggestions.length > 0;
  return (
    <>
      <WeekBars title={week.title} isTitleHidden={week.title === WEEK_TITLE_FALLBACK && said !== null} said={said} endDate={endDate} />
      {hasChips && (
        <div className="prompt-pills chat-suggestions" role="group" aria-label="Próximos passos da semana">
          {week.habits.map((habit) => (
            <HabitChip key={habit.titulo} block={habit} />
          ))}
          {week.suggestions.map((text) => (
            <PromptPill key={text} text={text} onPick={onSuggestion} />
          ))}
        </div>
      )}
    </>
  );
}

/** Pergunta pronta: o desenho do alimento citado ou o ícone do assunto, e o texto que será enviado. */
function PromptPill({
  text,
  emoji = null,
  onPick,
}: {
  text: string;
  emoji?: string | null;
  onPick: (text: string) => void;
}) {
  const art = emoji ? artOfEmoji(emoji) : null;
  return (
    <button type="button" className="prompt-pill" onClick={() => onPick(text)}>
      {art ? <FoodArt art={art} /> : <Phosphor name={promptIcon(text)} size={22} />}
      {text}
    </button>
  );
}

/**
 * Respostas rápidas no fim da última resposta (blocos e cartão-relatório): uma fila que rola, com o
 * emoji da opção ou do alimento citado. Nada quando não há sugestões.
 */
export function QuickReplies({
  suggestions,
  options,
  onSuggestion,
}: {
  suggestions: readonly string[];
  options: readonly MealOption[];
  onSuggestion: (text: string) => void;
}) {
  if (!suggestions.length) return null;
  return (
    <div className="prompt-pills chat-suggestions" role="group" aria-label="Sugestões do agente">
      {suggestions.map((suggestion) => (
        <PromptPill
          key={suggestion}
          text={suggestion}
          emoji={suggestionEmoji(suggestion, options)}
          onPick={onSuggestion}
        />
      ))}
    </div>
  );
}
