import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { AppState } from "react-native";
import type { ManualGoals } from "@shared/lib/domain";
import { commitManualGoals } from "@shared/lib/space";
import { useApp } from "@/state/app-context";

/** Espera depois do último toque em − e + (ou no leitor de tela) antes de salvar tudo de uma vez. */
const SAVE_DELAY = 900;

/**
 * Metas mudadas com o dedo (useGoalDraft do web): a tela acompanha na hora e a gravação vem quando a pessoa solta
 * (`save`) ou para de tocar, com um só "Desfazer". Sair da tela ou do app no meio do caminho também salva.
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
  // As abas continuam montadas: trocar de aba ou abrir outra tela também é sair daqui.
  useFocusEffect(useCallback(() => () => void save(), [save]));
  useEffect(() => {
    const away = AppState.addEventListener("change", (next) => {
      if (next !== "active") void save();
    });
    return () => away.remove();
  }, [save]);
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

/** O que o anel e os copos recebem do rascunho. */
export interface GoalDraftProps {
  draft: Partial<ManualGoals>;
  onChange: (goals: Partial<ManualGoals>, isHeld?: boolean) => void;
  onSave: () => void;
}
