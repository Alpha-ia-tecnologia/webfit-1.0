import type { HomeTool, HomeToolKey } from "../../lib/home-tools";
import { arcDash } from "../../lib/charts";
import { Phosphor } from "../icons";

const CENTER = 24;
const RADIUS = 22;

/** Os atalhos do Hoje em ícones; o que pede um toque agora vem primeiro, com o círculo cheio. */
export function HomeTools({ tools, onOpen }: { tools: HomeTool[]; onOpen: (key: HomeToolKey) => void }) {
  if (!tools.length) return null;
  return (
    <div className="home-tools" role="group" aria-label="Atalhos">
      {tools.map(({ key, icon, label, spoken, ring, isNow }) => (
        <button
          key={key}
          type="button"
          data-tool={key}
          className={isNow ? "is-now" : undefined}
          aria-label={spoken}
          onClick={() => onOpen(key)}
        >
          <span>
            {ring !== null && !isNow && (
              <svg viewBox="0 0 48 48" aria-hidden="true">
                <circle className="home-tool-track" cx={CENTER} cy={CENTER} r={RADIUS} strokeWidth={2} />
                {ring > 0 && (
                  <circle
                    className="home-tool-arc"
                    cx={CENTER}
                    cy={CENTER}
                    r={RADIUS}
                    strokeWidth={2}
                    strokeDasharray={arcDash(RADIUS, ring)}
                    transform={`rotate(-90 ${CENTER} ${CENTER})`}
                  />
                )}
              </svg>
            )}
            <Phosphor name={icon} size={28} />
          </span>
          {label}
        </button>
      ))}
    </div>
  );
}
