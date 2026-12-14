import { useLayoutEffect, useRef, useState } from "react";
import type { ToastMessage } from "../types";

/** O comentário do balão e o aviso nascem do mesmo registro, quase juntos: mais longe que isto, são de coisas diferentes. */
const TOGETHER_MS = 1000;

/**
 * No Hoje o balão já comenta o que acabou de ser anotado: a faixa do aviso só repetiria a frase, por cima do copo e das
 * comidas. Enquanto vale, o "Desfazer" fica no fio do dia, ao lado do registro que acabou de pousar. Um aviso de outra
 * coisa (um combinado excluído, a ordem dos atalhos) continua na faixa, mesmo com o balão falando.
 * Devolve o aviso cujo "Desfazer" virou botão, ou null.
 */
export function useInlineUndo({
  toast,
  toldKey,
  isActive = true,
  setToastInline,
}: {
  toast: ToastMessage | null;
  /** O que o balão está contando; null quando não é um registro. */
  toldKey: string | null;
  /** A tela está aberta (no app as abas continuam montadas). */
  isActive?: boolean;
  setToastInline: (isInline: boolean) => void;
}): ToastMessage | null {
  const [told, setTold] = useState<string | null>(null);
  const id = toast?.type === "success" ? toast.id : null;
  const toastAt = useRef(0);
  const toldAt = useRef(0);
  useLayoutEffect(() => {
    toastAt.current = Date.now();
  }, [id]);
  useLayoutEffect(() => {
    toldAt.current = Date.now();
  }, [toldKey]);
  useLayoutEffect(() => {
    if (id && toldKey && Math.abs(toastAt.current - toldAt.current) < TOGETHER_MS) setTold(id);
  }, [id, toldKey]);
  const isInline = isActive && id !== null && id === told;
  useLayoutEffect(() => {
    setToastInline(isInline);
    return () => setToastInline(false);
  }, [isInline, setToastInline]);
  return isInline && toast?.action ? toast : null;
}
