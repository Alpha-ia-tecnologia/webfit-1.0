import {
  Apple,
  Bean,
  Beef,
  Candy,
  CookingPot,
  CupSoda,
  Droplet,
  Egg,
  Fish,
  LeafyGreen,
  Milk,
  Nut,
  Package,
  Soup,
  Tag,
  Utensils,
  Wheat,
  type AppIcon,
} from "@/components/ui/icons";
import {
  foodCategoryOf,
  type FoodCategory,
  type FoodIconName,
} from "@shared/lib/food-categories";
import { glyphForFood } from "@shared/lib/food-glyph";
import type { FoodItem } from "@shared/types";
import { FoodGlyph, type GlyphSize } from "@/components/ui";
import { useThemeColors } from "@/theme/theme";

/** Nome do ícone (food-categories) → componente do ícone. */
export const ICONS: Record<FoodIconName, AppIcon> = {
  Wheat,
  LeafyGreen,
  Apple,
  Droplet,
  Fish,
  Beef,
  Milk,
  CupSoda,
  Egg,
  Candy,
  CookingPot,
  Package,
  Soup,
  Bean,
  Nut,
  Tag,
  Utensils,
};
/** Ícone da categoria (chips de filtro): em tinta ou na cor pedida (chip marcado). */
export function CategoryIcon({
  category,
  size = 16,
  color,
}: {
  category: FoodCategory;
  size?: number;
  color?: string;
}) {
  const colors = useThemeColors();
  const Icon = ICONS[category.icon];
  return <Icon size={size} color={color ?? colors.text} />;
}

/**
 * Desenho do alimento (FoodThumb do web: linha da busca 44, pratos 34, bandeja 28); sem desenho conhecido, o ícone
 * da categoria. Decorativo: o nome ao lado diz o que é.
 */
export function FoodThumb({
  food,
  size = 44,
}: {
  food: Pick<FoodItem, "id" | "name" | "category">;
  size?: GlyphSize;
}) {
  const category = foodCategoryOf(food);
  return <FoodGlyph glyph={glyphForFood(food)} icon={ICONS[category.icon]} size={size} testID="food-tile" />;
}
