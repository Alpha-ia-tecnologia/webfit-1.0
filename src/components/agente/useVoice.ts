import { useEffect, useRef, useState } from "react";
import { VOICE_ERROR } from "../../lib/chat-view";

interface Recognition {
  lang: string;
  interimResults: boolean;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((e: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}
type VoiceWindow = Window & {
  SpeechRecognition?: new () => Recognition;
  webkitSpeechRecognition?: new () => Recognition;
};
/** Silêncio e cancelamento não são erro: a pessoa só não falou. */
const QUIET_ERRORS = ["no-speech", "aborted"];

/**
 * A fala da pessoa, transcrita pelo navegador: as palavras aparecem enquanto ela fala e, quando ela para, `onSaid`
 * recebe a frase. Se o reconhecimento cair no meio, o que deu para ouvir volta por `onPart`, sem enviar.
 */
export function useVoice({
  onSaid,
  onPart,
  onError,
}: {
  onSaid: (text: string) => void;
  onPart: (text: string) => void;
  onError: (message: string) => void;
}) {
  const [isListening, setListening] = useState(false);
  const [heard, setHeard] = useState("");
  const voice = useRef<Recognition | null>(null);
  const callbacks = useRef({ onSaid, onPart });
  useEffect(() => {
    callbacks.current = { onSaid, onPart };
  });
  useEffect(() => () => voice.current?.abort(), []);
  const Voice = (window as VoiceWindow).SpeechRecognition ?? (window as VoiceWindow).webkitSpeechRecognition;

  const start = () => {
    if (!Voice || voice.current) return;
    const recognition = new Voice();
    let text = "";
    let hasFailed = false;
    recognition.lang = "pt-BR";
    recognition.interimResults = true;
    recognition.onresult = ({ results }) => {
      text = Array.from(results, (result) => result[0]?.transcript ?? "")
        .join(" ")
        .replace(/\s+/g, " ")
        .trim();
      setHeard(text);
    };
    recognition.onerror = ({ error }) => {
      hasFailed = true;
      if (!QUIET_ERRORS.includes(error ?? "")) onError(VOICE_ERROR);
    };
    recognition.onend = () => {
      // Cancelada ou fora da tela: `voice` já foi solto e nada é enviado.
      if (voice.current !== recognition) return;
      voice.current = null;
      setListening(false);
      setHeard("");
      if (text) callbacks.current[hasFailed ? "onPart" : "onSaid"](text);
    };
    try {
      recognition.start();
      voice.current = recognition;
      setHeard("");
      setListening(true);
    } catch {
      onError(VOICE_ERROR);
    }
  };
  /** Fecha a frase agora, sem esperar o silêncio. */
  const finish = () => voice.current?.stop();
  const cancel = () => {
    const current = voice.current;
    voice.current = null;
    current?.abort();
    setListening(false);
    setHeard("");
  };
  return { isSupported: Boolean(Voice), isListening, heard, start, finish, cancel };
}
