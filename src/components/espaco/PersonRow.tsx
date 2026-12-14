import { useState } from "react";
import { arcDash } from "../../lib/charts";
import { useApp } from "../../lib/context";
import { localDate } from "../../lib/domain";
import { anamneseCompletion } from "../../lib/profile-summary";
import { heroFacts } from "../../lib/space";
import { Phosphor } from "../icons";
import { Modal } from "../UI";
import { ProfileSectionList } from "./ProfileHub";

const RING = { size: 76, center: 38, radius: 36 };
const initialOf = (name: string) => Array.from(name.trim())[0]?.toLocaleUpperCase("pt-BR") ?? "?";

/** Quem é a pessoa: o toque abre as respostas da anamnese. Enquanto falta responder, um anel mostra quanto já foi. */
export function PersonRow() {
  const { state } = useApp();
  const [isOpen, setOpen] = useState(false);
  const p = state.profile!;
  const today = localDate();
  const done = anamneseCompletion(p, today);
  return (
    <section className="person">
      <span className="person-avatar" aria-hidden="true">
        {!done.isComplete && (
          <svg viewBox={`0 0 ${RING.size} ${RING.size}`}>
            <circle cx={RING.center} cy={RING.center} r={RING.radius} />
            <circle
              className="person-arc"
              cx={RING.center}
              cy={RING.center}
              r={RING.radius}
              strokeDasharray={arcDash(RING.radius, done.percent)}
              transform={`rotate(-90 ${RING.center} ${RING.center})`}
            />
          </svg>
        )}
        <span>{initialOf(p.name)}</span>
      </span>
      <div className="person-text">
        <h2>{p.name}</h2>
        <p>{heroFacts(p, today)}</p>
      </div>
      <button
        type="button"
        className="person-open"
        aria-label={done.isComplete ? "Suas respostas" : `Suas respostas, ${done.percent}% da anamnese`}
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
      >
        <Phosphor name="clipboardText" size={28} />
      </button>
      {isOpen && (
        <Modal title="Suas respostas" onClose={() => setOpen(false)} className="answers-sheet">
          <ProfileSectionList />
        </Modal>
      )}
    </section>
  );
}
