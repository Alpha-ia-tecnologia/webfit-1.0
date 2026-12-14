import { useState } from "react";
import { ChevronRight, Phosphor } from "../icons";
import { useApp } from "../../lib/context";
import {
  attentionItems,
  PROFILE_HUB_COPY,
  profileSections,
  type AttentionItem,
} from "../../lib/profile-summary";
import { GROUP_ICON } from "../anamnese/icons";
import { IconTile } from "../IconTile";
import { ProfileSectionSheet } from "./ProfileSectionSheet";

/** O que pede confirmação, uma linha por assunto (nunca em vermelho): o toque leva à pergunta ou à balança. */
export function ProfileAttention() {
  const { state, navigate, openAnamneseSection } = useApp();
  const items = state.profile ? attentionItems(state.profile) : [];
  if (!items.length) return null;
  const act = ({ target }: AttentionItem) =>
    target.kind === "section" ? openAnamneseSection(target.index) : navigate("evolucao");
  return (
    <ul className="space-alerts" aria-label={PROFILE_HUB_COPY.attention}>
      {items.map((item) => (
        <li key={item.key}>
          <button type="button" aria-label={`${item.actionAria}. ${item.text}`} onClick={() => act(item)}>
            <Phosphor name={item.target.kind === "measure" ? "ruler" : "warningCircle"} size={24} />
            {item.short}
            <Phosphor name="caretRight" size={18} />
          </button>
        </li>
      ))}
    </ul>
  );
}

/** As 7 etapas da anamnese em linhas: o toque abre as respostas da etapa; "Revisar tudo" abre o fluxo inteiro. */
export function ProfileSectionList() {
  const { state, navigate } = useApp();
  const [open, setOpen] = useState<number | null>(null);
  const profile = state.profile;
  if (!profile) return null;
  const cards = profileSections(profile, state.measurements);
  return (
    <div className="profile-hub-list">
      <ul className="profile-hub-grid">
        {cards.map((card) => {
          const titleId = `profile-hub-${card.index}-title`;
          const detailsId = `profile-hub-${card.index}-details`;
          return (
            <li key={card.index}>
              <button
                type="button"
                className="profile-hub-card"
                aria-haspopup="dialog"
                aria-labelledby={titleId}
                aria-describedby={detailsId}
                onClick={() => setOpen(card.index)}
              >
                <IconTile tone={card.tone} size="md" icon={GROUP_ICON[card.icon]} />
                <span className="profile-hub-text">
                  <span id={titleId} className="profile-hub-title">
                    {card.title}
                  </span>
                  <span id={detailsId} className="profile-hub-highlights">
                    {card.highlights.map((text) => (
                      <span key={text}>{text}</span>
                    ))}
                  </span>
                </span>
                <ChevronRight
                  className="profile-hub-chevron"
                  size={18}
                  aria-hidden="true"
                />
              </button>
            </li>
          );
        })}
      </ul>
      <button
        type="button"
        className="link-btn profile-hub-review"
        onClick={() => navigate("anamnese")}
      >
        {PROFILE_HUB_COPY.reviewAll}
      </button>
      {open !== null && (
        <ProfileSectionSheet index={open} onClose={() => setOpen(null)} />
      )}
    </div>
  );
}
