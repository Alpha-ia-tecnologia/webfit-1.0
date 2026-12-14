import { TACO_TOTAL, TACO_URL, TBCA_TOTAL, TBCA_URL } from "../../lib/food-catalog";
import { fmtNumber } from "../../lib/format";
import { Modal } from "../UI";

/** "De onde vêm os valores" (ⓘ da seção "Tabela TACO"): a fonte e o aviso das medidas caseiras. */
export function TacoInfoModal({ onClose }: { onClose: () => void }) {
  return (
    <Modal title="De onde vêm os valores" onClose={onClose}>
      <p>
        {fmtNumber(TACO_TOTAL)} alimentos da{" "}
        <a href={TACO_URL} target="_blank" rel="noreferrer">
          TACO · NEPA/UNICAMP, 4ª edição (2011)
        </a>{" "}
        e {fmtNumber(TBCA_TOTAL)} alimentos do dia a dia que ela não tem, da{" "}
        <a href={TBCA_URL} target="_blank" rel="noreferrer">
          TBCA · USP/FoRC
        </a>
        , com a composição por 100 g.
      </p>
      <p className="hint">
        As medidas caseiras (colher, concha, unidade) são aproximadas. Quando puder, confira na
        balança e ajuste os gramas.
      </p>
    </Modal>
  );
}
