import { test } from "node:test";
import assert from "node:assert/strict";
import { parseBackup, prepareRestore } from "../src/lib/backup";
import { initialState } from "../src/lib/domain";
import {
  compareWithServer,
  createSyncQueue,
  deleteServerCopy,
  fetchServerState,
  isRestoreCode,
  memorySyncBaseStore,
  keyValueSyncBaseStore,
  pushState,
  SERVER_SYNC_COPY,
  syncStatusLabel,
  type SyncRequest,
  type SyncStatus,
} from "../src/lib/server-sync";
import { stateSchema, type AppState } from "../src/types";

type Call = { path: string; method: string; body?: string };
/** Servidor de mentira: guarda os pedidos e responde na ordem dada. */
function fakeServer(...responses: Array<{ status: number; data?: unknown } | Error>) {
  const calls: Call[] = [];
  const request: SyncRequest = async (path, init) => {
    calls.push({ path, method: init.method, body: init.body });
    const next = responses.shift() ?? { status: 200, data: {} };
    if (next instanceof Error) throw next;
    return { status: next.status, data: next.data ?? null };
  };
  return { request, calls };
}
const withRevision = (revision: number): AppState => ({ ...initialState(), revision });
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

test("o estado novo nasce com a cópia no servidor desligada e backups antigos também", () => {
  assert.equal(initialState().serverSync, false);
  const old: Record<string, unknown> = { ...initialState() };
  delete old.serverSync;
  assert.equal(stateSchema.parse(old).serverSync, false);
});

test("restaurar um backup não liga nem desliga a cópia no servidor deste aparelho", () => {
  const backup = parseBackup(JSON.stringify({ ...initialState(), serverSync: true }));
  assert.equal(prepareRestore(backup, withRevision(3)).serverSync, false);
  const on = { ...withRevision(3), serverSync: true };
  assert.equal(prepareRestore({ ...backup, serverSync: false }, on).serverSync, true);
});

test("pushState envia o estado com PUT e traduz as respostas do servidor", async () => {
  const state = withRevision(5);
  const ok = fakeServer({ status: 200, data: { revision: 5 } });
  assert.equal((await pushState(ok.request, state)).kind, "synced");
  assert.deepEqual(ok.calls.map((c) => [c.method, c.path]), [["PUT", "/api/sync"]]);
  assert.equal(JSON.parse(ok.calls[0].body!).revision, 5);

  // A revisão guardada é a do servidor (não a do aparelho).
  const saved = await pushState(fakeServer({ status: 200, data: { revision: 12 } }).request, state, { base: 11 });
  assert.equal(saved.kind === "synced" && saved.revision, 12);

  const forced = fakeServer({ status: 200 });
  await pushState(forced.request, state, { force: true });
  assert.equal(forced.calls[0].path, "/api/sync?force=1");
  const based = fakeServer({ status: 200 }, { status: 200 });
  await pushState(based.request, state, { base: 7 });
  await pushState(based.request, state, { base: 7, force: true });
  assert.deepEqual(based.calls.map((c) => c.path), ["/api/sync?base=7", "/api/sync?base=7&force=1"]);

  const newer = await pushState(fakeServer({ status: 409, data: { serverRevision: 9 } }).request, state);
  assert.deepEqual(newer, { kind: "conflict", serverRevision: 9 });
  // Mesmo número de revisão não prova nada (cada aparelho conta as suas): sem o mesmo conteúdo, é conflito.
  const sameNumber = await pushState(fakeServer({ status: 409, data: { serverRevision: 5 } }).request, state);
  assert.equal(sameNumber.kind, "conflict");
  // O conteúdo guardado é o deste envio (resposta perdida e reenvio): está em dia, com a revisão de lá.
  const mine = await pushState(
    fakeServer({ status: 409, data: { serverRevision: 6, serverUpdatedAt: state.updatedAt } }).request,
    state,
    { base: 5 },
  );
  assert.deepEqual({ kind: mine.kind, revision: mine.kind === "synced" ? mine.revision : null }, { kind: "synced", revision: 6 });

  const sem = await pushState(fakeServer({ status: 503, data: { error: "x", configured: false } }).request, state);
  assert.equal(sem.kind, "unavailable");
  assert.deepEqual(await pushState(fakeServer(new Error("rede")).request, state), {
    kind: "error",
    message: SERVER_SYNC_COPY.offline,
    retry: true,
  });
});

test("pushState só pede nova tentativa para falhas passageiras; cópia recusada não volta sozinha", async () => {
  const state = withRevision(5);
  const push = (status: number, data: unknown = { error: "Recusado pelo servidor." }) =>
    pushState(fakeServer({ status, data }).request, state);
  // Banco fora do ar (503 com banco configurado), sessão trocada, limite, prazo e erro interno: tenta de novo.
  for (const status of [503, 401, 408, 429, 500, 502])
    assert.deepEqual(await push(status), { kind: "error", message: SERVER_SYNC_COPY.offline, retry: true }, String(status));
  // Corpo grande demais, dados recusados ou limite de cópias: não adianta reenviar os mesmos dados.
  for (const status of [400, 413, 422, 507])
    assert.deepEqual(await push(status), { kind: "error", message: "Recusado pelo servidor.", retry: false }, String(status));
  assert.equal(syncStatusLabel({ kind: "error", message: "x", retry: false }).label, "Cópia recusada");
});

test("compareWithServer sem base (primeiro envio deste aparelho): regra pelas revisões", async () => {
  const state = withRevision(4);
  const compare = (status: number, data: unknown) => compareWithServer(fakeServer({ status, data }).request, state);
  assert.deepEqual(await compare(200, { configured: true, revision: null }), { relation: "behind", revision: null, base: null });
  assert.deepEqual(await compare(200, { configured: true, revision: 2 }), {
    relation: "behind",
    revision: 2,
    base: { server: 2, local: -1 },
  });
  assert.deepEqual(await compare(200, { configured: true, revision: 4 }), {
    relation: "same",
    revision: 4,
    base: { server: 4, local: 4 },
  });
  assert.deepEqual(await compare(200, { configured: true, revision: 7 }), { relation: "ahead", revision: 7, base: null });
  // O mesmo conteúdo (mesmo updatedAt) é o mesmo estado, qualquer que seja o número: ex. recém-baixado.
  assert.deepEqual(await compare(200, { configured: true, revision: 7, updatedAt: state.updatedAt }), {
    relation: "same",
    revision: 7,
    base: { server: 7, local: 4 },
  });
  const unavailable = { relation: "unavailable", revision: null, base: null };
  assert.deepEqual(await compare(200, { configured: false, revision: null }), unavailable);
  assert.deepEqual(await compare(401, { error: "Sessão inválida." }), unavailable);
  assert.deepEqual(await compareWithServer(fakeServer(new Error("rede")).request, state), unavailable);
  const { calls, request } = fakeServer({ status: 200, data: { configured: true, revision: 4 } });
  await compareWithServer(request, state);
  assert.equal(calls[0].path, `/api/sync/status?userId=${state.userId}`);
});

test("compareWithServer com base: só envia se a cópia do servidor ainda é a de partida", async () => {
  const state = withRevision(10);
  const compare = (revision: number, base: { server: number; local: number }) =>
    compareWithServer(fakeServer({ status: 200, data: { configured: true, revision } }).request, state, base);
  // Nada mudou dos dois lados.
  assert.equal((await compare(3, { server: 3, local: 10 })).relation, "same");
  // Só o aparelho mudou: envia a partir da revisão 3.
  assert.deepEqual(await compare(3, { server: 3, local: 8 }), { relation: "behind", revision: 3, base: { server: 3, local: 8 } });
  // Outro aparelho gravou (o número do servidor mudou), mesmo que menor que o deste aparelho: conflito.
  assert.equal((await compare(4, { server: 3, local: 10 })).relation, "ahead");
  assert.equal((await compare(4, { server: 3, local: 8 })).relation, "ahead");
});

test("base da cópia: guardada por código, fora do estado; leitura com defeito vale 'sem base'", async () => {
  const kv = new Map<string, string>();
  const store = keyValueSyncBaseStore({
    get: (key) => kv.get(key) ?? null,
    set: (key, value) => void kv.set(key, value),
    remove: (key) => void kv.delete(key),
  });
  await store.write("a", { server: 3, local: 9 });
  assert.deepEqual(await store.read("a"), { server: 3, local: 9 });
  assert.equal(await store.read("b"), null);
  await store.write("a", null);
  assert.equal(await store.read("a"), null);
  kv.set("webfit.syncBase.c", "{quebrado");
  assert.equal(await store.read("c"), null);
  const blocked = keyValueSyncBaseStore({
    get: () => {
      throw new Error("bloqueado");
    },
    set: () => {
      throw new Error("bloqueado");
    },
    remove: () => undefined,
  });
  assert.equal(await blocked.read("a"), null);
  await blocked.write("a", { server: 1, local: 1 });
});

/**
 * Servidor com as regras de server/db/state-repo.ts: revisão própria, +1 por gravação aceita, só grava se a
 * base for a guardada (ou sem cópia, ou com force).
 */
function casServer() {
  let copy: { revision: number; state: AppState } | null = null;
  const request: SyncRequest = async (path, init) => {
    const url = new URL(path, "http://x");
    if (init.method === "GET" && url.pathname === "/api/sync/status")
      return {
        status: 200,
        data: { configured: true, revision: copy?.revision ?? null, updatedAt: copy?.state.updatedAt ?? null },
      };
    if (init.method === "PUT") {
      const state = JSON.parse(init.body!) as AppState;
      const base = url.searchParams.has("base") ? Number(url.searchParams.get("base")) : null;
      if (copy && copy.revision !== base && url.searchParams.get("force") !== "1")
        return { status: 409, data: { serverRevision: copy.revision, serverUpdatedAt: copy.state.updatedAt } };
      copy = { revision: (copy?.revision ?? 0) + 1, state };
      return { status: 200, data: { revision: copy.revision } };
    }
    return { status: 404, data: null };
  };
  return { request, copy: () => copy };
}

test("dois aparelhos na mesma conta: nenhum apaga o que o outro enviou sem a pessoa escolher", async () => {
  const server = casServer();
  const userId = crypto.randomUUID();
  let clock = 0;
  const edit = (state: AppState, note: string): AppState => ({
    ...state,
    revision: state.revision + 1,
    updatedAt: new Date(Date.UTC(2026, 10, 23, 12, 0, clock++)).toISOString(),
    draft: { note } as unknown as AppState["draft"],
  });
  /** Um aparelho: estado local, base guardada e o mesmo caminho do app (comparar, depois enviar da base). */
  const device = (start: AppState) => {
    const bases = memorySyncBaseStore();
    let state = start;
    return {
      get state() {
        return state;
      },
      edit(note: string) {
        state = edit(state, note);
      },
      async open() {
        const { relation, base } = await compareWithServer(server.request, state, await bases.read(userId));
        await bases.write(userId, base);
        return relation;
      },
      async push() {
        const base = await bases.read(userId);
        const result = await pushState(server.request, state, { base: base?.server ?? null });
        if (result.kind === "synced" && result.revision !== undefined)
          await bases.write(userId, { server: result.revision, local: state.revision });
        return result.kind;
      },
    };
  };
  const shared: AppState = { ...initialState(), userId, revision: 10 };
  const web = device(shared);
  const phone = device(shared);
  assert.equal(await web.open(), "behind");
  assert.equal(await web.push(), "synced");
  assert.equal(await phone.open(), "same");

  // O celular registra mais coisas (revisão local maior) e envia; depois o web envia a sua.
  phone.edit("café");
  phone.edit("almoço");
  phone.edit("água");
  assert.equal(await phone.push(), "synced");
  web.edit("jantar");
  // Antes: o servidor comparava revisões locais e o envio mais "alto" apagava o outro em silêncio.
  assert.equal(await web.push(), "conflict");
  assert.equal(server.copy()?.state.updatedAt, phone.state.updatedAt);
  // Ao abrir de novo, o web também vê o conflito (a cópia mudou desde a base dele).
  assert.equal(await web.open(), "ahead");
  // O celular segue enviando normalmente a partir da revisão que ele mesmo gravou.
  phone.edit("lanche");
  assert.equal(await phone.push(), "synced");
});

test("fetchServerState confere o código e a cópia como um backup em arquivo", async () => {
  const remote = { ...withRevision(8), serverSync: true };
  const { request, calls } = fakeServer({ status: 200, data: { state: remote } });
  assert.deepEqual(await fetchServerState(request, ` ${remote.userId.toUpperCase()} `), stateSchema.parse(remote));
  assert.equal(calls[0].path, `/api/sync/state?userId=${remote.userId}`);

  await assert.rejects(fetchServerState(fakeServer().request, "abc"), { message: SERVER_SYNC_COPY.invalidCode });
  await assert.rejects(fetchServerState(fakeServer({ status: 404 }).request, remote.userId), {
    message: SERVER_SYNC_COPY.notFound,
  });
  await assert.rejects(fetchServerState(fakeServer(new Error("rede")).request, remote.userId), {
    message: SERVER_SYNC_COPY.offline,
  });
  // Cópia com registro de outro perfil: recusada pelas mesmas regras do backup em arquivo.
  const now = new Date().toISOString();
  const foreign = {
    ...remote,
    diary: [
      {
        id: "d1",
        userId: crypto.randomUUID(),
        date: "2026-09-30",
        time: "08:00",
        createdAt: now,
        updatedAt: now,
        type: "agua",
        title: "Água",
        description: "",
        amountMl: 250,
      },
    ],
  };
  assert.equal(stateSchema.safeParse(foreign).success, true);
  await assert.rejects(fetchServerState(fakeServer({ status: 200, data: { state: foreign } }).request, remote.userId), {
    message: /perfis diferentes/,
  });
});

test("deleteServerCopy devolve se a cópia saiu do servidor", async () => {
  const id = crypto.randomUUID();
  const { request, calls } = fakeServer({ status: 200, data: { deleted: true } });
  assert.equal(await deleteServerCopy(request, id), true);
  assert.deepEqual(calls[0], { path: `/api/sync?userId=${id}`, method: "DELETE", body: undefined });
  assert.equal(await deleteServerCopy(fakeServer({ status: 503 }).request, id), false);
  assert.equal(await deleteServerCopy(fakeServer(new Error("rede")).request, id), false);
});

test("isRestoreCode aceita só o formato do código do aparelho", () => {
  assert.equal(isRestoreCode(crypto.randomUUID()), true);
  assert.equal(isRestoreCode("1234"), false);
  assert.equal(isRestoreCode("'; drop table x; --"), false);
});

test("a fila envia só a versão mais recente, depois do intervalo", async () => {
  const pushed: number[] = [];
  const statuses: SyncStatus["kind"][] = [];
  const queue = createSyncQueue({
    push: async (state) => {
      pushed.push(state.revision);
      return { kind: "synced", at: "2026-09-30T10:00:00.000Z" };
    },
    onStatus: (status) => statuses.push(status.kind),
    delayMs: 5,
  });
  queue.schedule(withRevision(1));
  queue.schedule(withRevision(2));
  queue.schedule(withRevision(3));
  await wait(30);
  assert.deepEqual(pushed, [3]);
  assert.deepEqual(statuses, ["pending", "synced"]);
});

test("a fila envia de novo a versão que chegou durante um envio", async () => {
  const pushed: number[] = [];
  let release: () => void = () => undefined;
  const queue = createSyncQueue({
    push: async (state) => {
      pushed.push(state.revision);
      if (state.revision === 1) await new Promise<void>((resolve) => (release = resolve));
      return { kind: "synced", at: "" };
    },
    onStatus: () => undefined,
    delayMs: 1000,
  });
  queue.schedule(withRevision(1));
  const first = queue.flush();
  await wait(0);
  queue.schedule(withRevision(2));
  release();
  await first;
  await queue.flush();
  assert.deepEqual(pushed, [1, 2]);
  queue.cancel();
});

test("cancelar durante um envio que falha não agenda nova tentativa nem muda a situação", async () => {
  const statuses: SyncStatus["kind"][] = [];
  const pushed: number[] = [];
  let fail: () => void = () => undefined;
  const queue = createSyncQueue({
    push: async (state) => {
      pushed.push(state.revision);
      await new Promise<void>((resolve) => (fail = resolve));
      return { kind: "error", message: "offline", retry: true };
    },
    onStatus: (status) => statuses.push(status.kind),
    delayMs: 1,
    retryMs: 5,
  });
  queue.schedule(withRevision(1));
  await wait(10);
  queue.cancel();
  fail();
  await queue.settle();
  await wait(30);
  assert.deepEqual(pushed, [1]);
  assert.deepEqual(statuses, ["pending"]);
});

test("cópia recusada para a fila até a próxima gravação", async () => {
  const pushed: number[] = [];
  const queue = createSyncQueue({
    push: async (state) => {
      pushed.push(state.revision);
      return { kind: "error", message: "Corpo grande demais.", retry: false };
    },
    onStatus: () => undefined,
    delayMs: 1,
    retryMs: 5,
  });
  queue.schedule(withRevision(1));
  await wait(40);
  assert.deepEqual(pushed, [1]);
  queue.schedule(withRevision(2));
  await wait(20);
  assert.deepEqual(pushed, [1, 2]);
});

test("a fila tenta de novo depois de falha de rede e para no conflito", async () => {
  const results: SyncStatus[] = [
    { kind: "error", message: "offline", retry: true },
    { kind: "synced", at: "" },
  ];
  const pushed: number[] = [];
  const queue = createSyncQueue({
    push: async (state) => {
      pushed.push(state.revision);
      return results.shift()!;
    },
    onStatus: () => undefined,
    delayMs: 1,
    retryMs: 5,
  });
  queue.schedule(withRevision(4));
  await wait(40);
  assert.deepEqual(pushed, [4, 4]);

  const conflicts: number[] = [];
  const stopped = createSyncQueue({
    push: async (state) => {
      conflicts.push(state.revision);
      return { kind: "conflict", serverRevision: 9 };
    },
    onStatus: () => undefined,
    delayMs: 1,
    retryMs: 5,
  });
  stopped.schedule(withRevision(5));
  await wait(40);
  assert.deepEqual(conflicts, [5]);
});

test("cancelar descarta o envio agendado e settle espera o que está em andamento", async () => {
  const pushed: number[] = [];
  let finished = false;
  const queue = createSyncQueue({
    push: async (state) => {
      pushed.push(state.revision);
      await wait(10);
      finished = true;
      return { kind: "synced", at: "" };
    },
    onStatus: () => undefined,
    delayMs: 5,
  });
  queue.schedule(withRevision(1));
  queue.cancel();
  await wait(20);
  assert.deepEqual(pushed, []);

  queue.schedule(withRevision(2));
  void queue.flush();
  await queue.settle();
  assert.equal(finished, true);
  assert.deepEqual(pushed, [2]);
});

test("o selo da situação nunca usa vermelho e mostra a hora local do último envio", () => {
  assert.deepEqual(syncStatusLabel({ kind: "off" }), { label: "Desligada", tone: "" });
  const at = new Date(2026, 8, 30, 7, 5).toISOString();
  assert.deepEqual(syncStatusLabel({ kind: "synced", at }), { label: "Atualizada às 07:05", tone: "ok" });
  assert.equal(syncStatusLabel({ kind: "unavailable" }).tone, "attention");
  assert.equal(syncStatusLabel({ kind: "conflict", serverRevision: 2 }).tone, "attention");
  assert.deepEqual(syncStatusLabel({ kind: "error", message: "x", retry: true }), {
    label: "Aguardando conexão",
    tone: "attention",
  });
});
