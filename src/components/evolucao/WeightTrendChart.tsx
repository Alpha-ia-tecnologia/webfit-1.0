import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from "react";
import { fmtShortDate } from "../../lib/format";
import { weightChartModel, type TrendPoint } from "../../lib/evolution";

const HEIGHT = 220;
const DEFAULT_WIDTH = 340;
const BALLOON_HALF = 84;
/** Pílula do último valor ("72,4"): largura aproximada para ficar dentro do gráfico. */
const LAST_PILL_WIDTH = 50;
const LAST_PILL_GAP = 12;
const LAST_HALO_R = 12;
/** Distância vertical (px) em que um rótulo do eixo do peso colidiria com a pílula do último valor. */
const Y_LABEL_CLEARANCE = 14;
const kg = (n: number) => n.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

type Props = {
  points: TrendPoint[];
  start: string;
  end: string;
};

/**
 * Peso no chat: pesagens (pontos vazados), tendência e o último valor, na largura real do cartão para os rótulos não
 * encolherem. Tocar, passar o mouse ou usar as setas mostra a data, o peso e a tendência.
 */
export function WeightTrendChart({ points, start, end }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(DEFAULT_WIDTH);
  const [active, setActive] = useState<number | null>(null);
  // Período trocado: zera a seleção no mesmo render (o índice antigo pode apontar outra pesagem).
  const [range, setRange] = useState(`${start}|${end}`);
  if (range !== `${start}|${end}`) {
    setRange(`${start}|${end}`);
    setActive(null);
  }
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setWidth(Math.max(240, Math.round(entry.contentRect.width)));
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  const model = weightChartModel({ points, start, end, today: end, target: null, width, height: HEIGHT });
  const { dots, plot } = model;
  const last = dots[dots.length - 1];
  const selected = active !== null ? dots[active] : undefined;
  const nearest = (clientX: number) => {
    const rect = box.current?.getBoundingClientRect();
    if (!rect || !dots.length) return null;
    const x = clientX - rect.left;
    let best = 0;
    dots.forEach((d, i) => {
      if (Math.abs(d.x - x) < Math.abs(dots[best]!.x - x)) best = i;
    });
    return best;
  };
  const onPointer = (e: PointerEvent<HTMLDivElement>) => setActive(nearest(e.clientX));
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!dots.length) return;
    const lastIndex = dots.length - 1;
    const current = active ?? lastIndex;
    const next =
      e.key === "ArrowLeft"
        ? Math.max(0, current - 1)
        : e.key === "ArrowRight"
          ? Math.min(lastIndex, current + 1)
          : e.key === "Home"
            ? 0
            : e.key === "End"
              ? lastIndex
              : null;
    if (next === null) return;
    e.preventDefault();
    setActive(next);
  };
  const describe = (i: number) => {
    const d = dots[i]!;
    return `${fmtShortDate(d.date)}: ${kg(d.weight)} kg, tendência ${kg(d.trend)} kg`;
  };
  const summary = dots.length
    ? `Peso: ${dots.length} ${dots.length === 1 ? "pesagem" : "pesagens"} no período, de ${kg(dots[0]!.weight)} a ${kg(last!.weight)} kg; tendência atual ${kg(last!.trend)} kg. Use as setas para ver cada pesagem.`
    : "Sem pesagens neste período.";
  // A pílula do último valor fica à direita do ponto; sem espaço, passa para a esquerda.
  const pillLeft =
    last && last.x + LAST_PILL_GAP + LAST_PILL_WIDTH > width
      ? last.x - LAST_PILL_GAP - LAST_PILL_WIDTH
      : (last?.x ?? 0) + LAST_PILL_GAP;
  const pillCoversAxis = pillLeft + LAST_PILL_WIDTH > plot.right;
  return (
    <div className="wchart-stack">
      {/* eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- gráfico explorável: setas escolhem a pesagem, lida na região aria-live */}
      <div
        ref={box}
        className="wchart"
        role="group"
        aria-label={summary}
        // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- o gráfico recebe o foco para as setas funcionarem
        tabIndex={dots.length ? 0 : -1}
        onKeyDown={onKeyDown}
        onPointerMove={onPointer}
        onPointerDown={onPointer}
        onPointerLeave={(e) => {
          if (e.pointerType === "mouse") setActive(null);
        }}
        onBlur={() => setActive(null)}
      >
        <svg width={width} height={HEIGHT} aria-hidden="true" focusable="false">
          {model.yTicks.map((tick) => (
            <g key={tick.label}>
              <line className="wchart-grid" x1={plot.left} x2={plot.right} y1={tick.y} y2={tick.y} />
              {/* O rótulo que ficaria sob a pílula do último valor sai (a pílula já diz o número). */}
              {!(pillCoversAxis && Math.abs(tick.y - (last?.y ?? 0)) < Y_LABEL_CLEARANCE) && (
                <text className="wchart-axis" x={width - 4} y={tick.y + 4} textAnchor="end">
                  {tick.label}
                </text>
              )}
            </g>
          ))}
          {dots.length > 1 && (
            <path
              d={`${model.trendPath} L${last!.x},${plot.bottom} L${dots[0]!.x},${plot.bottom} Z`}
              className="wchart-area"
            />
          )}
          {dots.length > 1 && (
            <path className="wchart-trend" d={model.trendPath} />
          )}
          {selected && (
            <line className="wchart-cursor" x1={selected.x} x2={selected.x} y1={plot.top} y2={plot.bottom} />
          )}
          {last && <circle className="wchart-last-halo" cx={last.x} cy={last.y} r={LAST_HALO_R} />}
          {dots.map((d, i) => (
            <circle
              key={d.id}
              className={`wchart-dot ${i === dots.length - 1 ? "is-last" : ""} ${i === active ? "is-active" : ""}`}
              cx={d.x}
              cy={d.y}
              r={i === dots.length - 1 ? 6 : i === active ? 5.5 : 4.5}
            />
          ))}
          {model.xTicks.map((tick, i) => (
            <text
              key={`${tick.label}-${i}`}
              className={`wchart-axis is-x ${tick.label === "hoje" ? "is-today" : ""}`}
              x={tick.x}
              y={HEIGHT - 6}
              textAnchor={i === 0 ? "start" : i === model.xTicks.length - 1 ? "end" : "middle"}
            >
              {tick.label}
            </text>
          ))}
        </svg>
        {last && (
          <span
            className="wchart-last"
            style={{ left: Math.max(0, pillLeft), top: last.y }}
            aria-hidden="true"
          >
            {kg(last.weight)}
          </span>
        )}
        {selected && (
          <div
            className="wchart-balloon"
            style={{
              left: Math.min(Math.max(selected.x, BALLOON_HALF), width - BALLOON_HALF),
              top: Math.max(0, Math.min(selected.y, selected.trendY) - 70),
            }}
            aria-hidden="true"
          >
            <span>{fmtShortDate(selected.date)}</span>
            <span className="wchart-balloon-row">
              <strong>
                {kg(selected.weight)} <small>kg</small>
              </strong>
              <b>tend. {kg(selected.trend)}</b>
            </span>
          </div>
        )}
        <p className="sr-only" aria-live="polite">
          {active !== null ? describe(active) : ""}
        </p>
      </div>
      <ul className="evol-legend" aria-hidden="true">
        <li>
          <i className="dot-hollow" /> Pesagem
        </li>
        <li>
          <i className="line-trend" /> Tendência
        </li>
      </ul>
    </div>
  );
}
