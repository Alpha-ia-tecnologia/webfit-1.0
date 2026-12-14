import { useCallback, useEffect, useRef, useState } from "react";
import { useApp } from "../../lib/context";
import type { ManualGoals } from "../../lib/domain";
import { commitManualGoals } from "../../lib/space";

/** Espera depois do último toque em − e + (ou das setas) antes de salvar tudo de uma vez. */
const SAVE_DELAY = 900;

/**
 * Metas mudadas com o dedo: a tela acompanha na hora e a gravação vem quando a pessoa solta (`save`) ou para de tocar,
 * com um só "Desfazer". Sair da tela no meio do caminho também salva.
 */
export function useGoalDraft() {
  const { commit } = useApp();
  const [draft, setDraft] = useState<Partial<ManualGoals>>({});
  const pending = useRef<Partial<ManualGoals>>({});
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const latest = useRef(commit);
  useEffect(() => {
    latest.current = commit;
  }, [commit]);
  const save = useCallback(async () => {
    clearTimeout(timer.current);
    const goals = pending.current;
    if (!Object.keys(goals).length) return;
    pending.current = {};
    await commitManualGoals(latest.current, goals, "Metas atualizadas.");
    // O que mudou enquanto salvava continua na tela, à espera da própria gravação.
    setDraft(pending.current);
  }, []);
  useEffect(() => () => void save(), [save]);
  const change = useCallback(
    (goals: Partial<ManualGoals>, isHeld = false) => {
      pending.current = { ...pending.current, ...goals };
      setDraft(pending.current);
      clearTimeout(timer.current);
      if (!isHeld) timer.current = setTimeout(() => void save(), SAVE_DELAY);
    },
    [save],
  );
  return { draft, change, save };
}
