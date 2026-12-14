import { ExpoSpeechRecognitionModule, useSpeechRecognitionEvent } from "expo-speech-recognition";
import { useCallback, useEffect, useRef, useState } from "react";
import { VOICE_ERROR } from "@shared/lib/chat-view";

/** Silêncio e cancelamento não são erro: a pessoa só não falou. */
const SILENT_ERRORS = new Set(["aborted", "no-speech", "speech-timeout"]);

/**
 * A fala da pessoa, transcrita pelo reconhecedor do aparelho: as palavras aparecem enquanto ela fala e, quando ela
 * para, `onSaid` recebe a frase. Se o reconhecimento cair no meio, o que deu para ouvir volta por `onPart`, sem enviar.
 * Reage só às sessões que ele mesmo abriu: a aba do agente continua montada enquanto a pessoa dita em "Descrever
 * refeição", e aquele texto não pode cair na conversa.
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
  const [isSupported, setSupported] = useState(false);
  const [isListening, setListening] = useState(false);
  const [heard, setHeard] = useState("");
  const session = useRef<{ text: string; hasFailed: boolean } | null>(null);

  useEffect(() => {
    try {
      setSupported(ExpoSpeechRecognitionModule.isRecognitionAvailable());
    } catch {
      setSupported(false);
    }
  }, []);

  const cancel = useCallback(() => {
    if (!session.current) return;
    session.current = null;
    setListening(false);
    setHeard("");
    try {
      ExpoSpeechRecognitionModule.abort();
    } catch {
      // Sem sessão ativa: nada a encerrar.
    }
  }, []);
  useEffect(() => cancel, [cancel]);

  useSpeechRecognitionEvent("result", (event) => {
    if (!session.current) return;
    const text = event.results[0]?.transcript?.trim();
    if (!text) return;
    session.current.text = text;
    setHeard(text);
  });
  useSpeechRecognitionEvent("error", (event) => {
    if (!session.current) return;
    session.current.hasFailed = true;
    if (!SILENT_ERRORS.has(event.error)) onError(VOICE_ERROR);
  });
  useSpeechRecognitionEvent("end", () => {
    const said = session.current;
    if (!said) return;
    session.current = null;
    setListening(false);
    setHeard("");
    if (said.text) (said.hasFailed ? onPart : onSaid)(said.text);
  });

  const start = async () => {
    if (session.current) return;
    try {
      const permission = await ExpoSpeechRecognitionModule.requestPermissionsAsync();
      if (!permission.granted) return onError(VOICE_ERROR);
      session.current = { text: "", hasFailed: false };
      setHeard("");
      setListening(true);
      ExpoSpeechRecognitionModule.start({ lang: "pt-BR", interimResults: true, continuous: false, addsPunctuation: true });
    } catch {
      // Sem sessão aberta: o botão não pode ficar "dono" e voltar a ouvir as sessões de outra tela.
      session.current = null;
      setListening(false);
      onError(VOICE_ERROR);
    }
  };
  /** Fecha a frase agora, sem esperar o silêncio. */
  const finish = () => ExpoSpeechRecognitionModule.stop();
  return { isSupported, isListening, heard, start, finish, cancel };
}
