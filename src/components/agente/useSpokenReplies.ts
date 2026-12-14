import { useCallback, useEffect, useState } from "react";
import { SPEAK_REPLIES_KEY } from "../../lib/chat-view";

const synth = (): SpeechSynthesis | null => ("speechSynthesis" in window ? window.speechSynthesis : null);
const hush = () => synth()?.cancel();

/** As respostas lidas em voz alta pelo próprio navegador. Nasce desligado e a escolha fica neste aparelho. */
export function useSpokenReplies() {
  const [isOn, setOn] = useState(() => {
    try {
      return localStorage.getItem(SPEAK_REPLIES_KEY) === "sim";
    } catch {
      return false;
    }
  });
  useEffect(() => hush, []);
  const toggle = () => {
    const next = !isOn;
    setOn(next);
    if (!next) hush();
    try {
      localStorage.setItem(SPEAK_REPLIES_KEY, next ? "sim" : "nao");
    } catch {
      // Sem armazenamento: vale até fechar a página.
    }
  };
  const say = useCallback(
    (text: string) => {
      const voice = synth();
      if (!isOn || !voice || !text.trim()) return;
      voice.cancel();
      const speech = new SpeechSynthesisUtterance(text);
      speech.lang = "pt-BR";
      voice.speak(speech);
    },
    [isOn],
  );
  return { isSupported: synth() !== null, isOn, toggle, say, hush };
}
