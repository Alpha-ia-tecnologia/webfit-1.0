/**
 * Anexos fora do registro do estado salvo no aparelho (web: IndexedDB; nativo: chave-valor do SQLite).
 *
 * Fotos de refeição (diary[].imageUrl, até 3 MB) e arquivos de exame (exams[].data, até 7 MB) ficavam
 * dentro do único registro do estado: cada toque em "água" regravava (e, no nativo, relia e reconvertia)
 * todos eles. Aqui o registro guarda só uma referência curta e cada anexo é gravado uma única vez, com a
 * chave tirada do próprio conteúdo (o mesmo arquivo em dois lugares vira um só).
 *
 * Só a gravação muda: ao carregar, o estado é remontado igual, então telas, backup, relatório e a cópia
 * no servidor continuam vendo o mesmo AppState. Sem DOM: o app nativo usa o mesmo módulo.
 */
import type { AppState } from "../types";

/** Prefixo da referência no registro; no nativo é também a chave do anexo na chave-valor. */
export const ATTACHMENT_PREFIX = "webfit-anexo:";

export const isAttachmentRef = (value: unknown): value is string =>
  typeof value === "string" && value.startsWith(ATTACHMENT_PREFIX);

/** FNV-1a de 32 bits sobre os códigos dos caracteres (mesmo resultado em qualquer motor JS). */
function fnv1a(text: string, seed: number): string {
  let hash = seed >>> 0;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(36);
}

/** Chave do conteúdo inteiro: tamanho e dois hashes independentes (colisão desprezível nesta escala). */
export function attachmentKey(dataUrl: string): string {
  return `${ATTACHMENT_PREFIX}${dataUrl.length.toString(36)}-${fnv1a(dataUrl, 0x811c9dc5)}-${fnv1a(dataUrl, 0x9e3779b9)}`;
}

/**
 * Chaves já calculadas, pelo próprio texto: a mesma foto (o mesmo objeto string de uma gravação para a
 * outra) não é percorrida de novo. Refeito a cada gravação, só com os anexos atuais (sem acumular).
 */
let known = new Map<string, string>();

export interface SplitState {
  /** O estado com referências no lugar dos anexos: é o que vai para o registro. */
  record: AppState;
  /** Anexos atuais por chave (referência → data URL). */
  files: Map<string, string>;
}

/** Troca cada anexo por uma referência; referências que já vieram assim ficam como estão. */
export function splitAttachments(state: AppState): SplitState {
  const files = new Map<string, string>();
  const next = new Map<string, string>();
  const refOf = (dataUrl: string) => {
    if (isAttachmentRef(dataUrl)) return dataUrl;
    const key = known.get(dataUrl) ?? attachmentKey(dataUrl);
    next.set(dataUrl, key);
    files.set(key, dataUrl);
    return key;
  };
  const record: AppState = {
    ...state,
    diary: state.diary.map((entry) => (entry.imageUrl ? { ...entry, imageUrl: refOf(entry.imageUrl) } : entry)),
    exams: state.exams.map((exam) => ({ ...exam, data: refOf(exam.data) })),
  };
  known = next;
  return { record, files };
}

/** Referências presentes num registro lido do armazenamento (ainda não validado). */
export function attachmentRefs(record: unknown): string[] {
  const refs = new Set<string>();
  const value = record as { diary?: unknown; exams?: unknown } | null;
  if (!value || typeof value !== "object") return [];
  if (Array.isArray(value.diary))
    for (const entry of value.diary) {
      const image = (entry as { imageUrl?: unknown } | null)?.imageUrl;
      if (isAttachmentRef(image)) refs.add(image);
    }
  if (Array.isArray(value.exams))
    for (const exam of value.exams) {
      const data = (exam as { data?: unknown } | null)?.data;
      if (isAttachmentRef(data)) refs.add(data);
    }
  return [...refs];
}

/**
 * Remonta o registro com os anexos lidos. Uma referência sem anexo fica como está: a validação do estado
 * a recusa e o app mostra a tela de recuperação (com exportação do que foi lido) em vez de apagar o anexo.
 * Registros antigos, com os anexos dentro, passam sem mudança.
 */
export function joinAttachments(record: unknown, read: (ref: string) => string | undefined): unknown {
  const value = record as { diary?: unknown; exams?: unknown } | null;
  if (!value || typeof value !== "object") return record;
  const fill = (ref: unknown) => (isAttachmentRef(ref) ? (read(ref) ?? ref) : ref);
  return {
    ...value,
    ...(Array.isArray(value.diary)
      ? {
          diary: value.diary.map((entry) => {
            const image = (entry as { imageUrl?: unknown } | null)?.imageUrl;
            return isAttachmentRef(image) ? { ...(entry as object), imageUrl: fill(image) } : entry;
          }),
        }
      : {}),
    ...(Array.isArray(value.exams)
      ? {
          exams: value.exams.map((exam) => {
            const data = (exam as { data?: unknown } | null)?.data;
            return isAttachmentRef(data) ? { ...(exam as object), data: fill(data) } : exam;
          }),
        }
      : {}),
  };
}
