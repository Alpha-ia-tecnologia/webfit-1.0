import * as Speech from "expo-speech";
import Storage from "expo-sqlite/kv-store";
import { useCallback, useEffect, useState } from "react";
import { SPEAK_REPLIES_KEY } from "@shared/lib/chat-view";

const hush = () => void Speech.stop().catch(() => undefined);

/** As respostas lidas em voz alta pela voz do próprio aparelho. Nasce desligado e a escolha fica nele. */
export function useSpokenReplies() {
  const [isOn, setOn] = useState(() => {
    try {
      return Storage.getItemSync(SPEAK_REPLIES_KEY) === "sim";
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
      Storage.setItemSync(SPEAK_REPLIES_KEY, next ? "sim" : "nao");
    } catch {
      // Sem armazenamento: vale até fechar o app.
    }
  };
  const say = useCallback(
    (text: string) => {
      if (!isOn || !text.trim()) return;
      hush();
      Speech.speak(text.slice(0, Speech.maxSpeechInputLength), { language: "pt-BR" });
    },
    [isOn],
  );
  return { isOn, toggle, say, hush };
}
