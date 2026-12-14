import { DAY_PLATE, plateAngles, platePoint } from "../lib/day-plate";
import type { FoodArt as FoodArtName } from "../lib/food-art";
import { FoodArt } from "./FoodArt";
import { LogoMark } from "./Logo";
import "./TableArt.css";

/** Um dia de comida: café, almoço, lanche e jantar, nos lugares em que aparecem no prato do Hoje. */
const DAY: readonly (readonly FoodArtName[])[] = [
  ["hot-beverage", "bread"],
  ["cooked-rice", "beans", "leafy-green"],
  ["banana"],
  ["fish", "broccoli"],
];
/** Nível do copo no desenho (a água abre do centro até a borda). */
const CUP_LEVEL = 0.72;
const percentOfPlate = (n: number) => `${(n / DAY_PLATE.size) * 100}%`;

/** A mesa do Hoje como desenho de abertura: o prato servido, com a marca no miolo, e o copo. Só enfeite. */
export function TableArt() {
  const angles = plateAngles(DAY.map((arts) => arts.length));
  return (
    <div className="cloth day-table-cloth table-art" aria-hidden="true">
      <div className="day-plate">
        {DAY.flatMap((arts, i) =>
          arts.map((art, at) => {
            const spot = platePoint(angles[i]![at]!);
            return (
              <span key={art} className="day-food" style={{ left: percentOfPlate(spot.x), top: percentOfPlate(spot.y) }}>
                <FoodArt art={art} />
              </span>
            );
          }),
        )}
        <div className="day-plate-center">
          <LogoMark size={64} />
        </div>
      </div>
      <div className="day-cup">
        <i style={{ transform: `scale(${CUP_LEVEL})` }} />
      </div>
    </div>
  );
}
