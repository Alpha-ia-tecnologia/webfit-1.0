import { useRef } from "react";
import type { PhosphorName } from "../design/phosphor";
import type { ScreenType } from "../types";
import { COPY } from "../lib/copy";
import { QUICK_LOG_SHORTCUT } from "../lib/shortcuts";
import { Phosphor } from "./icons";
import { useIsPhone } from "./useIsPhone";
import { useQuickLogShortcut } from "./useQuickLogShortcut";
import "./BottomNav.css";

type Props = {
  currentScreen: ScreenType;
  onNavigate: (s: ScreenType) => void;
  /** Recebe o botão que abriu: no desktop, o registro rápido aparece como popover ao lado dele. */
  onToggleQuickMenu: (trigger: HTMLElement) => void;
  isQuickMenuOpen: boolean;
};

type Tab = readonly [screen: ScreenType, label: string, short: string, icon: PhosphorName];
/** [tela, nome acessível e rótulo no desktop, rótulo curto na barra inferior, ícone] */
const HOME: Tab = ["hoje", "Hoje", "Hoje", "forkKnife"];
const DIARY: Tab = ["diario", "Diário", "Diário", "bookOpen"];
const AGENT: Tab = ["agente", COPY.agent, "Agente", "chatCircle"];
const EVOLUTION: Tab = ["evolucao", "Evolução", "Evolução", "chartBar"];
const SPACE: Tab = ["espaco", "Meu espaço", "Espaço", "user"];
const SIDE: readonly Tab[] = [HOME, DIARY, AGENT, EVOLUTION, SPACE];
/** No celular, a mesa fica no meio, onde o polegar já está. */
const BAR: readonly Tab[] = [EVOLUTION, AGENT, HOME, DIARY, SPACE];

/**
 * Navegação do app. No celular, uma barra só de ícones com a mesa no meio; no Hoje ela dá lugar à barra da própria mesa
 * (mesa/Dock.tsx), que tem o mesmo botão grande no mesmo ponto. No desktop, a barra lateral com os nomes.
 */
export function BottomNav({
  currentScreen,
  onNavigate,
  onToggleQuickMenu,
  isQuickMenuOpen,
}: Props) {
  const isPhone = useIsPhone();
  const addRef = useRef<HTMLButtonElement>(null);
  // Tecla N: abre pelo botão da barra lateral.
  useQuickLogShortcut(() => {
    if (!isQuickMenuOpen && addRef.current) onToggleQuickMenu(addRef.current);
  });
  if (isPhone && currentScreen === "hoje") return null;
  return (
    <nav className="navigation" aria-label="Navegação principal">
      {(isPhone ? BAR : SIDE).map(([screen, label, short, icon]) => {
        const isActive = currentScreen === screen;
        return (
          <button
            key={screen}
            className={["nav-item", isActive ? "active" : "", isPhone && screen === "hoje" ? "is-table" : ""].filter(Boolean).join(" ")}
            aria-label={label}
            aria-current={isActive ? "page" : undefined}
            title={label}
            onClick={() => onNavigate(screen)}
          >
            <Phosphor name={icon} size={28} weight={isActive ? "regular" : "light"} />
            <span className="nav-text-full">{label}</span>
            <span className="nav-text-short">{short}</span>
          </button>
        );
      })}
      {!isPhone && (
      <button
        ref={addRef}
        type="button"
        className="btn nav-add"
        aria-keyshortcuts={QUICK_LOG_SHORTCUT}
        aria-expanded={isQuickMenuOpen}
        aria-haspopup="dialog"
        onClick={(e) => onToggleQuickMenu(e.currentTarget)}
      >
        <Phosphor name="plus" size={20} />
        {COPY.quickLog}
        {/* Dica visual do atalho, fora do nome acessível (continua "Registro rápido"). */}
        <kbd className="nav-kbd" aria-hidden="true">
          {QUICK_LOG_SHORTCUT}
        </kbd>
      </button>
      )}
    </nav>
  );
}
