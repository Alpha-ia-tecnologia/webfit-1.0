import { useReducedMotion } from "motion/react";
import { useRef } from "react";
import { askQuestion, gaugeView, recordRow, undoRecord } from "../../lib/chat-ask";
import { CHAT_GO, isOnlyGauge, isOnlyRecords, METER_ICON, RECORD_ICON, type ChatGo } from "../../lib/chat-view";
import { useApp } from "../../lib/context";
import { localDate } from "../../lib/dates";
import { sectionIndexOf } from "../../lib/profile-summary";
import { useTurnTalk } from "../../lib/use-guide";
import type { ChatMessage, ChatTurn } from "../../types";
import { FoodArt } from "../FoodArt";
import { TalkDots, TypedText } from "../hoje/Balloon";
import { Phosphor } from "../icons";
import { useBodyNumbersHidden } from "../useBodyNumbersHidden";
import { TurnAsk } from "./TurnAsk";
import "./LocalTurn.css";

/** O que foi anotado, uma linha por registro: o desenho, quanto e "Desfazer". */
function TurnRecords({ message, records }: { message: ChatMessage; records: NonNullable<ChatTurn["records"]> }) {
  const { state, commit } = useApp();
  const hideBody = useBodyNumbersHidden();
  const today = localDate();
  return (
    <ul className="turn-records">
      {records.map((record, index) => {
        const { isLive, label, arts, spoken } = recordRow(state, record, today, hideBody);
        return (
          <li key={record.id} data-kind={record.kind} className={isLive ? undefined : "is-undone"}>
            <span className="record-mark" aria-hidden="true">
              {arts.length ? arts.map((art) => <FoodArt key={art} art={art} />) : <Phosphor name={RECORD_ICON[record.kind]} size={24} />}
            </span>
            <span className="record-label">{label}</span>
            {isLive ? (
              <button
                type="button"
                className="icon-btn"
                aria-label={`Desfazer ${spoken}`}
                onClick={() => void commit((s) => undoRecord(s, message.id, index, new Date()), "")}
              >
                <Phosphor name="arrowCounterClockwise" size={22} />
              </button>
            ) : (
              <span className="record-off">Desfeito</span>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** Quanto falta hoje, numa barra com os registros do momento. */
function TurnGauge({ gauge }: { gauge: NonNullable<ChatTurn["gauge"]> }) {
  const { state } = useApp();
  const view = gaugeView(state, gauge, localDate());
  if (!view) return null;
  return (
    <div className="turn-gauge" data-metric={gauge}>
      <Phosphor name={METER_ICON[gauge]} size={24} />
      <span>{view.label}</span>
      {view.left && <span className="turn-gauge-left">{view.left}</span>}
      <span className="turn-gauge-bar" aria-hidden="true">
        <i style={{ width: `${view.percent}%` }} />
      </span>
    </div>
  );
}

/**
 * Uma resposta que o app deu sozinho: a frase curta e o que ela resolve ali mesmo — o registro com "Desfazer", a
 * pergunta que espera o "sim", quanto falta e o caminho do que a conversa não faz.
 */
export function LocalTurn({
  message,
  turn,
  time,
  isLatest,
  hasGauge,
  onReply,
}: {
  message: ChatMessage;
  turn: ChatTurn;
  time: string;
  /** Só a última mensagem mostra respostas prontas. */
  isLatest: boolean;
  hasGauge: boolean;
  onReply: (text: string) => void;
}) {
  const { openAnamneseSection, openEspaco, openInjection } = useApp();
  const hideBody = useBodyNumbersHidden();
  const root = useRef<HTMLElement>(null);
  const ask = turn.ask?.status === "open" ? turn.ask : null;
  const go: Record<Exclude<ChatGo, "samu" | "cvv">, () => void> = {
    alergias: () => openAnamneseSection(Math.max(0, sectionIndexOf("allergies"))),
    metas: () => openEspaco("perfil"),
    aplicacao: () => openInjection(null, "auto"),
    lembretes: () => openEspaco("preferencias"),
  };
  const isDrawn = isOnlyRecords(turn) || (hasGauge && isOnlyGauge(turn));
  const path = turn.go ? CHAT_GO[turn.go] : null;
  const text = ask ? askQuestion(ask, localDate(), hideBody) : message.text;
  // O que a frase sustenta (registro, pergunta, barra) chega quando ela termina; o lugar já está guardado.
  const { phase, shown } = useTurnTalk(message, isDrawn ? "" : text, !!useReducedMotion());
  return (
    <article
      ref={root}
      tabIndex={-1}
      className="chat-row ai local-turn"
      data-testid="chat-turn"
      data-go={turn.go}
      data-phase={phase}
    >
      <p className="sr-only">Seu agente, às {time}</p>
      {phase === "dots" && <TalkDots />}
      <p className={isDrawn ? "sr-only" : ask ? "turn-question" : "turn-say"}>
        {isDrawn ? text : <TypedText text={text} shown={phase === "dots" ? 0 : phase === "done" ? text.length : shown} />}
      </p>
      {!!turn.records?.length && <TurnRecords message={message} records={turn.records} />}
      {ask && <TurnAsk message={message} ask={ask} onDone={() => root.current?.focus({ preventScroll: true })} />}
      {turn.gauge && hasGauge && <TurnGauge gauge={turn.gauge} />}
      {path && turn.go && (
        <div className="turn-go">
          {path.tel ? (
            <a className="table-pill is-main" href={`tel:${path.tel}`}>
              <Phosphor name={path.icon} size={24} />
              {path.label}
            </a>
          ) : (
            <button type="button" className="table-pill" onClick={go[turn.go as keyof typeof go]}>
              <Phosphor name={path.icon} size={24} />
              {path.label}
            </button>
          )}
        </div>
      )}
      {isLatest && !!turn.replies?.length && (
        <div className="turn-go" role="group" aria-label="Respostas prontas">
          {turn.replies.map((text) => (
            <button key={text} type="button" className="table-pill" onClick={() => onReply(text)}>
              {text}
            </button>
          ))}
        </div>
      )}
    </article>
  );
}
