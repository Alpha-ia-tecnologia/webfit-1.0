import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from "react";
import { Minus, Plus } from "../icons";
import {
  formatValue,
  nudgeRuler,
  offsetFromValue,
  readTyped,
  RULER_EMPTY_HELPER,
  rulerLimits,
  rulerTicks,
  toNumber,
  valueFromOffset,
  type RulerConfig,
} from "./inputs";
import { OptionalTag } from "./OptionalTag";

type Props = {
  id: string;
  name: string;
  label: string;
  hint?: string;
  error?: string;
  optional?: boolean;
  value: string | number | null;
  config: RulerConfig;
  /** Texto auxiliar sob o valor. */
  helper?: string;
  /** false: um controle composto já desenha o campo espelho deste nome (um só por nome). */
  hasMirror?: boolean;
  onChange: (value: string) => void;
};

const SNAP_DELAY_MS = 120;

/**
 * Régua horizontal arrastável com marcador central e −/+ ao lado do número, que também aceita
 * digitação ("172,5"). O valor sobe a cada tecla; texto incompleto conta como sem resposta.
 * Opcional sem valor fica recolhida numa linha com "Informar".
 */
export function Ruler({
  id,
  name,
  label,
  hint,
  error,
  optional,
  value,
  config,
  helper,
  hasMirror = true,
  onChange,
}: Props) {
  const numeric = toNumber(value);
  const current = numeric ?? config.initial;
  const isEmpty = numeric === null;
  const [isOpen, setOpen] = useState(false);
  // Texto em digitação; null quando o número gravado prevalece.
  const [typed, setTyped] = useState<string | null>(null);
  const [typedError, setTypedError] = useState<string | null>(null);
  const isTyping = typed !== null;
  const message = typedError ?? error;
  const isCollapsed = !!optional && isEmpty && !isOpen;
  const scroller = useRef<HTMLDivElement>(null);
  const slider = useRef<HTMLDivElement>(null);
  const addButton = useRef<HTMLButtonElement>(null);
  const pendingFocus = useRef<"slider" | "add" | null>(null);
  const isSyncing = useRef(false);
  const isArmed = useRef(false);
  const fromScroll = useRef<number | null>(null);
  const frame = useRef(0);
  const snapTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const drag = useRef<{ x: number; left: number } | null>(null);
  const ticks = useMemo(() => rulerTicks(config), [config]);
  const helpId = hint || message ? `${id}-help` : undefined;

  const moveTo = (target: number) => {
    const el = scroller.current;
    if (!el || Math.abs(el.scrollLeft - target) < 1) return;
    isSyncing.current = true;
    el.scrollLeft = target;
    requestAnimationFrame(() => {
      isSyncing.current = false;
    });
  };
  // Posiciona a régua quando o valor muda por botões, teclado ou preenchimento externo.
  useEffect(() => {
    if (fromScroll.current === current) return;
    // Entre uma tecla e outra ("1", "17", "172") a régua espera onde está.
    if (isTyping && isEmpty) return;
    moveTo(offsetFromValue(current, config));
  }, [current, config, isCollapsed, isTyping, isEmpty]);
  // Ao abrir ou recolher pela ação da pessoa, o foco segue para o controle que apareceu.
  useEffect(() => {
    if (pendingFocus.current === "slider") slider.current?.focus();
    if (pendingFocus.current === "add") addButton.current?.focus();
    pendingFocus.current = null;
  }, [isCollapsed]);
  useEffect(
    () => () => {
      cancelAnimationFrame(frame.current);
      if (snapTimer.current) clearTimeout(snapTimer.current);
    },
    [],
  );

  const arm = () => {
    isArmed.current = true;
  };
  const stopTyping = () => {
    setTyped(null);
    setTypedError(null);
  };
  const commit = (next: number) => {
    arm();
    stopTyping();
    fromScroll.current = null;
    onChange(String(next));
  };
  const nudge = (delta: number) => commit(nudgeRuler(current, delta, config));
  const type = (text: string) => {
    const next = readTyped(text, config);
    fromScroll.current = null;
    // Um opcional que ficou vazio no meio da digitação não pode recolher sob o cursor.
    setOpen(true);
    setTyped(text);
    setTypedError(null);
    onChange(next.value === null ? "" : String(next.value));
  };
  const endTyping = () => {
    if (typed === null) return;
    const { message: problem } = readTyped(typed, config);
    if (problem) setTypedError(problem);
    else stopTyping();
  };
  const clear = () => {
    stopTyping();
    fromScroll.current = null;
    isArmed.current = false;
    pendingFocus.current = optional ? "add" : null;
    setOpen(false);
    onChange("");
  };
  const onScroll = () => {
    if (isSyncing.current || !isArmed.current) return;
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => {
      const el = scroller.current;
      if (!el) return;
      const next = valueFromOffset(el.scrollLeft, config);
      if (next !== numeric) {
        stopTyping();
        fromScroll.current = next;
        onChange(String(next));
      }
      if (snapTimer.current) clearTimeout(snapTimer.current);
      snapTimer.current = setTimeout(() => {
        if (!drag.current) moveTo(offsetFromValue(next, config));
      }, SNAP_DELAY_MS);
    });
  };
  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    arm();
    if (e.pointerType !== "mouse" || !scroller.current) return;
    drag.current = { x: e.clientX, left: scroller.current.scrollLeft };
    scroller.current.setPointerCapture(e.pointerId);
  };
  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!drag.current || !scroller.current) return;
    scroller.current.scrollLeft =
      drag.current.left - (e.clientX - drag.current.x);
  };
  const endDrag = () => {
    if (!drag.current) return;
    drag.current = null;
    const left = scroller.current?.scrollLeft ?? 0;
    moveTo(offsetFromValue(valueFromOffset(left, config), config));
  };
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const steps: Record<string, number> = {
      ArrowRight: config.step,
      ArrowUp: config.step,
      ArrowLeft: -config.step,
      ArrowDown: -config.step,
      PageUp: config.fineStep * 4,
      PageDown: -config.fineStep * 4,
    };
    if (e.key in steps) {
      e.preventDefault();
      nudge(steps[e.key]);
    } else if (e.key === "Home") {
      e.preventDefault();
      commit(config.min);
    } else if (e.key === "End") {
      e.preventDefault();
      commit(config.max);
    }
  };
  const shown = isEmpty ? "" : formatValue(numeric, config.decimals);
  const text = typed ?? shown;
  const limits = rulerLimits(config);
  const fine = formatValue(config.fineStep, config.fineStep % 1 ? 1 : 0);
  // Rótulos inteiros quando o espaçamento entre traços maiores é inteiro (ex.: 0,2 × 5 = 1).
  const labelDecimals =
    Number((config.tickStep * config.majorEvery).toFixed(6)) % 1 ? 1 : 0;
  const mirror = hasMirror && (
    <input
      className="q-mirror"
      name={name}
      type="number"
      min={limits.min}
      max={limits.max}
      step="any"
      tabIndex={-1}
      aria-hidden="true"
      value={value ?? ""}
      onChange={(e) => {
        stopTyping();
        fromScroll.current = null;
        onChange(e.target.value);
      }}
    />
  );
  const help = helpId && (
    <p
      id={helpId}
      className={message ? "field-error" : "hint"}
      role={message ? "alert" : undefined}
    >
      {message || hint}
    </p>
  );
  if (isCollapsed)
    return (
      // eslint-disable-next-line jsx-a11y/role-supports-aria-props -- o CSS de erro e o foco no primeiro campo inválido (ScreenAnamnese) leem este aria-invalid
      <div
        className="q-block q-collapsed"
        role="group"
        aria-labelledby={`${id}-label`}
        aria-describedby={helpId}
        aria-invalid={!!message}
        data-field={name}
        tabIndex={-1}
      >
        <span id={`${id}-label`} className="q-label">
          {label}
          <OptionalTag />
        </span>
        <button
          ref={addButton}
          type="button"
          className="q-add"
          aria-label={`Informar ${label}`}
          onClick={() => {
            pendingFocus.current = "slider";
            setOpen(true);
          }}
        >
          <Plus size={16} aria-hidden="true" />
          Informar
        </button>
        {mirror}
        {help}
      </div>
    );
  return (
    // eslint-disable-next-line jsx-a11y/role-supports-aria-props -- o CSS de erro e o foco no primeiro campo inválido (ScreenAnamnese) leem este aria-invalid
    <div
      className="q-block"
      role="group"
      aria-labelledby={`${id}-label`}
      aria-describedby={helpId}
      aria-invalid={!!message}
      data-field={name}
      tabIndex={-1}
    >
      <div className="q-head">
        <span id={`${id}-label`} className="q-label">
          {label}
          {optional && <OptionalTag />}
        </span>
        {config.allowNone && (
          <button type="button" className="q-none" onClick={clear}>
            Não informar
          </button>
        )}
      </div>
      <div className={`ruler-card ${isEmpty ? "empty" : ""}`}>
        <div className="ruler-value-row">
          <button
            type="button"
            className="fine-btn"
            aria-label={`Diminuir ${fine} ${config.unit}`}
            onClick={() => nudge(-config.fineStep)}
          >
            <Minus size={18} aria-hidden="true" />
          </button>
          <label className="ruler-value">
            <input
              className="ruler-number"
              type="text"
              inputMode="decimal"
              autoComplete="off"
              enterKeyHint="done"
              aria-label={`Digitar ${label}`}
              placeholder="—"
              // A largura acompanha o texto para o número e a unidade ficarem juntos e centrados.
              style={{ width: `${Math.max(2, text.length)}ch` }}
              value={text}
              // Tudo selecionado: digitar substitui o valor de uma vez.
              onFocus={(e) => e.target.select()}
              onChange={(e) => type(e.target.value)}
              onBlur={endTyping}
              onKeyDown={(e) => {
                if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
                e.preventDefault();
                nudge(e.key === "ArrowUp" ? config.fineStep : -config.fineStep);
              }}
            />
            <span aria-hidden="true">{config.unit}</span>
          </label>
          <button
            type="button"
            className="fine-btn"
            aria-label={`Aumentar ${fine} ${config.unit}`}
            onClick={() => nudge(config.fineStep)}
          >
            <Plus size={18} aria-hidden="true" />
          </button>
        </div>
        {(helper || isEmpty) && (
          <p className="ruler-helper">{helper || RULER_EMPTY_HELPER}</p>
        )}
        <div
          ref={slider}
          className="ruler"
          role="slider"
          tabIndex={0}
          aria-label={label}
          aria-valuemin={Math.min(config.min, current)}
          aria-valuemax={Math.max(config.max, current)}
          aria-valuenow={numeric ?? undefined}
          aria-valuetext={
            isEmpty
              ? "não informado"
              : `${formatValue(numeric, config.decimals)} ${config.unit}`
          }
          onKeyDown={onKeyDown}
        >
          <div className="ruler-marker" aria-hidden="true" />
          <div
            ref={scroller}
            className="ruler-scroll"
            onScroll={onScroll}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
            onTouchStart={arm}
            onWheel={arm}
          >
            <div className="ruler-track">
              {ticks.map((tick) => (
                <span
                  key={tick.value}
                  // O rótulo sob o ponteiro some: o número grande acima já mostra o valor.
                  className={`tick ${tick.major ? "major" : tick.mid ? "mid" : ""} ${tick.value === current ? "center" : ""} ${!isEmpty && tick.value === numeric ? "current" : ""}`}
                  data-label={
                    tick.major
                      ? formatValue(tick.value, labelDecimals)
                      : undefined
                  }
                />
              ))}
            </div>
          </div>
        </div>
      </div>
      {mirror}
      {help}
    </div>
  );
}
