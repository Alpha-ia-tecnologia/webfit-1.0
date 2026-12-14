/**
 * Migrações pendentes, conferidas quando o servidor inicia. Sem isso, uma versão nova do código contra um
 * banco sem a migração dela (ex.: 0017 e a coluna condition_tags) só falha na hora de gravar, com um
 * "banco indisponível" enganoso para cada pessoa. A aplicação continua explícita: npm run db:migrate.
 */
import { readdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type pg from "pg";
import { DB_SCHEMA } from "./client";

export const MIGRATIONS_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), "migrations");

export async function migrationNames(dir = MIGRATIONS_DIR): Promise<string[]> {
  const files = await readdir(dir);
  return files.filter((f) => /^\d{4}_[a-z0-9_]+\.sql$/.test(f)).sort();
}

export type MigrationCheck =
  | { kind: "ok" }
  | { kind: "pending"; files: string[] }
  /** Não deu para conferir (banco fora do ar, sem permissão de leitura): não bloqueia o início. */
  | { kind: "unknown"; reason: string };

export async function checkMigrations(client: pg.ClientBase, dir = MIGRATIONS_DIR): Promise<MigrationCheck> {
  const files = await migrationNames(dir);
  let applied: Set<string>;
  try {
    const rows = await client.query<{ version: string }>(`select version from ${DB_SCHEMA}.schema_migrations`);
    applied = new Set(rows.rows.map((r) => r.version));
  } catch (error) {
    const code = (error as { code?: unknown }).code;
    // Tabela inexistente: nenhuma migração foi aplicada neste banco.
    if (code === "42P01") return { kind: "pending", files };
    return { kind: "unknown", reason: typeof code === "string" ? code : "erro" };
  }
  const pending = files.filter((file) => !applied.has(file.slice(0, 4)));
  return pending.length ? { kind: "pending", files: pending } : { kind: "ok" };
}
