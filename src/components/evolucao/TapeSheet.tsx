import { useState } from "react";
import { sparklinePath } from "../../lib/charts";
import { useApp } from "../../lib/context";
import { latestWeight, stepWeight } from "../../lib/diary-day";
import { localDate, uid } from "../../lib/domain";
import { withTape, type TapeKey } from "../../lib/evolution-stage";
import { tapFeedback } from "../../lib/haptics";
import { bodyMeasures, measureRuler, type MeasureSeries } from "../../lib/measures";
import { tapeEdges, TAPE_PX_PER_CM, tapeWidth } from "../../lib/tape";
import { dragProps, sliderKeys } from "../drag";
import { Phosphor } from "../icons";
import { FIGURE_VIEWBOX, OUTLINE } from "../injecao/bodyViews";
import { Modal } from "../UI";
import { useWidth } from "../useWidth";
import "./Tape.css";

const TAPES: { key: TapeKey; name: string }[] = [
  { key: "waist", name: "Cintura" },
  { key: "hip", name: "Quadril" },
];
const FIGURE_HEIGHT = 380;
/** Sobra nas bordas para a ponta da fita continuar ao alcance do dedo. */
const GRIP_ROOM = 44;
const SPARK = { width: 64, height: 24 };
const cm = (n: number) => n.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

function Spark({ series }: { series: MeasureSeries }) {
  const spark = sparklinePath(
    series.points.map((p) => p.value),
    SPARK.width,
    SPARK.height,
  );
  if (!spark) return null;
  return (
    <svg className="tape-spark" width={SPARK.width} height={SPARK.height} role="img" aria-label={series.aria ?? undefined}>
      <path d={spark.d} />
      <circle cx={spark.last.x} cy={spark.last.y} r={2.5} />
    </svg>
  );
}

/** Uma fita em volta do corpo: puxar a ponta muda o número; a pontilhada é a última medida. */
function Tape({
  tape,
  series,
  value,
  width,
  onChange,
}: {
  tape: (typeof TAPES)[number];
  series: MeasureSeries;
  value: number | null;
  width: number;
  onChange: (value: number) => void;
}) {
  const last = series.points.at(-1)?.value ?? null;
  const ruler = measureRuler(tape.key, last);
  const shown = value ?? ruler.initial;
  const [from, setFrom] = useState({ x: 0, value: shown });
  const put = (next: number) => {
    const rounded = Math.round(Math.min(ruler.max, Math.max(ruler.min, next)) * 10) / 10;
    if (rounded === value) return;
    tapFeedback();
    onChange(rounded);
  };
  const edges = tapeEdges(tape.key, FIGURE_HEIGHT);
  const at = Math.min(width - GRIP_ROOM, tapeWidth(edges.width, shown - ruler.initial));
  const isNew = value !== null;
  return (
    <div className={`tape is-${tape.key}`} style={{ top: edges.y }}>
      <i className="tape-was" style={{ width: edges.width }} />
      <i className={isNew ? "tape-line is-new" : "tape-line"} style={{ width: at }} />
      <span
        className="tape-grip"
        style={{ left: width / 2 + at / 2 }}
        role="slider"
        tabIndex={0}
        aria-label={tape.name}
        aria-valuemin={ruler.min}
        aria-valuemax={ruler.max}
        aria-valuenow={shown}
        aria-valuetext={isNew ? `${cm(shown)} centímetros` : last === null ? "sem medida" : `${cm(shown)} centímetros, última medida`}
        {...dragProps({
          onStart: (e) => setFrom({ x: e.clientX, value: shown }),
          onMove: (e) => {
            if (e.type === "pointermove") put(from.value + (e.clientX - from.x) / TAPE_PX_PER_CM);
          },
        })}
        onKeyDown={sliderKeys((steps) => put(Number.isFinite(steps) ? shown + steps * 0.1 : steps > 0 ? ruler.max : ruler.min))}
      />
      <p>
        {tape.name}
        <strong className={isNew || last !== null ? undefined : "is-empty"}>{isNew || last !== null ? cm(shown) : "—"}</strong>
        <Spark series={series} />
      </p>
    </div>
  );
}

/**
 * Medidas na silhueta (EVOL-10): cada fita é puxada com o dedo. Só o que a pessoa mexeu é salvo, no dia de hoje; sem
 * pesagem hoje, a folha mostra o peso que vai junto, para conferir. Nunca aparece em perfil calmo nem com os números
 * ocultos (quem chama decide).
 */
export function TapeSheet({ onClose, onMore }: { onClose: () => void; onMore: () => void }) {
  const { state, commit } = useApp();
  const today = localDate();
  const body = bodyMeasures(state.measurements);
  const [tape, setTape] = useState<Partial<Record<TapeKey, number>>>({});
  const [weight, setWeight] = useState(latestWeight(state) ?? state.profile!.weight);
  const [busy, setBusy] = useState(false);
  const [box, width] = useWidth<HTMLDivElement>();
  const isWeighed = state.measurements.some((m) => m.date === today);
  const isTouched = Object.keys(tape).length > 0;
  const save = async () => {
    const before = { measurements: state.measurements, profile: state.profile, goalHistory: state.goalHistory };
    setBusy(true);
    const saved = await commit((s) => withTape(s, { ...tape, weight }, { id: uid(), today }), "Medidas salvas.", {
      label: "Desfazer",
      onAction: () => void commit((s) => ({ ...s, ...before })),
    });
    setBusy(false);
    if (saved) onClose();
  };
  return (
    <Modal title="Medidas" onClose={onClose} className="evol-sheet tape-sheet">
      <div ref={box} className="tape-body" style={{ height: FIGURE_HEIGHT }} role="group" aria-label={body.silhouetteAria}>
        <svg viewBox={FIGURE_VIEWBOX} height={FIGURE_HEIGHT} aria-hidden="true">
          {OUTLINE.map((shape, i) => (shape.type === "path" ? <path key={i} d={shape.d} /> : null))}
        </svg>
        {TAPES.map((item) => (
          <Tape
            key={item.key}
            tape={item}
            series={body[item.key]}
            value={tape[item.key] ?? null}
            width={width}
            onChange={(value) => setTape((current) => ({ ...current, [item.key]: value }))}
          />
        ))}
      </div>
      {body.chips.length > 0 && (
        <ul className="tape-facts">
          {body.chips.map((chip) => (
            <li key={chip.text} aria-label={chip.aria}>
              {chip.text}
            </li>
          ))}
        </ul>
      )}
      {isTouched && !isWeighed && (
        <div className="tape-weight" role="group" aria-label="Peso de hoje">
          <Phosphor name="scales" size={24} />
          <button type="button" aria-label="Diminuir 0,1 kg" onClick={() => setWeight(stepWeight(weight, -0.1))}>
            <Phosphor name="minus" size={22} />
          </button>
          <output>{cm(weight)} kg</output>
          <button type="button" aria-label="Aumentar 0,1 kg" onClick={() => setWeight(stepWeight(weight, 0.1))}>
            <Phosphor name="plus" size={22} />
          </button>
        </div>
      )}
      <div className="tape-foot">
        <button type="button" className="tape-more" aria-label="Outra data, gordura e método" onClick={onMore}>
          <Phosphor name="calendarBlank" size={26} />
        </button>
        <button type="button" className="btn" disabled={!isTouched || busy} onClick={() => void save()}>
          {busy ? "Salvando…" : "Salvar"}
        </button>
      </div>
    </Modal>
  );
}
