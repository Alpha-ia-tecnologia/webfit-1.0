import { useEffect, useId, useRef, type ReactNode } from "react";
import { Camera, FileText, Phosphor, Plus, Refrigerator, ScanSearch } from "../icons";
import type { ChatSuggestion } from "../../lib/agent-presentation";
import { OverflowMenu } from "../OverflowMenu";
import { useVoice } from "./useVoice";

export const MAX_INPUT = 6000;
const COUNTER_FROM = MAX_INPUT * 0.8;
/** O botão de enviar vira microfone no mesmo lugar: um toque duplo no envio não pode abrir o ditado. */
const MIC_REST_MS = 700;

/**
 * Barra fixa do chat: "+" redondo (foto do prato, exame, despensa, análise do perfil), o campo em pílula e um botão
 * só à direita. Com o campo vazio ele é o microfone, e a fala é enviada sozinha quando a pessoa para; com texto, envia.
 * Os atalhos do app só aparecem quando a última resposta não trouxe sugestões nem espera resposta.
 */
export function ChatDock({
  value,
  onChange,
  onSubmit,
  canSend,
  canAskAi,
  notice,
  suggestions,
  onSuggestion,
  onListen,
  onVoiceError,
  onAttachPhoto,
  onOpenExams,
  onOpenPantry,
  onAnalyzeProfile,
}: {
  value: string;
  onChange: (value: string) => void;
  onSubmit: (text: string, isVoice: boolean) => void;
  canSend: boolean;
  /** Há IA para o que a conversa não resolve sozinha ("Analisar meu perfil"). */
  canAskAi: boolean;
  /** Por que a mensagem do campo não foi: fica junto dele, com o texto preservado. */
  notice?: ReactNode;
  suggestions: ChatSuggestion[];
  onSuggestion: (suggestion: ChatSuggestion) => void;
  /** A pessoa começou a falar: a leitura em voz alta se cala. */
  onListen: () => void;
  onVoiceError: (message: string) => void;
  /** Foto do prato escolhida pelo "+": vai para Registrar refeição (nunca para a conversa). */
  onAttachPhoto: (file: File) => void;
  onOpenExams: () => void;
  onOpenPantry: () => void;
  /** "+" → Analisar meu perfil: envia o pedido pronto; só habilitado com a IA disponível. */
  onAnalyzeProfile: () => void;
}) {
  const box = useRef<HTMLTextAreaElement>(null);
  const photoInput = useRef<HTMLInputElement>(null);
  const hintId = useId();
  const lastSent = useRef(0);
  const submit = (text: string, isVoice: boolean) => {
    if (!text.trim() || !canSend) return;
    lastSent.current = Date.now();
    onSubmit(text, isVoice);
  };
  const voice = useVoice({
    // Sem poder enviar agora, a fala fica escrita no campo.
    onSaid: (text) => (canSend ? submit(text, true) : onChange(text)),
    onPart: onChange,
    onError: onVoiceError,
  });
  const listen = () => {
    if (Date.now() - lastSent.current < MIC_REST_MS) return;
    onListen();
    voice.start();
  };
  const isMic = voice.isSupported && !value.trim();
  // O campo volta à altura inicial quando a mensagem é enviada (valor limpo).
  useEffect(() => {
    if (!value && box.current) box.current.style.height = "";
  }, [value]);
  const resize = (element: HTMLTextAreaElement) => {
    element.style.height = "auto";
    element.style.height = `${Math.min(element.scrollHeight, 140)}px`;
  };
  return (
    <div className="chat-dock">
      {suggestions.length > 0 && (
        <div className="prompt-pills chat-shortcuts" role="group" aria-label="Sugestões">
          {suggestions.map((suggestion) => (
            <button
              key={suggestion.label}
              type="button"
              className="prompt-pill"
              onClick={() => onSuggestion(suggestion)}
            >
              <Phosphor name={suggestion.icon} size={22} />
              {suggestion.label}
            </button>
          ))}
        </div>
      )}
      {notice}
      {value.length >= COUNTER_FROM && (
        <p className="chat-counter">
          {value.length}/{MAX_INPUT}
        </p>
      )}
      <form
        className="chat-dock-form"
        onSubmit={(e) => {
          e.preventDefault();
          submit(value, false);
        }}
      >
        <OverflowMenu
          icon={Plus}
          label="Mais opções do chat"
          placement="top-start"
          className="chat-plus"
          items={[
            {
              label: "Foto do prato",
              icon: Camera,
              onSelect: () => photoInput.current?.click(),
            },
            { label: "Exame", icon: FileText, onSelect: onOpenExams },
            { label: "Despensa", icon: Refrigerator, onSelect: onOpenPantry },
            {
              label: "Analisar meu perfil",
              icon: ScanSearch,
              disabled: !canAskAi,
              onSelect: onAnalyzeProfile,
            },
          ]}
        />
        <input
          ref={photoInput}
          className="chat-file"
          type="file"
          accept="image/jpeg,image/png,image/webp"
          tabIndex={-1}
          aria-hidden="true"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file) onAttachPhoto(file);
          }}
        />
        {voice.isListening ? (
          <div className="chat-field is-listening">
            <span className="listen-bars" aria-hidden="true">
              <i />
              <i />
              <i />
              <i />
            </span>
            <p>{voice.heard || "Ouvindo"}</p>
            <button type="button" className="icon-btn chat-mic" aria-label="Cancelar ditado" onClick={voice.cancel}>
              <Phosphor name="x" size={22} />
            </button>
          </div>
        ) : (
          <div className="chat-field">
            <textarea
              ref={box}
              aria-label="Mensagem para o agente"
              aria-describedby={hintId}
              placeholder="Mensagem"
              rows={1}
              maxLength={MAX_INPUT}
              value={value}
              onChange={(e) => {
                onChange(e.target.value);
                resize(e.target);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey && canSend) {
                  e.preventDefault();
                  submit(value, false);
                }
              }}
            />
          </div>
        )}
        {voice.isListening ? (
          <button key="finish" type="button" className="chat-send" aria-label="Enviar o que falei" onClick={voice.finish}>
            <Phosphor name="arrowUp" size={24} />
          </button>
        ) : isMic ? (
          <button key="mic" type="button" className="chat-send" aria-label="Ditar mensagem" disabled={!canSend} onClick={listen}>
            <Phosphor name="microphone" size={24} />
          </button>
        ) : (
          <button key="send" className="chat-send" aria-label="Enviar mensagem" disabled={!value.trim() || !canSend}>
            <Phosphor name="arrowUp" size={24} />
          </button>
        )}
      </form>
      <p id={hintId} className="sr-only">
        Enter envia; Shift+Enter quebra linha.
        {voice.isSupported ? " O ditado usa o reconhecimento de voz do navegador." : ""}
      </p>
      <p role="status" className="sr-only">
        {voice.isListening ? "Ouvindo. Quando você parar de falar, a mensagem é enviada." : ""}
      </p>
    </div>
  );
}
