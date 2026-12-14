import { useMemo, useState, type ReactNode } from "react";
import { useApp } from "../../lib/context";
import { dayNumber, WEEKDAYS } from "../../lib/dates";
import {
  barAt,
  barStage,
  CALENDAR_HEAD,
  cellAt,
  cellStage,
  clampGoal,
  firstGoal,
  GOAL_PX_PER_KG,
  GOAL_STEP_KG,
  goalRange,
  goalWindow,
  STAGE,
  STAGE_PAD,
  STAGE_RANGES,
  stageAverage,
  stageCells,
  stageNumber,
  stageReadout,
  stageScale,
  stageSlots,
  stageTrend,
  stageValues,
  weightDateAt,
  weightDays,
  weightReadout,
  weightStage,
  withTargetWeight,
  type DoseAt,
  type StageMark,
  type StageMetric,
  type StageRange,
  type StageReadout,
  type StageSlot,
} from "../../lib/evolution-stage";
import { shiftDate } from "../../lib/domain";
import { fmtKg, plural } from "../../lib/format";
import { tapFeedback } from "../../lib/haptics";
import { dragProps, sliderKeys } from "../drag";
import { MoodFace } from "../hoje/MoodFace";
import { Phosphor } from "../icons";
import { useWidth } from "../useWidth";
import "./Stage.css";

const HEIGHT = 266;
/** O prazo fica entre a última aplicação, na mesma altura, e a alça da meta. */
const ETA_RIGHT = { wide: 108, narrow: 88 } as const;
const ETA_GAP = 40;
const NARROW_BELOW = 360;
/** Iniciais de segunda a domingo, em cima do calendário. */
const WEEK_INITIALS = [...WEEKDAYS.slice(1), WEEKDAYS[0]].map((day) => day.short);

export interface StageChoice {
  metric: StageMetric;
  range: StageRange;
  isCalendar: boolean;
  /** Dia escolhido; numa barra de semana, o último dela, com o primeiro em `from`. */
  date: string;
  from: string;
}

/** O número grande, o dia e o que ele quer dizer. */
function Readout({ read, onHow }: { read: StageReadout; onHow: () => void }) {
  return (
    <div className="stage-read">
      <strong aria-hidden="true">
        {read.isEstimate && <small>≈</small>}
        {read.value}
      </strong>
      <span aria-hidden="true">{read.unit}</span>
      <button type="button" aria-label="Como calculamos" aria-haspopup="dialog" onClick={onHow}>
        <Phosphor name="info" size={20} />
      </button>
      <span className="stage-read-day" aria-hidden="true">
        {read.when}
        {read.note && (
          <em>
            {read.mood !== null && <MoodFace rating={read.mood} size={22} />}
            {read.note.icon && <Phosphor name={read.note.icon} size={22} />}
            {read.note.text}
          </em>
        )}
      </span>
    </div>
  );
}

function Marks({ marks, selected }: { marks: readonly StageMark[]; selected: string | null }) {
  return marks.map((mark) => (
    <i
      key={mark.key}
      className={`stage-mark is-${mark.shape}${mark.key === selected ? " is-on" : ""}`}
      style={{
        transform: `translate(${mark.x}px, ${mark.y}px)`,
        width: mark.width,
        height: mark.height,
        borderRadius: mark.radius,
        opacity: mark.opacity,
      }}
    />
  ));
}

/** A linha da meta: arrastar (ou usar as setas) muda o peso desejado; nada é salvo antes da confirmação. */
function GoalHandle({
  kg,
  y,
  range,
  spoken,
  onChange,
}: {
  kg: number;
  y: number;
  range: { min: number; max: number };
  spoken: string;
  onChange: (kg: number) => void;
}) {
  const [from, setFrom] = useState({ y: 0, kg });
  const put = (value: number) => {
    const next = clampGoal(value, range);
    if (next !== kg) onChange(next);
  };
  return (
    <div
      className="stage-goal"
      style={{ top: y }}
      role="slider"
      tabIndex={0}
      aria-label="Meta de peso"
      aria-orientation="vertical"
      aria-valuemin={range.min}
      aria-valuemax={range.max}
      aria-valuenow={kg}
      aria-valuetext={spoken}
      {...dragProps({
        onStart: (e) => setFrom({ y: e.clientY, kg }),
        onMove: (e) => {
          if (e.type === "pointermove") put(from.kg - (e.clientY - from.y) / GOAL_PX_PER_KG);
        },
      })}
      onKeyDown={sliderKeys((steps) => put(Number.isFinite(steps) ? kg + steps * GOAL_STEP_KG : steps > 0 ? range.max : range.min))}
    >
      <span>
        {stageNumber("weight", kg)}
        <svg width="12" height="20" viewBox="0 0 12 20" aria-hidden="true">
          <path d="M2 7l4-4 4 4M2 13l4 4 4-4" />
        </svg>
      </span>
    </div>
  );
}

/**
 * O palco da Evolução: os assuntos em ícones, o número do dia, o gráfico que segue o dedo e os períodos. As mesmas
 * marcas viram barras, pesagens ou um calendário de 4 semanas. Na curva do peso, a meta é uma linha que se arrasta e
 * mostra, em meses, quando chegaria. Perfil calmo não vê meta, variação, dose nem proteína (evolution-stage.ts).
 */
export function EvolStage({
  choice,
  metrics,
  onChange,
  today,
  calm,
  hidden,
  doses,
  doseAt,
  hiddenWeight,
  onWeighIns,
  onHow,
}: {
  choice: StageChoice;
  metrics: readonly StageMetric[];
  onChange: (patch: Partial<StageChoice>) => void;
  today: string;
  calm: boolean;
  /** "Ocultar números do corpo": o peso mostra `hiddenWeight` no lugar da curva. */
  hidden: boolean;
  doses: readonly string[];
  doseAt: DoseAt;
  hiddenWeight: ReactNode;
  onWeighIns: () => void;
  onHow: () => void;
}) {
  const { state, commit } = useApp();
  const profile = state.profile!;
  const { metric, range, isCalendar } = choice;
  const [chart, width] = useWidth<HTMLDivElement>();
  const points = useMemo(() => stageTrend(state), [state]);
  const values = useMemo(
    () => (metric === "weight" ? new Map(points.map((p) => [p.date, p.weight])) : stageValues(state, metric)),
    [state, metric, points],
  );
  const spec = STAGE[metric];
  const isWeight = metric === "weight";
  const isHiddenWeight = isWeight && hidden;
  const isCurve = isWeight && !isCalendar;

  // Meta em rascunho: existe só entre o primeiro arraste e a confirmação.
  const bounds = goalRange(profile, today);
  const savedGoal = bounds ? (profile.targetWeight ?? null) : null;
  const [draft, setDraft] = useState<number | null>(null);
  const goal = draft ?? savedGoal;
  const isGoalChanged = draft !== null && draft !== savedGoal;
  const eta = goal === null ? null : goalWindow(profile, goal, today);

  const slots = useMemo(() => stageSlots(values, range, today), [values, range, today]);
  const cells = useMemo(() => stageCells(state, values, today), [state, values, today]);
  const span = weightDays(points, range, today);
  const scale = stageScale(state, metric, today, today);

  // O dia guardado pode estar fora do período novo: mostra o mais perto, sem trocar a escolha.
  const inCells = Math.max(0, cells.findIndex((c) => c.date >= choice.date && !c.isFuture));
  const inSlots = slots.findIndex((s) => choice.date <= s.to);
  const slotIndex = inSlots < 0 ? slots.length - 1 : inSlots;
  const date = isCalendar ? cells[inCells]!.date : isWeight ? (choice.date < span.start ? span.start : choice.date) : slots[slotIndex]!.to;
  const slot: StageSlot = isCalendar ? { from: date, to: date, value: values.get(date) ?? null } : slots[slotIndex]!;
  const read = isWeight
    ? weightReadout({ points, date, today, calm, doseAt })
    : stageReadout({ state, metric, slot, today });

  const curve = isCurve
    ? weightStage({ points, start: span.start, days: span.days, date, goal, eta, doses, width, height: HEIGHT })
    : null;
  const bars = !isWeight && !isCalendar ? barStage({ slots, scale, width, height: HEIGHT, selected: slotIndex }) : null;
  const marks = curve?.marks ?? bars?.marks ?? cellStage({ cells, scale, width, height: HEIGHT });

  const pick = (next: string) => {
    if (next === choice.date) return;
    tapFeedback();
    const from = isWeight || isCalendar ? next : (slots.find((s) => s.to === next)?.from ?? next);
    onChange({ date: next, from });
  };
  const at = (x: number, y: number) => {
    if (isCalendar) return cells[cellAt(x, y, width, HEIGHT, cells)]!.date;
    if (isWeight) return weightDateAt(x, width, span.start, span.days, goal !== null);
    return slots[barAt(x, width, slots.length)]!.to;
  };
  const step = (steps: number) => {
    const dates = isCalendar
      ? cells.filter((c) => !c.isFuture).map((c) => c.date)
      : isWeight
        ? Array.from({ length: span.days }, (_, i) => shiftDate(span.start, i))
        : slots.map((s) => s.to);
    const index = Math.min(dates.length - 1, Math.max(0, dates.indexOf(date) + steps));
    pick(dates[index]!);
  };
  const saveGoal = async () => {
    if (draft === null) return;
    const before = { profile: state.profile, goalHistory: state.goalHistory, draft: state.draft };
    const saved = await commit((s) => withTargetWeight(s, draft, today), `Meta: ${fmtKg(draft)}`, {
      label: "Desfazer",
      onAction: () => void commit((s) => ({ ...s, ...before })),
    });
    if (saved) setDraft(null);
  };

  const recorded = isCalendar ? cells.filter((c) => c.value !== null).length : 0;
  const elapsed = cells.filter((c) => !c.isFuture).length;
  const mean = stageAverage(slots);
  const count = values.size;
  const aside = isGoalChanged ? (
    <button type="button" className="stage-save" aria-label={`Salvar meta de ${stageNumber("weight", draft)} kg`} onClick={() => void saveGoal()}>
      <Phosphor name="check" size={20} />
      {stageNumber("weight", draft)} kg
    </button>
  ) : isCalendar ? (
    <span className="stage-aside">
      {recorded}/{elapsed}
      <span className="sr-only"> dias com registro</span>
    </span>
  ) : isWeight ? (
    <>
      {goal === null && bounds && (
        <button type="button" className="stage-tool" aria-label="Definir meta de peso" onClick={() => setDraft(firstGoal(profile, bounds))}>
          <Phosphor name="flag" size={22} />
        </button>
      )}
      <button type="button" className="stage-tool" aria-haspopup="dialog" aria-label={plural(count, "pesagem", "pesagens")} onClick={onWeighIns}>
        <Phosphor name="scales" size={22} />
        {count}
      </button>
    </>
  ) : mean !== null ? (
    <span className="stage-aside">média {stageNumber(metric, mean)}</span>
  ) : null;

  return (
    <section className="stage" data-metric={metric} aria-label={spec.title}>
      <div className="stage-metrics" role="group" aria-label="O que mostrar">
        {metrics.map((key) => (
          <button
            key={key}
            type="button"
            aria-pressed={key === metric}
            aria-label={STAGE[key].title}
            onClick={() => {
              setDraft(null);
              onChange({ metric: key, from: choice.date });
            }}
          >
            <Phosphor name={STAGE[key].icon} size={28} weight="light" />
          </button>
        ))}
      </div>
      {isHiddenWeight ? (
        hiddenWeight
      ) : (
        <>
          {read && <Readout read={read} onHow={onHow} />}
          <div
            ref={chart}
            className="stage-chart"
            style={{ height: HEIGHT }}
            role="slider"
            tabIndex={0}
            aria-label={`${spec.title}: escolha o dia`}
            aria-valuemin={1}
            aria-valuemax={isCalendar ? elapsed : isWeight ? span.days : slots.length}
            aria-valuenow={1 + (isCalendar ? inCells : isWeight ? dayNumber(date) - dayNumber(span.start) : slotIndex)}
            aria-valuetext={read?.spoken}
            onKeyDown={sliderKeys(step)}
            {...dragProps({
              onMove: (e) => {
                const box = e.currentTarget.getBoundingClientRect();
                pick(at(e.clientX - box.left, e.clientY - box.top));
              },
            })}
          >
            <svg className="stage-lines" width={width} height={HEIGHT} aria-hidden="true">
              {curve && (
                <>
                  <path className="stage-area" d={curve.area} />
                  {curve.cone && <path className="stage-cone" d={curve.cone} />}
                  {curve.goalY !== null && <path className="stage-goal-line" d={`M0 ${curve.goalY}H${width}`} />}
                  <path className="stage-hair" d={`M${curve.knob.x} 0V${HEIGHT}`} />
                  <path className="stage-curve" d={curve.line} />
                  {curve.doses.map((dose) => (
                    <circle key={dose.date} className={`stage-dose${dose.date === date ? " is-on" : ""}`} cx={dose.x} cy={HEIGHT - 8} r="4" />
                  ))}
                </>
              )}
              {bars?.band && (
                <rect className="stage-band" x="0" y={bars.band.top} width={width} height={Math.max(2, bars.band.bottom - bars.band.top)} />
              )}
              {bars?.goalY != null && <path className="stage-target" d={`M0 ${bars.goalY}H${width}`} />}
            </svg>
            {isCalendar && (
              <div className="stage-week" style={{ height: CALENDAR_HEAD, paddingInline: STAGE_PAD }} aria-hidden="true">
                {WEEK_INITIALS.map((initial, i) => (
                  <span key={i}>{initial}</span>
                ))}
              </div>
            )}
            <Marks marks={marks} selected={isWeight || isCalendar ? date : slot.to} />
            {curve && <i className="stage-knob" style={{ transform: `translate(${curve.knob.x}px, ${curve.knob.y}px)` }} />}
            {curve && eta && curve.goalY !== null && (
              <span className="stage-eta" style={{ left: Math.min(width - ETA_RIGHT[width < NARROW_BELOW ? "narrow" : "wide"], Math.max(curve.end.x + ETA_GAP, curve.coneX)), top: curve.goalY + 8 }} aria-hidden="true">
                {eta.label}
              </span>
            )}
            {curve && goal !== null && bounds && (
              <GoalHandle
                kg={goal}
                y={curve.goalY!}
                range={bounds}
                spoken={`${stageNumber("weight", goal)} quilos${eta ? `, ${eta.spoken}` : ""}`}
                onChange={(kg) => {
                  tapFeedback();
                  setDraft(kg);
                }}
              />
            )}
          </div>
          <div className="stage-ranges">
            {STAGE_RANGES.map((option) => (
              <button
                key={option.key}
                type="button"
                aria-pressed={!isCalendar && range === option.key}
                aria-label={option.spoken}
                onClick={() => onChange({ range: option.key, isCalendar: false, from: choice.date })}
              >
                {option.label}
              </button>
            ))}
            <button type="button" aria-pressed={isCalendar} aria-label="Calendário" onClick={() => onChange({ isCalendar: !isCalendar, from: choice.date })}>
              <Phosphor name="calendarDots" size={24} />
            </button>
            <div className="stage-side">{aside}</div>
          </div>
        </>
      )}
    </section>
  );
}
