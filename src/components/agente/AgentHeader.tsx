import { circumference } from "../../lib/charts";
import type { DayRing } from "../../lib/agent-day";
import { Phosphor } from "../icons";

/** Avatar do agente no cabeçalho, com o ponto que diz se ele está no ar; tocar mostra o que ele leva em conta. */
export function AgentAvatar({ isLive, status, onOpen }: { isLive: boolean; status: string; onOpen: () => void }) {
  return (
    <button type="button" className="agent-avatar" aria-label={`O que o agente considera. ${status}`} onClick={onOpen}>
      <Phosphor name="chatCircle" size={24} />
      <span className={`agent-avatar-dot${isLive ? "" : " is-off"}`} aria-hidden="true" />
    </button>
  );
}

/** Ler as respostas em voz alta: nasce desligado e fica assim neste aparelho até a pessoa trocar. */
export function VoiceToggle({ isOn, onToggle }: { isOn: boolean; onToggle: () => void }) {
  return (
    <button type="button" className="agent-voice" aria-label="Ouvir as respostas" aria-pressed={isOn} onClick={onToggle}>
      <Phosphor name={isOn ? "speakerHigh" : "speakerSlash"} size={24} />
    </button>
  );
}

const SIZE = 48;
const RADIUS = 21;
const LENGTH = circumference(RADIUS);

/** Como o dia vai, em três anéis no cabeçalho; tocar diz o número. Passar da meta nunca muda a cor. */
export function DayRings({ rings, onRing }: { rings: readonly DayRing[]; onRing: (label: string) => void }) {
  return (
    <div className="agent-rings" role="group" aria-label="Seu dia">
      {rings.map(({ metric, icon, percent, label }) => (
        <button key={metric} type="button" data-metric={metric} aria-label={label} onClick={() => onRing(label)}>
          <svg viewBox={`0 0 ${SIZE} ${SIZE}`} aria-hidden="true" focusable="false">
            <circle className="agent-ring-track" cx={SIZE / 2} cy={SIZE / 2} r={RADIUS} />
            {percent !== null && percent > 0 && (
              <circle
                className="agent-ring-arc"
                cx={SIZE / 2}
                cy={SIZE / 2}
                r={RADIUS}
                strokeDasharray={LENGTH}
                strokeDashoffset={LENGTH * (1 - percent / 100)}
                transform={`rotate(-90 ${SIZE / 2} ${SIZE / 2})`}
              />
            )}
          </svg>
          <Phosphor name={icon} size={22} />
        </button>
      ))}
    </div>
  );
}
