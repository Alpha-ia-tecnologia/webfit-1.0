import { useState, type CSSProperties } from "react";
import { careItemsOf } from "../../lib/conditions";
import { useApp } from "../../lib/context";
import { goalsFor, localDate } from "../../lib/domain";
import { sectionIndexOf } from "../../lib/profile-summary";
import { spaceFacts, type SpaceFactTarget } from "../../lib/space-face";
import { CareSheet } from "../CareChips";
import { FoodArt } from "../FoodArt";
import { Phosphor } from "../icons";
import { EssentialSheet } from "./EssentialCard";
import { ProfileSectionSheet } from "./ProfileSectionSheet";
import { TreatmentSheet } from "./TreatmentCard";

const ROW = 5;
/** Uma linha até cinco; depois, duas linhas parecidas em vez de um ícone sozinho embaixo. */
const columnsOf = (count: number) => (count <= ROW ? count : Math.min(ROW, Math.ceil(count / 2)));
const SECTION_FIELD: Partial<Record<SpaceFactTarget, string>> = { avoided: "avoidedFoods", routine: "routine" };

/** O que o app sabe da pessoa, em ícones: alergias e o que evita com a marca de proibido, a caneta e a rotina. */
export function SpaceFacts() {
  const { state } = useApp();
  const [open, setOpen] = useState<SpaceFactTarget | null>(null);
  const p = state.profile!;
  const facts = spaceFacts(state, localDate());
  const close = () => setOpen(null);
  const field = open && SECTION_FIELD[open];
  return (
    <>
      <ul
        className="space-facts"
        aria-label="O que o app sabe"
        data-testid="space-facts"
        style={{ "--columns": columnsOf(facts.length) } as CSSProperties}
      >
        {facts.map((fact) => (
          <li key={fact.key}>
            <button type="button" aria-label={fact.spoken} aria-haspopup="dialog" onClick={() => setOpen(fact.target)}>
              <span>
                {fact.art ? <FoodArt art={fact.art} /> : <Phosphor name={fact.icon} size={32} />}
                {fact.isBanned && (
                  <i>
                    <Phosphor name="prohibit" size={22} />
                  </i>
                )}
              </span>
              <em>{fact.label}</em>
            </button>
          </li>
        ))}
      </ul>
      {open === "essential" && <EssentialSheet onClose={close} />}
      {open === "treatment" && <TreatmentSheet onClose={close} />}
      {open === "care" && <CareSheet items={careItemsOf(goalsFor(p).careNotes)} onClose={close} />}
      {field && <ProfileSectionSheet index={Math.max(0, sectionIndexOf(field))} onClose={close} />}
    </>
  );
}
