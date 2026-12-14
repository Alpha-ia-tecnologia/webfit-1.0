import { Fragment, useMemo, type ReactNode } from "react";
import { View } from "react-native";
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
} from "@shared/lib/agent-blocks";
import { promptIcon } from "@shared/lib/agent-presentation";
import { isCalmOn, isSensitive } from "@shared/lib/day";
import { localDate } from "@shared/lib/domain";
import { artOfEmoji } from "@shared/lib/food-art";
import { bodyNumbers } from "@shared/lib/space";
import { maskStructured } from "@shared/lib/structured";
import type { ChatMessage } from "@shared/types";
import { AppText, RichText } from "@/components/ui";
import { useApp } from "@/state/app-context";
import { makeStyles, useThemeColors } from "@/theme/theme";
import { fontSize } from "@/theme/tokens";
import { ActionCard, HabitChip } from "./action-card";
import { BlockChart } from "./block-chart";
import { MealTurn } from "./meal-turn";
import { PromptPill, PromptPills } from "./prompt-pill";
import { WeekBars } from "./week-bars";

const PAGE_PADDING = 16;

type Run = { kind: "text"; key: number; blocks: ChatBlock[] } | { kind: "card"; key: number; block: ChatBlock };

/** Texto e listas seguidos dividem um parágrafo (blocos crus: o RichText desenha a pílula das calorias ocultas); cartões usam a cópia já mascarada. */
function groupBlocks(raw: readonly ChatBlock[], plain: readonly ChatBlock[]): Run[] {
  return raw.reduce<Run[]>((runs, block, index) => {
    if (block.tipo !== "texto" && block.tipo !== "lista") return [...runs, { kind: "card", key: index, block: plain[index] ?? block }];
    const last = runs[runs.length - 1];
    if (last?.kind === "text") return [...runs.slice(0, -1), { ...last, blocks: [...last.blocks, block] }];
    return [...runs, { kind: "text", key: index, blocks: [block] }];
  }, []);
}

/**
 * Resposta do agente desenhada por blocos (ChatBlocks do web, SIS-02, conceito 05). Os dados são mascarados uma vez na
 * entrada (hideCalories): rótulos, nomes acessíveis e avisos derivados já nascem sem calorias. Com o resumo da semana, o
 * texto curto vira o título das barras e os combinados e sugestões viram as pílulas delas. Sem blocos válidos para este
 * perfil, o texto de sempre (`fallback`).
 */
export function ChatBlocks({
  message,
  isLatest,
  onSuggestion,
  footer,
  fallback,
}: {
  message: ChatMessage;
  isLatest: boolean;
  onSuggestion: (text: string) => void;
  /** Linha de revisão e avisos, entre os blocos e as respostas rápidas. */
  footer?: ReactNode;
  /** O texto de sempre, quando nenhum bloco pode ser desenhado. */
  fallback: ReactNode;
}) {
  const styles = useStyles();
  const colors = useThemeColors();
  const { state } = useApp();
  const profile = state.profile;
  const sensitive = profile ? isSensitive(profile) : false;
  const hide = profile?.hideCalories ?? false;
  const allergyDetails = profile?.allergyDetails ?? "";
  // Números do corpo ocultos: também nas respostas salvas antes da preferência.
  const hideBody = profile ? bodyNumbers(profile, localDate()) === "hidden" : false;
  const layout = useMemo(
    () => weekCardLayout(layoutSections(message.blocks ?? [], { sensitive, allergyDetails })),
    [message.blocks, sensitive, allergyDetails],
  );
  const plain = useMemo(() => maskStructured(layout, hide, { plain: true, hideBodyNumbers: hideBody }), [layout, hide, hideBody]);
  const endDate = localDate(new Date(message.timestamp));
  // O que o agente disse antes da semana: as barras abrem no assunto que ele citou.
  const said = plain.sections[plain.week?.section ?? -1]?.blocos.find((b) => b.tipo === "texto")?.texto ?? null;
  const options = plain.sections.flatMap((s) => s.blocos.flatMap((b) => (b.tipo === "opcoes_refeicao" ? b.opcoes : [])));
  if (!layout.sections.length)
    return (
      <>
        {fallback}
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
          <View key={`${index}-${section.papel ?? "geral"}`} style={styles.section}>
            {section.papel && !isWeek ? (
              <AppText size={fontSize.md} color={colors.muted} accessibilityRole="header">
                {SECTION_LABEL[section.papel]}
              </AppText>
            ) : null}
            {groupBlocks(section.blocos, plain.sections[index]?.blocos ?? section.blocos).map((run) =>
              run.kind === "text" ? (
                <RichText
                  key={run.key}
                  text={run.blocks.map(renderBlock).join("\n\n")}
                  hideCalories={hide}
                  hideBodyNumbers={hideBody}
                  size={fontSize.md}
                />
              ) : (
                <Fragment key={run.key}>{renderCard(run.block, isWeek ? plain.week : null)}</Fragment>
              ),
            )}
          </View>
        );
      })}
      {footer}
      {isLatest ? <QuickReplies suggestions={plain.suggestions} options={options} onSuggestion={onSuggestion} /> : null}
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
  const isCalm = !state.profile || isCalmOn(state.profile, localDate());
  return (
    <>
      <WeekBars title={week.title} isTitleHidden={week.title === WEEK_TITLE_FALLBACK && said !== null} said={said} endDate={endDate} />
      {!isCalm && week.habits.length + week.suggestions.length > 0 && (
        <PromptPills label="Próximos passos da semana" inset={PAGE_PADDING}>
          {week.habits.map((habit) => (
            <HabitChip key={habit.titulo} block={habit} />
          ))}
          {week.suggestions.map((text) => (
            <PromptPill key={text} text={text} icon={promptIcon(text)} onPress={() => onSuggestion(text)} />
          ))}
        </PromptPills>
      )}
    </>
  );
}

/**
 * Respostas rápidas no fim da última resposta (blocos e cartão-relatório): uma fila que rola até a borda da tela, com
 * o desenho do alimento citado ou o ícone do assunto. Nada quando não há sugestões.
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
    <PromptPills label="Sugestões do agente" inset={PAGE_PADDING}>
      {suggestions.map((text) => {
        const emoji = suggestionEmoji(text, options);
        return <PromptPill key={text} text={text} icon={promptIcon(text)} art={emoji ? artOfEmoji(emoji) : null} onPress={() => onSuggestion(text)} />;
      })}
    </PromptPills>
  );
}

const useStyles = makeStyles(() => ({
  section: { gap: 12, minWidth: 0 },
}));
