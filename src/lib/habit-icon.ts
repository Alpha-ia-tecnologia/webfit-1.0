import type { PhosphorName } from "../design/phosphor";

/** Ícone pelo assunto do combinado; sem correspondência, o de algo que se repete. */
export function habitIcon(title: string): PhosphorName {
  if (/camin|corr|pedal|trein|exerc|academ|along|dan[cç]/i.test(title)) return "personSimpleWalk";
  if (/[áa]gua|beber|hidrat/i.test(title)) return "drop";
  if (/sono|dorm|ch[áa]\b|ch[áa] |noite|medit|respir/i.test(title)) return "moon";
  if (/almo|jant|caf[ée]|lanche|refei|comer|fruta|salad|prote/i.test(title)) return "forkKnife";
  if (/sent|humor|bem-estar|di[áa]rio/i.test(title)) return "smiley";
  if (/pausa|tela|leitura|\bler\b|livro/i.test(title)) return "bookOpen";
  if (/rem[ée]dio|vitamina|suplement|creatina|caneta/i.test(title)) return "pill";
  return "repeat";
}
