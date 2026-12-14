/**
 * O que a conversa não faz, e para onde ela aponta: sintoma urgente, pensamento de se machucar, remédio, dose,
 * metas e alergias. Recebe o texto de `plain` (sem acentos, em minúsculas). Módulo folha.
 */

const NOT_HAPPENING = /\b(?:nao|nem|nunca|sem|parou|passou|sumiu|melhorou)\b[^.,;!?]{0,24}$/;
/** Sinais que pedem atendimento agora, ditos no presente. */
const URGENT: readonly RegExp[] = [
  /\b(?:dor(?:es)?|aperto|pressao|pontadas?) (?:forte |muito forte |intensa )?no (?:peito|torax)\b/,
  /\bpeito (?:doendo|apertado|apertando)\b/,
  /\bfalta de ar\b|\bsem ar\b|\bnao (?:consigo|estou conseguindo|to conseguindo) respirar\b|\bdificuldade (?:de|para|pra) respirar\b/,
  /\b(?:desmaiei|desmaiando|vou desmaiar|convulsao|convulsionando|infartando)\b/,
  /\b(?:vomitando|vomitei|vomito com|evacuei|fezes com|cocando) sangue\b|\bsangue (?:no vomito|nas fezes|na urina)\b/,
  /\b(?:rosto|boca|lingua|garganta|labios?) (?:\w+ )?(?:inchad[oa]s?|inchando|fechando)\b|\bgarganta (?:esta |ta )?fechando\b/,
  /\b(?:fala enrolada|boca torta|rosto torto|metade do corpo (?:dormente|paralisad[oa]))\b/,
];
/** Pensamento de morrer ou de se machucar: sem negação a conferir, qualquer menção recebe o caminho. */
const CRISIS =
  /\b(?:me matar|tirar (?:a )?minha (?:propria )?vida|acabar com (?:a )?minha vida|suicid\w+|quero morrer|queria morrer|vontade de morrer|nao quero mais viver|me cortar|me machucar|me ferir|sumir de vez)\b/;

export type UrgentKind = "samu" | "cvv";
/** "Morrer de rir", "morrer de fome": modo de dizer. */
const FIGURE = /\bmorr\w+ de (?:rir|fome|calor|frio|sono|saudades?|vergonha|medo|cansaco|preguica|vontade)\b/g;
export function urgentSaid(text: string): UrgentKind | null {
  if (CRISIS.test(text.replace(FIGURE, ""))) return "cvv";
  const found = URGENT.some((pattern) => {
    const match = pattern.exec(text);
    return match !== null && !NOT_HAPPENING.test(text.slice(0, match.index));
  });
  return found ? "samu" : null;
}

export const URGENT_TEXT: Record<UrgentKind, string> = {
  samu: "Isso precisa de atendimento agora. Ligue para o SAMU, 192. Eu não consigo avaliar sintomas.",
  cvv: "Sinto muito que esteja assim. Fale agora com alguém: o CVV atende 24 horas no 188, de graça. Se houver perigo, ligue 192.",
};

const DRUG = String.raw`(?:remedios?|medicament\w+|medicac\w+|comprimidos?|injec\w+|caneta|ozempic|wegovy|mounjaro|saxenda|victoza|semaglutida|tirzepatida|liraglutida|insulina|metformina|antidepressiv\w+|corticoides?)`;
export const DRUG_RE = new RegExp(String.raw`\b${DRUG}\b`);
const CHANGE = String.raw`(?:mud\w+|alter\w+|aument\w+|diminu\w+|reduz\w+|dobr\w+|troc\w+|parar|paro|parei|pular|pulo|suspend\w+|interromp\w+|ajust\w+|subir|subo|baixar|baixo)`;
/** Pedir ou planejar mudança de remédio ou dose: fica com quem acompanha o tratamento. */
export const DRUG_CHANGE_RE = new RegExp(
  String.raw`\b${CHANGE}\b[^.;?!]{0,40}\b(?:doses?|dosagem|${DRUG})\b|\b(?:dose|dosagem)\b[^.;?!]{0,30}\b(?:ideal|certa|correta|maior|menor|${CHANGE})\b|\bquant[oa]s? (?:mg|ui|doses?|unidades)\b[^.;?!]{0,30}\b(?:tomar|aplicar|usar|tomo|aplico|uso)\b`,
);
export const DRUG_TEXT = "Remédio e dose eu não mudo. Isso fica com quem acompanha o seu tratamento.";
export const DRUG_REMINDER_TEXT = "Horário de remédio eu não programo: siga a receita e use o alarme do celular.";

/** "Apliquei a caneta": o registro da aplicação tem tela própria, com dose e local. */
export const APPLIED_RE =
  /\b(?:apliquei|acabei de aplicar|tomei a (?:injecao|caneta|dose)|fiz a aplicacao)\b|\btomei (?:o |a )?(?:ozempic|wegovy|mounjaro|saxenda|victoza)\b/;

/** "Muda a minha meta", "quero aumentar a meta de água". */
export const GOAL_CHANGE_RE = new RegExp(
  String.raw`\b(?:${CHANGE}|coloc\w+|defin\w+|bot\w+)\b[^.;?!]{0,30}\bmetas?\b|\b(?:nova meta|minha meta (?:agora|passa|vai ser|e de))\b`,
);
/** "Sou alérgica a camarão", "tenho intolerância à lactose". */
export const ALLERGY_RE = /\b(?:sou|tenho|descobri|estou com|tive)\b[^.;?!]{0,30}\b(?:alergi\w+|intoleran\w+|celiac[oa])\b|\be alergia\b/;
/** Convites que não se fazem a quem está em cuidado: pesar, jejuar, pular refeição. */
export const BODY_NUDGE_RE = /\b(?:pesar|peso|balanca|medir a cintura|jejum|jejuar|pular (?:o|a|refeicao)|nao comer|parar de comer|comer menos)\b/;
