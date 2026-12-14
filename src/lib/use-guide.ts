import { useEffect, useMemo, useRef, useState } from "react";
import type { AppState } from "../types";
import { letterDelay, peekTalk, PEEK_TIMING, reactionTo, TALK_TIMING, todayEntries, type GuideReaction } from "./guide";
import { localDate } from "./dates";

/**
 * O ritmo do balão (web e app): os três pontos, a frase letra a letra e o comentário do que acabou de ser registrado.
 * Só hooks do React, sem DOM. A memória vale enquanto o app está aberto: ao reabrir, o agente fala de novo.
 */

const told = new Set<string>();
export const wasTold = (key: string): boolean => told.has(key);
export const markTold = (key: string): void => void told.add(key);

/** Registros que o agente já viu, por dia; null antes da primeira leitura. */
let seen: { date: string; ids: Set<string> } | null = null;

export type TalkPhase = "dots" | "typing" | "done";
export interface TalkProgress {
  phase: TalkPhase;
  /** Quantos caracteres da frase já apareceram. */
  shown: number;
}

/**
 * Quanto da frase já apareceu. Uma frase já dita (ou com "reduzir movimento") aparece inteira. `key` muda quando o
 * assunto muda; trocar só o texto do mesmo assunto não digita de novo.
 */
export function useTalk(key: string, text: string, isStill: boolean): TalkProgress {
  const [progress, setProgress] = useState<{ key: string; phase: TalkPhase; shown: number }>(() => ({
    key,
    phase: isStill || wasTold(key) ? "done" : "dots",
    shown: 0,
  }));
  if (progress.key !== key) setProgress({ key, phase: isStill || wasTold(key) ? "done" : "dots", shown: 0 });
  const { phase } = progress;
  const size = text.length;
  useEffect(() => {
    if (phase === "done") {
      markTold(key);
      return;
    }
    if (phase === "dots") {
      const wait = setTimeout(() => setProgress((p) => (p.key === key ? { ...p, phase: "typing" } : p)), TALK_TIMING.dotsMs);
      return () => clearTimeout(wait);
    }
    // Frases longas andam mais de uma letra por passo: o passo nunca é menor que um quadro da tela.
    const letter = letterDelay(size);
    const perTick = Math.max(1, Math.ceil(TALK_TIMING.letterMs / letter));
    const timer = setInterval(
      () =>
        setProgress((p) => {
          if (p.key !== key || p.phase !== "typing") return p;
          const shown = p.shown + perTick;
          return shown >= size ? { key, phase: "done", shown: size } : { ...p, shown };
        }),
      letter * perTick,
    );
    return () => clearInterval(timer);
  }, [key, phase, size]);
  return { phase, shown: phase === "done" ? size : progress.shown };
}

/**
 * O comentário do último registro novo, por alguns segundos; null no resto do tempo. Desfazer o registro cala o
 * comentário na hora.
 */
export function useReaction(state: AppState, now: Date): GuideReaction | null {
  const today = localDate(now);
  const entries = useMemo(() => todayEntries(state, today), [state, today]);
  const [fresh, setFresh] = useState<string | null>(null);
  const clock = useRef(now);
  clock.current = now;
  useEffect(() => {
    if (seen?.date !== today) {
      seen = { date: today, ids: new Set(entries.map((e) => e.id)) };
      return;
    }
    const added = entries.filter((e) => !seen!.ids.has(e.id));
    for (const entry of added) seen.ids.add(entry.id);
    const last = added.at(-1);
    // Vários de uma vez vêm de outro aparelho: nada a comentar.
    if (added.length === 1 && last && reactionTo(state, last, clock.current)) setFresh(last.id);
  }, [entries, state, today]);
  const entry = fresh === null ? undefined : entries.find((e) => e.id === fresh);
  const reaction = entry ? reactionTo(state, entry, now) : null;
  const length = reaction?.text.length ?? 0;
  useEffect(() => {
    if (fresh === null) return;
    const total = TALK_TIMING.dotsMs + letterDelay(length) * length + TALK_TIMING.reactionMs;
    const done = setTimeout(() => setFresh(null), total);
    return () => clearTimeout(done);
  }, [fresh, length]);
  return reaction;
}

/**
 * O balão de quem está em outra tela: aparece só com um passo na hora que o agente ainda não disse, uma vez, e se
 * recolhe sozinho. No Hoje (`isHome`) a mesma fala já está no alto da tela: conta como dita. `isPaused`: uma folha ou o
 * teclado está aberto.
 */
export function usePeek(state: AppState, now: Date, where: { isHome: boolean; isPaused: boolean }) {
  const { isHome, isPaused } = where;
  const talk = peekTalk(state, now);
  const key = talk?.key ?? null;
  const [open, setOpen] = useState<string | null>(null);
  useEffect(() => {
    if (!key || isPaused) return;
    if (isHome) {
      markTold(key);
      return;
    }
    if (wasTold(key)) return;
    const wait = setTimeout(() => {
      setOpen(key);
    }, PEEK_TIMING.waitMs);
    return () => clearTimeout(wait);
  }, [key, isHome, isPaused]);
  const isOpen = open !== null && open === key && !isHome && !isPaused;
  useEffect(() => {
    if (open === null) return;
    const leave = setTimeout(() => {
      markTold(open);
      setOpen(null);
    }, PEEK_TIMING.stayMs);
    return () => clearTimeout(leave);
  }, [open]);
  const close = () => {
    if (open) markTold(open);
    setOpen(null);
  };
  return { talk: isOpen ? talk : null, close };
}

/** Uma resposta da conversa só é digitada quando acabou de chegar; as antigas já estão escritas. */
const TURN_FRESH_MS = 4000;
export function useTurnTalk(message: { id: string; timestamp: string }, text: string, isStill: boolean): TalkProgress {
  const [isFresh] = useState(() => Math.abs(Date.now() - Date.parse(message.timestamp)) < TURN_FRESH_MS);
  return useTalk(`turno:${message.id}`, text, isStill || !isFresh);
}
