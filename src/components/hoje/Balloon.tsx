import { useEffect, useLayoutEffect, useRef, type ReactNode } from "react";
import { useReducedMotion } from "motion/react";
import type { GuideReply } from "../../lib/guide";
import { titleTier } from "../../lib/day";
import { useTalk } from "../../lib/use-guide";
import { Phosphor } from "../icons";
import "./Balloon.css";

/** O que o balão diz: `key` muda com o assunto e faz o agente digitar de novo. */
export interface Voice {
  key: string;
  text: string;
}

/** A frase letra a letra. O que ainda não apareceu já ocupa o lugar: nada pula, e o leitor de tela lê tudo de uma vez. */
export function TypedText({ text, shown }: { text: string; shown: number }) {
  if (shown >= text.length) return text;
  return (
    <>
      {text.slice(0, shown)}
      <span className="talk-rest">{text.slice(shown)}</span>
    </>
  );
}

/** Os três pontos de quem está digitando. */
export function TalkDots() {
  return (
    <span className="talk-dots" aria-hidden="true">
      <i />
      <i />
      <i />
    </span>
  );
}

/**
 * O balão do agente, com a ponta voltada para a mesa: os três pontos, a frase sendo digitada e, pronta, um botão que
 * abre os motivos (`onOpen`). `onSpoken` avisa que acabou de falar agora (não quando a frase já tinha sido dita).
 */
export function Balloon({
  id,
  voice,
  onOpen,
  onSpoken,
}: {
  id: string;
  voice: Voice;
  onOpen?: () => void;
  onSpoken?: () => void;
}) {
  const { phase, shown } = useTalk(voice.key, voice.text, !!useReducedMotion());
  const isTalking = phase !== "done";
  const wasTalking = useRef(false);
  const spoken = useRef(onSpoken);
  useEffect(() => {
    spoken.current = onSpoken;
  });
  useEffect(() => {
    if (!isTalking && wasTalking.current) spoken.current?.();
    wasTalking.current = isTalking;
  }, [isTalking, voice.key]);
  const line = (
    <>
      {phase === "dots" && <TalkDots />}
      <span className="talk-text">
        <TypedText text={voice.text} shown={phase === "dots" ? 0 : shown} />
      </span>
    </>
  );
  return (
    <h2 id={id} className="table-say balloon" data-length={titleTier(voice.text)} data-phase={phase}>
      {onOpen ? (
        <button type="button" className="say-btn" aria-haspopup="dialog" onClick={onOpen}>
          {line}
        </button>
      ) : (
        <span className="say-btn">{line}</span>
      )}
    </h2>
  );
}

/**
 * O lugar do balão tem a altura da fala, sem sobra em cima. Enquanto o agente só comenta um registro (`isAside`), a
 * altura da fala fica guardada: a mesa não foge do dedo de quem está tocando no copo.
 */
export function BalloonPlace({ isAside, children }: { isAside: boolean; children: ReactNode }) {
  const place = useRef<HTMLDivElement>(null);
  const height = useRef(0);
  useLayoutEffect(() => {
    if (!isAside && place.current) height.current = place.current.offsetHeight;
  });
  return (
    <div ref={place} className="balloon-place" style={isAside ? { minHeight: height.current } : undefined}>
      {children}
    </div>
  );
}

/** O agente lendo o que a pessoa acabou de contar: o balão só com os três pontos. */
export function Thinking() {
  return (
    <p className="table-say balloon" data-phase="dots" role="status">
      <span className="say-btn">
        <TalkDots />
        <span className="sr-only">Lendo sua mensagem</span>
      </span>
    </p>
  );
}

/** As respostas de um toque, que chegam quando o agente termina de falar. O lugar delas já fica guardado. */
export function Replies({
  replies,
  isReady,
  isBusy,
  onReply,
}: {
  replies: readonly GuideReply[];
  isReady: boolean;
  isBusy: boolean;
  onReply: (reply: GuideReply) => void;
}) {
  return (
    <div className="balloon-replies" data-ready={isReady} role="group" aria-label="Responder ao agente" data-testid="guide-replies">
      {replies.map((reply, index) => (
        <button
          key={`${reply.kind}:${reply.label}`}
          type="button"
          className={index === 0 ? "table-pill is-main" : "table-pill"}
          disabled={isBusy}
          onClick={() => onReply(reply)}
        >
          <Phosphor name={reply.icon} size={22} />
          {reply.label}
        </button>
      ))}
    </div>
  );
}
