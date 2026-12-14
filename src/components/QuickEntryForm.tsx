import { useId, useState } from "react";
import { ChevronRight, ChevronUp, Clock, Phosphor } from "./icons";
import { diarySchema, type DiaryEntry, type Symptom } from "../types";
import { useApp } from "../lib/context";
import { MOOD_LABELS } from "../lib/day";
import { goalsForDate, localDate, localTime, shiftDate, uid } from "../lib/domain";
import { fmtNumber } from "../lib/format";
import { visibleTags } from "../lib/symptoms";
import { shouldShowTreatment } from "../lib/treatment";
import { glassLevel, waterPreview } from "../lib/water-entry";
import { SLEEP_CHIPS, WELLBEING_TAGS, toggleTag, whenDayLabel } from "../lib/wellbeing";
import { MoodFace } from "./hoje/MoodFace";
import { SymptomPicker } from "./sintomas/SymptomPicker";
import { Field } from "./UI";
import { usePour } from "./usePour";
import "./QuickEntryForm.css";

const WATER_STEP_ML = 50;
const WATER_MIN_ML = 50;
const WATER_MAX_ML = 5000;
const WATER_PRESETS = [150, 200, 250, 300, 500, 750] as const;

type WhenProps = {
  day: string;
  time: string;
  onDay: (day: string) => void;
  onTime: (time: string) => void;
};
const whenText = (day: string, time: string, isNow: boolean) =>
  `${whenDayLabel(day, localDate(), shiftDate(localDate(), -1))} · ${isNow ? "agora" : time}`;

function WhenFields({ id, day, time, onDay, onTime }: WhenProps & { id: string }) {
  return (
    <div id={id} className="form-grid">
      <Field label="Data">
        <input type="date" required max={localDate()} value={day} onChange={(e) => onDay(e.target.value)} />
      </Field>
      <Field label="Horário">
        <input type="time" required value={time} onChange={(e) => onTime(e.target.value)} />
      </Field>
    </div>
  );
}

/** "Hoje · agora ▸ alterar": a data e o horário ficam recolhidos até a pessoa querer trocar. */
function WhenRow({ isNow, ...when }: WhenProps & { isNow: boolean }) {
  const [isOpen, setOpen] = useState(false);
  const fieldsId = useId();
  return (
    <div className="when-row">
      <div className="when-summary">
        <Clock size={16} aria-hidden="true" />
        <span>{whenText(when.day, when.time, isNow)}</span>
        <button
          type="button"
          className="when-toggle"
          aria-expanded={isOpen}
          aria-controls={fieldsId}
          aria-label={isOpen ? "Recolher data e horário" : "Alterar data e horário"}
          onClick={() => setOpen(!isOpen)}
        >
          {isOpen ? "pronto" : "alterar"}
          {isOpen ? <ChevronUp size={14} aria-hidden="true" /> : <ChevronRight size={14} aria-hidden="true" />}
        </button>
      </div>
      {isOpen && <WhenFields id={fieldsId} {...when} />}
    </div>
  );
}

/** O vidro por fora e a parte de dentro, onde entra a água. */
const GLASS_OUTER = "M6 2h158l-15 206a14 14 0 0 1-14 13H35a14 14 0 0 1-14-13Z";
const GLASS_INNER = "M18 8h134l-13 195a10 10 0 0 1-10 9H41a10 10 0 0 1-10-9Z";
const GLASS_DEPTH = 190;

/** O copo da folha: enche na proporção do volume escolhido (750 ml = cheio). */
function Glass({ ml }: { ml: number }) {
  const clip = useId();
  return (
    <svg className="water-glass-big" viewBox="0 0 170 224" aria-hidden="true">
      <clipPath id={clip}>
        <path d={GLASS_INNER} />
      </clipPath>
      <path className="water-glass-rim" d={GLASS_OUTER} />
      <g clipPath={`url(#${clip})`}>
        <rect className="water-glass-back" width="170" height="224" />
        <g className="water-glass-level" style={{ transform: `translateY(${(1 - glassLevel(ml)) * GLASS_DEPTH}px)` }}>
          <rect className="water-glass-water" y="22" width="170" height="202" />
          <ellipse className="water-glass-surface" cx="85" cy="22" rx="66" ry="5" />
        </g>
      </g>
    </svg>
  );
}

/**
 * Quanto a pessoa bebeu: o copo que enche, o número grande (digitável, com ±50 ml), "Segure e encha" e os tamanhos
 * comuns em um toque. O leitor de tela também ouve como fica o total do dia.
 */
function WaterAmount({
  value,
  preview,
  onChange,
}: {
  value: string;
  preview: string | null;
  onChange: (value: string) => void;
}) {
  const inputId = useId();
  const current = Number(value) || 0;
  const pour = usePour((ml) => onChange(String(ml)));
  const step = (delta: number) =>
    onChange(String(Math.min(WATER_MAX_ML, Math.max(WATER_MIN_ML, current + delta))));
  const isHoldKey = (key: string) => key === " " || key === "Enter";
  return (
    <div className="water-editor">
      <div className="water-pour">
        <Glass ml={current} />
        <div className="water-pour-side">
          <label htmlFor={inputId} className="sr-only">
            Volume (ml)
          </label>
          <div className="water-editor-row">
            <button
              type="button"
              className="water-step"
              aria-label={`Diminuir ${WATER_STEP_ML} ml`}
              disabled={current <= WATER_MIN_ML}
              onClick={() => step(-WATER_STEP_ML)}
            >
              <Phosphor name="minus" size={28} />
            </button>
            <input
              id={inputId}
              type="number"
              inputMode="numeric"
              min="1"
              max={WATER_MAX_ML}
              step="1"
              required
              value={value}
              onChange={(e) => onChange(e.target.value)}
            />
            <button
              type="button"
              className="water-step"
              aria-label={`Aumentar ${WATER_STEP_ML} ml`}
              disabled={current >= WATER_MAX_ML}
              onClick={() => step(WATER_STEP_ML)}
            >
              <Phosphor name="plus" size={28} />
            </button>
            <span className="water-unit" aria-hidden="true">
              ml
            </span>
          </div>
          <button
            type="button"
            className={`water-hold ${pour.isPouring ? "is-pouring" : ""}`}
            onPointerDown={(e) => {
              if (e.button !== 0) return;
              e.currentTarget.setPointerCapture(e.pointerId);
              pour.start();
            }}
            onPointerUp={pour.stop}
            onPointerCancel={pour.stop}
            onContextMenu={(e) => e.preventDefault()}
            onKeyDown={(e) => {
              if (!isHoldKey(e.key)) return;
              e.preventDefault();
              if (!e.repeat) pour.start();
            }}
            onKeyUp={(e) => isHoldKey(e.key) && pour.stop()}
            onBlur={pour.stop}
          >
            {pour.isPouring ? "Solte para parar" : "Segure e encha"}
          </button>
        </div>
      </div>
      <div className="water-presets" role="group" aria-label="Volumes comuns">
        {WATER_PRESETS.map((ml) => (
          <button
            key={ml}
            type="button"
            aria-label={`${fmtNumber(ml)} ml`}
            aria-pressed={current === ml}
            onClick={() => onChange(String(ml))}
          >
            {fmtNumber(ml)}
          </button>
        ))}
      </div>
      <p className="sr-only" data-testid="water-preview" aria-live={pour.isPouring ? "off" : "polite"}>
        {preview}
      </p>
    </div>
  );
}

/** Cinco rostos de 48 px como botões de rádio; nenhum usa vermelho. */
function MoodPicker({ value, onChange }: { value: number; onChange: (rating: number) => void }) {
  const name = useId();
  return (
    <fieldset className="mood-picker">
      <legend>Como você se sente?</legend>
      <div className="mood-options">
        {MOOD_LABELS.map((label, i) => (
          <label key={label} className="mood-option">
            <input
              type="radio"
              className="sr-only"
              name={name}
              value={i + 1}
              checked={value === i + 1}
              onChange={() => onChange(i + 1)}
            />
            <MoodFace rating={i + 1} size={48} />
            <span>{label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** Sono em chips de horas cheias; "Outro valor" abre o campo para meias horas ou exceções. */
function SleepChips({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const isPreset = value === "" || SLEEP_CHIPS.some((h) => String(h) === value);
  const [isCustom, setCustom] = useState(!isPreset);
  const pick = (hours: number) => {
    setCustom(false);
    onChange(value === String(hours) && !isCustom ? "" : String(hours));
  };
  const toggleCustom = () => {
    if (isCustom) onChange("");
    setCustom(!isCustom);
  };
  return (
    <fieldset className="entry-fieldset">
      <legend>Horas de sono (opcional)</legend>
      <div className="entry-chips">
        {SLEEP_CHIPS.map((hours) => (
          <button
            key={hours}
            type="button"
            aria-pressed={!isCustom && value === String(hours)}
            onClick={() => pick(hours)}
          >
            {hours} h
          </button>
        ))}
        <button type="button" aria-pressed={isCustom} onClick={toggleCustom}>
          Outro valor
        </button>
      </div>
      {isCustom && (
        <Field label="Horas de sono">
          <input type="number" min="0" max="24" step="0.5" value={value} onChange={(e) => onChange(e.target.value)} />
        </Field>
      )}
    </fieldset>
  );
}

function TagChips({
  tags,
  options = WELLBEING_TAGS,
  onChange,
}: {
  tags: string[];
  /** Com os efeitos à vista, os marcadores que repetem um efeito saem (SERINGA-07). */
  options?: readonly string[];
  onChange: (tags: string[]) => void;
}) {
  return (
    <fieldset className="entry-fieldset">
      <legend>Marcadores (opcional)</legend>
      <div className="entry-chips">
        {options.map((tag) => (
          <button
            key={tag}
            type="button"
            aria-pressed={tags.includes(tag)}
            onClick={() => onChange(toggleTag(tags, tag))}
          >
            {tag}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

/**
 * Folhas de água e de bem-estar (HOJE-03, HOJE-07). Água: o copo que enche, o número grande e "Salvar"; o relógio e o
 * lápis ao lado abrem data, horário e observação. Bem-estar: rostos de 48 px, sono em chips e marcadores; data e horário
 * em "Hoje · agora ▸ alterar".
 */
export function QuickEntryForm({
  type,
  onDone,
  entry,
}: {
  type: "agua" | "bem_estar";
  onDone: () => void;
  entry?: DiaryEntry;
}) {
  const { state, date, commit } = useApp();
  const [day, setDay] = useState(entry?.date ?? date),
    [time, setTime] = useState(entry?.time ?? localTime()),
    [isTimeTouched, setTimeTouched] = useState(Boolean(entry)),
    [amount, setAmount] = useState(String(entry?.amountMl ?? 250)),
    [rating, setRating] = useState(entry?.rating ?? 3),
    [tags, setTags] = useState<string[]>(entry?.tags ?? []),
    [description, setDescription] = useState(entry?.description ?? ""),
    [sleep, setSleep] = useState(entry?.sleepHours?.toString() ?? ""),
    [symptoms, setSymptoms] = useState<Symptom[]>(entry?.symptoms ?? []),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [isWhenOpen, setWhenOpen] = useState(false),
    [isNoteOpen, setNoteOpen] = useState(Boolean(entry?.description));
  const fieldsId = useId();
  // Efeitos percebidos (SERINGA-07): com tratamento, ou num registro antigo que já os tem.
  const showsSymptoms =
    (state.profile ? shouldShowTreatment(state.profile, state.injections) : false) ||
    (entry?.symptoms?.length ?? 0) > 0;
  const isNow = !isTimeTouched && day === localDate();
  const when: WhenProps = {
    day,
    time,
    onDay: setDay,
    onTime: (next) => {
      setTimeTouched(true);
      setTime(next);
    },
  };
  // O total do dia com este registro, refeito a cada tecla e a cada troca de data.
  const preview =
    type === "agua"
      ? waterPreview({
          diary: state.diary,
          date: day,
          today: localDate(),
          amountMl: Number(amount),
          entryId: entry?.id,
          goalMl: goalsForDate(state, day).water,
        })
      : null;
  return (
    <form
      className="stack quick-entry"
      onSubmit={async (e) => {
        e.preventDefault();
        setError("");
        const now = new Date().toISOString();
        const result = diarySchema.safeParse({
          id: entry?.id ?? uid(),
          userId: state.userId,
          date: day,
          time,
          createdAt: entry?.createdAt ?? now,
          updatedAt: now,
          type,
          title: type === "agua" ? "Água" : "Bem-estar",
          description,
          ...(type === "agua"
            ? { amountMl: Number(amount) }
            : {
                rating,
                sleepHours: sleep === "" ? undefined : Number(sleep),
                tags: tags.length ? tags : undefined,
                symptoms: symptoms.length ? symptoms : undefined,
              }),
        });
        if (!result.success || day > localDate()) {
          setError("Confira a data e os valores informados.");
          return;
        }
        setBusy(true);
        if (
          await commit(
            (s) => ({
              ...s,
              diary: [...s.diary.filter((d) => d.id !== result.data.id), result.data],
            }),
            "Registro salvo.",
          )
        )
          onDone();
        setBusy(false);
      }}
    >
      {type === "agua" ? (
        <WaterAmount value={amount} preview={preview} onChange={setAmount} />
      ) : (
        <>
          <MoodPicker value={rating} onChange={setRating} />
          {showsSymptoms && <SymptomPicker value={symptoms} onChange={setSymptoms} />}
          <SleepChips value={sleep} onChange={setSleep} />
          <TagChips tags={tags} options={visibleTags(showsSymptoms, tags)} onChange={setTags} />
        </>
      )}
      {/* Observação e horário do registro de água só aparecem quando a pessoa pede, pelos ícones ao lado de "Salvar". */}
      {(type === "bem_estar" || isNoteOpen) && (
        <Field label="Observações (opcional)">
          <textarea
            id={`${fieldsId}-note`}
            rows={type === "agua" ? 2 : undefined}
            maxLength={2000}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </Field>
      )}
      {type === "bem_estar" ? (
        <WhenRow isNow={isNow} {...when} />
      ) : (
        <>
          {isWhenOpen && <WhenFields id={`${fieldsId}-when`} {...when} />}
          {!isNow && !isWhenOpen && <p className="water-when">{whenText(day, time, isNow)}</p>}
        </>
      )}
      {error && (
        <p role="alert" className="field-error">
          {error}
        </p>
      )}
      {type === "agua" ? (
        <div className="water-foot">
          <button
            type="button"
            className="water-tool"
            aria-expanded={isWhenOpen}
            aria-label={`Data e horário: ${whenText(day, time, isNow)}`}
            onClick={() => setWhenOpen(!isWhenOpen)}
          >
            <Phosphor name="clock" size={28} />
          </button>
          <button
            type="button"
            className="water-tool"
            aria-expanded={isNoteOpen}
            aria-label="Observações"
            onClick={() => setNoteOpen(!isNoteOpen)}
          >
            <Phosphor name="pencilSimple" size={27} />
          </button>
          <button className="btn" disabled={busy}>
            {busy ? "Salvando…" : "Salvar"}
          </button>
        </div>
      ) : (
        <button className="btn" disabled={busy}>
          {busy ? "Salvando…" : "Salvar registro"}
        </button>
      )}
    </form>
  );
}
