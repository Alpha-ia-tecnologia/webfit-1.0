import { useEffect, useRef, useState, type ReactNode } from "react";
import type { TableAct, TableButton, TableDock } from "../../lib/table-voice";
import { Phosphor } from "../icons";

type OnAct = (act: TableAct) => void;

function DockButton({ button, isMain, state, onAct }: { button: TableButton; isMain?: boolean; state?: "listening"; onAct: OnAct }) {
  return (
    <button
      type="button"
      className={isMain ? "dock-main" : "dock-side"}
      data-state={state}
      aria-label={button.label}
      aria-current={button.isCurrent || undefined}
      disabled={button.isDisabled}
      onClick={() => onAct(button.act)}
    >
      <Phosphor name={button.icon} size={isMain ? 38 : 29} />
    </button>
  );
}

/** A barra da mesa: uma ação principal no meio e as outras dos lados, sempre no mesmo lugar do polegar. */
export function Dock({
  before,
  main,
  after,
  isListening,
  onAct,
  children,
}: TableDock & {
  isListening: boolean;
  onAct: OnAct;
  /** O campo de escrever, por cima dos botões. */
  children?: ReactNode;
}) {
  return (
    <div className="dock" role="group" aria-label="Ações da mesa">
      <div className="dock-duo">
        {before.map((button) => (
          <DockButton key={button.label} button={button} onAct={onAct} />
        ))}
      </div>
      <DockButton button={main} isMain onAct={onAct} state={isListening ? "listening" : undefined} />
      <div className="dock-duo">
        {after.map((button) => (
          <DockButton key={button.label} button={button} onAct={onAct} />
        ))}
      </div>
      {children}
    </div>
  );
}

/** Escrever na própria mesa; o balão à esquerda abre a conversa inteira. */
export function DockInput({
  value,
  isBusy,
  onChange,
  onSend,
  onChat,
  onClose,
}: {
  value: string;
  isBusy: boolean;
  onChange: (value: string) => void;
  onSend: () => void;
  onChat: () => void;
  onClose: () => void;
}) {
  const form = useRef<HTMLFormElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [opener] = useState(() => document.activeElement as HTMLElement | null);
  useEffect(() => {
    input.current?.focus();
  }, []);
  const close = () => {
    onClose();
    requestAnimationFrame(() => opener?.isConnected && opener.focus());
  };
  return (
    <form
      ref={form}
      className="dock-input"
      onSubmit={(event) => {
        event.preventDefault();
        if (value.trim() && !isBusy) onSend();
      }}
    >
      <button type="button" className="dock-chat" aria-label="Abrir a conversa" onClick={onChat}>
        <Phosphor name="chatText" size={26} />
      </button>
      <input
        ref={input}
        aria-label="Mensagem para o agente"
        placeholder="comi 2 ovos e pão"
        enterKeyHint="send"
        autoComplete="off"
        maxLength={1000}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Escape") close();
        }}
      />
      {value.trim() ? (
        <button type="submit" className="dock-send" aria-label="Enviar" disabled={isBusy}>
          <Phosphor name="arrowUp" size={26} />
        </button>
      ) : (
        <button type="button" className="dock-send is-quiet" aria-label="Fechar o campo" onClick={close}>
          <Phosphor name="x" size={26} />
        </button>
      )}
    </form>
  );
}
