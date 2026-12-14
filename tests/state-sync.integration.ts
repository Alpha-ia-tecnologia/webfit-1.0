// Primeiro: escolhe o banco de testes antes de qualquer módulo do servidor.
import { dbSkip } from "./test-db";
import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import express from "express";
import type pg from "pg";
import foods from "../src/data/foods.json";
import { databaseTarget, withClient } from "../server/db/client";
import { loadUserState, saveUserState, StateConflict, StateError, userRevision } from "../server/db/state-repo";
import { registerSync } from "../server/sync";
import { parseJsonSafe } from "../src/lib/agent-stream";
import {
  compareWithServer,
  deleteServerCopy,
  fetchServerState,
  pushState,
  SERVER_SYNC_COPY,
  type SyncRequest,
} from "../src/lib/server-sync";
import { stateSchema, type AppState, type FoodItem } from "../src/types";
import { stateFixture } from "./fixtures";

const skip = dbSkip;

const NOW = "2026-09-30T12:34:56.789Z";
const rice = foods.find((f) => f.id === "taco-1") as FoodItem;
const homemade: FoodItem = {
  id: "agente-estimado-1",
  name: "Torta de frango caseira",
  category: "Estimado pelo agente",
  caloriesPer100g: 230.5,
  proteinPer100g: 11.25,
  carbsPer100g: 20,
  fatPer100g: 11.5,
  source: "Estimativa do agente a partir da TACO",
  sourceUrl: "https://www.nepa.unicamp.br/",
  note: "Receita caseira; valores aproximados.",
};

/** Um estado com tudo o que o banco precisa guardar: listas fora de ordem, opcionais e documentos. */
function richState(): AppState {
  const base = stateFixture();
  const userId = randomUUID();
  return stateSchema.parse({
    ...base,
    userId,
    revision: 5,
    updatedAt: NOW,
    // 0017: condições marcadas (lista jsonb) com o texto de detalhes vazio; no rascunho, texto "a,b".
    // 0018: um lanche ligado e o outro vazio voltam iguais.
    profile: {
      ...base.profile!,
      conditionTags: ["hipertensao", "obesidade"],
      conditions: "",
      morningSnackTime: "10:00",
      afternoonSnackTime: "",
    },
    draft: { name: "Pessoa Teste", goal: "manter", sleepHours: 7, consentLocal: true, notes: null, conditionTags: "hipertensao,obesidade" },
    draftStep: 2,
    diary: [
      {
        id: randomUUID(),
        userId,
        date: "2026-09-30",
        time: "12:30",
        createdAt: NOW,
        updatedAt: NOW,
        type: "refeicao",
        title: "Almoço",
        description: "Arroz e torta",
        categoryTag: "Almoço",
        calories: 355,
        macros: { protein: 13.8, carbs: 35.8, fat: 12.5 },
        items: [
          { food: rice, grams: 100 },
          { food: homemade, grams: 50 },
        ],
        imageUrl: "data:image/png;base64,iVBORw0KGgo=",
        satiety: "na_medida",
      },
      {
        id: randomUUID(),
        userId,
        date: "2026-09-29",
        time: "08:00",
        createdAt: NOW,
        updatedAt: NOW,
        type: "agua",
        title: "Água",
        description: "",
        amountMl: 250,
      },
      {
        id: randomUUID(),
        userId,
        date: "2026-09-30",
        time: "21:15",
        createdAt: NOW,
        updatedAt: "2026-09-30T21:15:00.000Z",
        type: "bem_estar",
        title: "Bem",
        description: "Dia tranquilo",
        rating: 4,
        sleepHours: 7.5,
        tags: ["Disposição"],
        symptoms: [{ key: "nausea", intensity: 1 }],
      },
    ],
    savedMeals: [{ id: "prato-1", name: "Café de sempre", categoryTag: "Café da manhã", items: [{ food: rice, grams: 50 }] }],
    injections: [
      {
        id: randomUUID(),
        userId,
        date: "2026-09-28",
        time: "08:00",
        createdAt: NOW,
        updatedAt: NOW,
        method: "frasco",
        medication: "Tirzepatida",
        concentrationMgPerMl: 1.34,
        syringeUnits: 50,
        units: 37,
        volumeMl: 0.37,
        doseMg: 0.4958,
        site: "coxa",
        side: "esquerdo",
        notes: "",
      },
      {
        id: randomUUID(),
        userId,
        date: "2026-09-21",
        time: "09:10",
        createdAt: NOW,
        updatedAt: NOW,
        method: "caneta",
        medication: "Semaglutida",
        concentrationMgPerMl: null,
        syringeUnits: null,
        units: null,
        volumeMl: null,
        doseMg: 5,
        site: "abdomen",
        side: null,
        notes: "Caneta nova",
      },
    ],
    activityReadings: [{ date: "2026-09-30", activeKcal: 370, updatedAt: NOW }],
    treatmentStock: { method: "frasco", volumeMl: 2, doses: null, openedOn: "2026-09-21", useBy: null },
    habits: [
      { id: randomUUID(), title: "Beber água ao acordar", timeOfDay: "07:00", createdDate: "2026-09-01", completedDates: ["2026-09-29", "2026-09-27", "2026-09-28"] },
      { id: randomUUID(), title: "Caminhar", timeOfDay: "18:30", createdDate: "2026-09-02", completedDates: [] },
    ],
    messages: [
      { id: randomUUID(), sender: "user", text: "O que comer no jantar?", timestamp: NOW },
      {
        id: randomUUID(),
        sender: "ai",
        text: "Uma opção leve com proteína.",
        timestamp: "2026-09-30T12:35:10.000Z",
        status: "sent",
        meta: { specialists: ["nutricionista"], reviewed: true, revisions: 1, urgency: "nenhuma", notes: ["ok"], llmCalls: 3 },
      },
      // 0019: o que a conversa anotou e a pergunta que ainda espera o "sim" voltam iguais.
      { id: randomUUID(), sender: "user", text: "Almocei arroz", timestamp: "2026-09-30T12:36:00.000Z", turn: { isVoice: true } },
      {
        id: randomUUID(),
        sender: "ai",
        text: "Almoço com arroz, certo?",
        timestamp: "2026-09-30T12:36:01.000Z",
        turn: {
          ask: { kind: "agua", status: "open", date: "2026-09-30", time: "12:36", ml: 300 },
          gauge: "water",
          replies: ["Sim", "Não"],
        },
      },
    ],
    foods: [
      {
        id: randomUUID(),
        name: "Granola da casa",
        category: "Rótulos",
        caloriesPer100g: 400,
        proteinPer100g: 10,
        carbsPer100g: 60,
        fatPer100g: 12,
        source: "Rótulo do produto",
        note: "Porção de 40 g",
      },
    ],
    exams: [
      {
        id: randomUUID(),
        name: "Hemograma",
        date: "2026-09-10",
        fileName: "hemograma.pdf",
        mimeType: "application/pdf",
        data: "data:application/pdf;base64,JVBERi0xLjQK",
        notes: "Em jejum",
        analysis: "Sem alterações relevantes no texto.",
      },
    ],
    appointments: [
      {
        id: randomUUID(),
        professional: "Dra. Ana Lima",
        registration: "CRN 1234",
        date: "2026-10-05",
        time: "10:00",
        url: "https://consulta.example/sala",
        notes: "Levar exames",
      },
    ],
    readNotifications: ["2026-09-30:agua", "2026-09-29:refeicao"],
    // Preferências da IA proativa (documento device_data): valores fora do padrão para provar a ida e volta.
    adaptiveTargets: false,
    aiDailyComment: false,
    aiDailyCommentDate: "2026-09-30",
    signalDismissals: { "agua-baixa": "2026-09-29", "proteina-baixa": "2026-09-30" },
  });
}

const withDb = <T>(work: (client: pg.Client) => Promise<T>) => withClient(databaseTarget().url, work);

async function cleanup(...userIds: string[]) {
  await withDb((client) => client.query("delete from webfit.users where id = any($1::uuid[])", [userIds]));
}

test("o estado gravado volta igual: tabelas, documentos, ordem das listas e opcionais", { skip }, async () => {
  const state = richState();
  try {
    await withDb(async (client) => {
      assert.equal(await userRevision(client, state.userId), null);
      // A revisão guardada é a do servidor (a primeira cópia é a 1), não a do aparelho.
      assert.equal(await saveUserState(client, state), 1);
      const loaded = await loadUserState(client, state.userId);
      assert.deepEqual(loaded, { ...state, revision: 1 });
      assert.deepEqual(loaded?.profile?.conditionTags, ["hipertensao", "obesidade"]);
      // Preferências da IA proativa moram no documento device_data (sem coluna nem migração própria).
      const device = await client.query(
        "select data->'adaptiveTargets' as adaptive, data->'aiDailyCommentDate' as comment_date, data->'signalDismissals' as dismissals from webfit.device_data where user_id = $1",
        [state.userId],
      );
      assert.deepEqual(device.rows, [
        { adaptive: false, comment_date: "2026-09-30", dismissals: state.signalDismissals },
      ]);
      // Cópia antiga (documento sem essas chaves) volta com os padrões do app.
      await client.query(
        "update webfit.device_data set data = data - 'adaptiveTargets' - 'aiDailyComment' - 'aiDailyCommentDate' - 'signalDismissals' where user_id = $1",
        [state.userId],
      );
      const old = await loadUserState(client, state.userId);
      assert.equal(old?.adaptiveTargets, true);
      assert.equal(old?.aiDailyComment, true);
      assert.equal(old?.aiDailyCommentDate, null);
      assert.deepEqual(old?.signalDismissals, {});
      // A lista vai como jsonb (não como array do Postgres nem como texto).
      const tags = await client.query("select condition_tags, jsonb_typeof(condition_tags) as kind from webfit.profiles where user_id = $1", [state.userId]);
      assert.deepEqual(tags.rows, [{ condition_tags: ["hipertensao", "obesidade"], kind: "array" }]);
      // A torta não está no catálogo: o item guarda o id do aparelho, sem a chave estrangeira.
      const items = await client.query("select food_id, food_ref from webfit.diary_items where entry_id = $1 order by position", [state.diary[0].id]);
      assert.deepEqual(items.rows, [
        { food_id: "taco-1", food_ref: "taco-1" },
        { food_id: null, food_ref: "agente-estimado-1" },
      ]);
    });
  } finally {
    await cleanup(state.userId);
  }
});

test("compare-and-swap: só grava a partir da revisão guardada; o servidor numera e 'force' substitui", { skip }, async () => {
  const state = richState();
  try {
    await withDb(async (client) => {
      assert.equal(await saveUserState(client, state), 1);
      // Sem base ou com base antiga: recusado, com o updatedAt guardado (o aparelho reconhece o próprio envio).
      await assert.rejects(
        saveUserState(client, state),
        (error: unknown) =>
          error instanceof StateConflict && error.serverRevision === 1 && error.serverUpdatedAt === state.updatedAt,
      );
      // Revisão local maior não passa por cima: era exatamente o que apagava os dados do outro aparelho.
      await assert.rejects(saveUserState(client, { ...state, revision: 99 }, { base: 0 }), StateConflict);
      // Da base certa: grava, e menos registros deixam o servidor igual ao aparelho (nada sobra).
      const smaller = { ...state, revision: 6, diary: state.diary.slice(1), habits: [], exams: [], foods: [] };
      assert.equal(await saveUserState(client, smaller, { base: 1 }), 2);
      assert.deepEqual(await loadUserState(client, state.userId), stateSchema.parse({ ...smaller, revision: 2 }));
      // Revisão local menor não importa: vale a base.
      assert.equal(await saveUserState(client, { ...state, revision: 2 }, { base: 2 }), 3);
      assert.equal(await saveUserState(client, { ...state, revision: 1 }, { force: true }), 4);
      assert.equal((await loadUserState(client, state.userId))?.diary.length, 3);
    });
    // Dois envios da mesma base ao mesmo tempo (dois aparelhos): só um grava, o outro vira conflito.
    const results = await Promise.allSettled([
      withDb((client) => saveUserState(client, { ...state, revision: 50 }, { base: 4 })),
      withDb((client) => saveUserState(client, { ...state, revision: 7, diary: [] }, { base: 4 })),
    ]);
    assert.deepEqual(results.map((r) => r.status).sort(), ["fulfilled", "rejected"]);
    const lost = results.find((r) => r.status === "rejected") as PromiseRejectedResult;
    assert.ok(lost.reason instanceof StateConflict);
    assert.equal((results.find((r) => r.status === "fulfilled") as PromiseFulfilledResult<number>).value, 5);
  } finally {
    await cleanup(state.userId);
  }
});

test("dados inválidos não chegam ao banco e nada muda no servidor", { skip }, async () => {
  const state = richState();
  try {
    await withDb(async (client) => {
      await assert.rejects(saveUserState(client, { ...state, userId: "sem-uuid" }), (e: unknown) => e instanceof StateError && e.status === 422);
      await assert.rejects(
        saveUserState(client, { ...state, diary: [{ ...state.diary[1], id: "agua-1" }] }),
        (e: unknown) => e instanceof StateError && e.status === 422,
      );
      await assert.rejects(saveUserState(client, { ...state, diary: [{ ...state.diary[1], amountMl: -1 }] }), StateError);
      assert.equal(await userRevision(client, state.userId), null);
    });
  } finally {
    await cleanup(state.userId);
  }
});

test("as rotas /api/sync e o cliente do app conversam pelo HTTP com o banco de verdade", { skip }, async () => {
  const state = richState();
  const app = express();
  const sync = registerSync(app, {
    authorize: async (req) => (req.get("X-WebFit-Token") === "sessao" ? { accountId: null } : null),
    env: process.env,
  });
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const requestWith =
    (token: string): SyncRequest =>
    async (path, { method, body }) => {
      const response = await fetch(`${base}${path}`, {
        method,
        headers: { "X-WebFit-Token": token, ...(body ? { "Content-Type": "application/json" } : {}) },
        body,
      });
      return { status: response.status, data: parseJsonSafe(await response.text()) };
    };
  const request = requestWith("sessao");
  try {
    assert.deepEqual(await compareWithServer(request, state), { relation: "behind", revision: null, base: null });
    const first = await pushState(request, state);
    assert.equal(first.kind === "synced" && first.revision, 1);
    // Mesmo conteúdo dos dois lados (mesmo updatedAt): em dia, e a base passa a ser a 1.
    assert.deepEqual(await compareWithServer(request, state), {
      relation: "same",
      revision: 1,
      base: { server: 1, local: state.revision },
    });
    // Outro conteúdo de uma base antiga: conflito.
    const other = { ...state, revision: 9, updatedAt: "2026-10-01T00:00:00.000Z" };
    assert.deepEqual(await pushState(request, other, { base: 0 }), { kind: "conflict", serverRevision: 1 });
    // Reenvio do mesmo conteúdo (a resposta do primeiro se perdeu): reconhecido, sem conflito.
    const again = await pushState(request, state, { base: 0 });
    assert.equal(again.kind === "synced" && again.revision, 1);
    assert.deepEqual(await fetchServerState(request, state.userId), { ...state, revision: 1 });
    // Sem o token da sessão nada passa, nem a consulta, nem a leitura do corpo do envio.
    assert.equal((await compareWithServer(requestWith("outro"), state)).relation, "unavailable");
    const anonymous = await pushState(requestWith("outro"), { ...state, revision: 6 });
    assert.deepEqual(anonymous, { kind: "error", message: SERVER_SYNC_COPY.offline, retry: true });
    assert.equal(await deleteServerCopy(requestWith("outro"), state.userId), false);
    assert.equal(await deleteServerCopy(request, state.userId), true);
    await assert.rejects(fetchServerState(request, state.userId), { message: SERVER_SYNC_COPY.notFound });
  } finally {
    server.close();
    await sync.close();
    await cleanup(state.userId);
  }
});

test("estado sem perfil e sem rascunho (primeiro acesso) também vai e volta", { skip }, async () => {
  const empty = stateSchema.parse({
    ...stateFixture(),
    userId: randomUUID(),
    profile: null,
    draft: null,
    draftStep: 0,
    measurements: [],
    goalHistory: [],
    revision: 1,
    updatedAt: NOW,
  });
  try {
    await withDb(async (client) => {
      await saveUserState(client, empty);
      assert.deepEqual(await loadUserState(client, empty.userId), { ...empty, revision: 1 });
    });
  } finally {
    await cleanup(empty.userId);
  }
});
