import { useEffect, useRef, useState } from "react";
import { useApp, type EspacoTab } from "../lib/context";
import { SETTINGS_TAB } from "../lib/copy";
import { localDate } from "../lib/domain";
import { exportBackup, readLastBackup } from "../lib/storage";
import { DocumentsTab } from "./espaco/DocumentsTab";
import { GoalRing } from "./espaco/GoalRing";
import { PersonRow } from "./espaco/PersonRow";
import { ProfileAttention } from "./espaco/ProfileHub";
import { SettingsTab } from "./espaco/SettingsTab";
import { SpaceFacts } from "./espaco/SpaceFacts";
import { SpaceTools } from "./espaco/SpaceTools";
import { useGoalDraft } from "./espaco/useGoalDraft";
import { WaterGoal } from "./espaco/WaterGoal";
import { Phosphor } from "./icons";
import { Page } from "./UI";
import "./espaco/Espaco.css";
import "./espaco/Health.css";
import "./espaco/Space.css";

const TITLE = "Meu espaço";
/** As partes que abrem por cima da frente da tela, com o próprio título no cabeçalho. */
const PART_TITLE: Record<Exclude<EspacoTab, "perfil">, string> = {
  documentos: "Exames e consultas",
  preferencias: SETTINGS_TAB.ariaLabel,
};

/** A frente: a pessoa, as metas que se puxam, o que o app sabe dela em ícones e os atalhos. */
function SpaceFace({ onDocuments }: { onDocuments: () => void }) {
  const { draft, change, save } = useGoalDraft();
  const onSave = () => void save();
  return (
    <div className="space">
      <div className="space-side">
        <PersonRow />
        <ProfileAttention />
        <GoalRing draft={draft} onChange={change} onSave={onSave} />
      </div>
      <div className="space-side">
        <WaterGoal draft={draft} onChange={change} onSave={onSave} />
        <SpaceFacts />
        <SpaceTools onDocuments={onDocuments} />
      </div>
    </div>
  );
}

/** Meu espaço: a frente ao toque; exames e ajustes abrem por cima, com voltar no cabeçalho. */
export function ScreenEspaco() {
  const { state, espacoTab, clearEspacoTab } = useApp();
  // Pedido de fora (ex.: "+ → Exame" do chat): a parte vale uma vez e o pedido é limpo.
  const [tab, setTab] = useState<EspacoTab>(espacoTab ?? "perfil");
  const [lastBackup, setLastBackup] = useState(readLastBackup);
  const back = useRef<HTMLButtonElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  useEffect(() => {
    if (!espacoTab) return;
    setTab(espacoTab);
    clearEspacoTab();
  }, [espacoTab, clearEspacoTab]);
  const exportData = () => {
    exportBackup(state, `webfit-jornada-${localDate()}.json`);
    setLastBackup(readLastBackup());
  };
  const open = (next: EspacoTab) => {
    opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setTab(next);
    window.scrollTo({ top: 0, behavior: "instant" });
    requestAnimationFrame(() => back.current?.focus({ preventScroll: true }));
  };
  const close = () => {
    const key = opener.current?.dataset.tool;
    setTab("perfil");
    window.scrollTo({ top: 0, behavior: "instant" });
    if (key) requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-tool="${key}"]`)?.focus());
  };
  if (tab === "perfil")
    return (
      <Page
        title={TITLE}
        header={{
          actions: (
            <button
              type="button"
              className="icon-btn"
              data-tool="ajustes"
              aria-label={SETTINGS_TAB.ariaLabel}
              onClick={() => open("preferencias")}
            >
              <Phosphor name="slidersHorizontal" size={24} />
            </button>
          ),
        }}
      >
        <SpaceFace onDocuments={() => open("documentos")} />
      </Page>
    );
  const title = PART_TITLE[tab];
  return (
    <Page
      title={title}
      header={{
        title,
        lead: (
          <button ref={back} type="button" className="icon-btn space-back" aria-label={`Voltar para ${TITLE}`} onClick={close}>
            <Phosphor name="arrowLeft" size={24} />
          </button>
        ),
        actions: tab === "preferencias" && (
          <button type="button" className="icon-btn" aria-label="Exportar meus dados" onClick={exportData}>
            <Phosphor name="downloadSimple" size={24} />
          </button>
        ),
      }}
    >
      <div className="espaco-panel">
        {tab === "documentos" ? <DocumentsTab /> : <SettingsTab lastBackup={lastBackup} onExport={exportData} />}
      </div>
    </Page>
  );
}
