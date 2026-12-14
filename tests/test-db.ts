/**
 * Alvo dos testes de banco (npm run test:db): só um banco próprio para testes.
 *
 * Os testes criam e apagam contas, convites e cópias. Por isso nunca usam o DATABASE_URL do
 * .env.local (que pode ser o banco de produção): exigem TEST_DATABASE_URL, diferente dele, e o
 * copiam para DATABASE_URL só neste processo. Importe este arquivo antes dos módulos do servidor.
 */
import { config } from "dotenv";

config({ path: ".env.local", quiet: true });

const testUrl = process.env.TEST_DATABASE_URL?.trim();
const mainUrl = process.env.DATABASE_URL?.trim();

export const dbSkip: false | string = !testUrl
  ? "TEST_DATABASE_URL não definida (use um banco só para testes, nunca o de produção)"
  : testUrl === mainUrl
    ? "TEST_DATABASE_URL igual a DATABASE_URL: aponte para um banco só de testes"
    : false;

if (dbSkip) delete process.env.DATABASE_URL;
else process.env.DATABASE_URL = testUrl;
