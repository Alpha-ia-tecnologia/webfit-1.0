import { waterGlasses } from "../../lib/diary-day";

/**
 * A água do dia em copos: a meta dividida em 10; sem meta, copos de 250 ml. Só desenho: o total está escrito ao lado e
 * no nome da linha. Acima da meta todos ficam cheios, sem alerta.
 */
export function WaterGlasses({ totalMl, goalMl }: { totalMl: number; goalMl: number | null }) {
  const { filled, total } = waterGlasses(totalMl, goalMl);
  return (
    <span className="diary-water-glasses" aria-hidden="true">
      {Array.from({ length: total }, (_, i) => (
        <i key={i} className={i < filled ? "is-full" : undefined} />
      ))}
    </span>
  );
}
