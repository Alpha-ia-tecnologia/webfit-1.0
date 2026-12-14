import { useReducedMotion } from "motion/react";
import { useApp } from "../../lib/context";
import { usePeek, useTalk } from "../../lib/use-guide";
import type { ScreenType } from "../../types";
import { Phosphor } from "../icons";
import { TalkDots, TypedText } from "./Balloon";
import "./GuidePeek.css";

/** Telas de leitura: num formulário ou na própria conversa, o agente não interrompe. */
const READING: ReadonlySet<ScreenType> = new Set(["diario", "evolucao", "espaco", "dieta", "despensa"]);

/** O balão que sai do ícone do agente quando chega a hora de algo e a pessoa está em outra tela. */
export function GuidePeek({ screen, clock, isPaused }: { screen: ScreenType; clock: Date; isPaused: boolean }) {
  const { state, navigate } = useApp();
  const { talk, close } = usePeek(state, clock, { isHome: screen === "hoje", isPaused: isPaused || (screen !== "hoje" && !READING.has(screen)) });
  if (!talk) return null;
  return (
    <PeekBalloon
      key={talk.key}
      text={talk.text}
      talkKey={`espia:${talk.key}`}
      onOpen={() => {
        close();
        navigate("hoje");
      }}
      onClose={close}
    />
  );
}

function PeekBalloon({ text, talkKey, onOpen, onClose }: { text: string; talkKey: string; onOpen: () => void; onClose: () => void }) {
  const { phase, shown } = useTalk(talkKey, text, !!useReducedMotion());
  return (
    <div className="guide-peek" role="status" data-testid="guide-peek">
      <div>
        <button type="button" className="guide-peek-say" onClick={onOpen}>
          {phase === "dots" && <TalkDots />}
          <span>
            <TypedText text={text} shown={phase === "dots" ? 0 : shown} />
          </span>
        </button>
        <button type="button" className="guide-peek-close" aria-label="Fechar o balão do agente" onClick={onClose}>
          <Phosphor name="x" size={20} />
        </button>
      </div>
    </div>
  );
}
