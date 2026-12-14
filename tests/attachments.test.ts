import { test } from "node:test";
import assert from "node:assert/strict";
import {
  ATTACHMENT_PREFIX,
  attachmentKey,
  attachmentRefs,
  isAttachmentRef,
  joinAttachments,
  splitAttachments,
} from "../src/lib/attachments";
import { stateSchema } from "../src/types";
import { png, stateWithAttachments } from "./fixtures";

test("separar e remontar: o registro guarda só referências e volta igual", () => {
  const state = stateWithAttachments();
  const { record, files } = splitAttachments(state);
  assert.ok(isAttachmentRef(record.diary[0].imageUrl));
  assert.equal(record.diary[2].imageUrl, undefined);
  assert.ok(isAttachmentRef(record.exams[0].data));
  // A mesma foto em duas refeições vira um anexo só.
  assert.equal(record.diary[0].imageUrl, record.diary[1].imageUrl);
  assert.equal(files.size, 2);
  assert.ok(JSON.stringify(record).length < JSON.stringify(state).length / 2);
  assert.deepEqual(attachmentRefs(record).sort(), [...files.keys()].sort());
  assert.deepEqual(joinAttachments(record, (ref) => files.get(ref)), state);
  // O estado em memória não muda.
  assert.ok(state.diary[0].imageUrl?.startsWith("data:image/png"));
});

test("chave pelo conteúdo: estável, muda com o conteúdo e não depende de onde o anexo está", () => {
  assert.equal(attachmentKey(png("a")), attachmentKey(png("a")));
  assert.notEqual(attachmentKey(png("a")), attachmentKey(png("b")));
  assert.ok(attachmentKey(png("a")).startsWith(ATTACHMENT_PREFIX));
  const first = splitAttachments(stateWithAttachments());
  const again = splitAttachments(stateWithAttachments());
  assert.deepEqual([...first.files.keys()].sort(), [...again.files.keys()].sort());
});

test("registro antigo (anexos dentro) passa sem mudança; referência sem anexo fica e o esquema a recusa", () => {
  const state = stateWithAttachments();
  assert.deepEqual(joinAttachments(state, () => undefined), state);
  assert.deepEqual(attachmentRefs(state), []);
  const { record } = splitAttachments(state);
  const broken = joinAttachments(record, () => undefined);
  assert.equal(stateSchema.safeParse(broken).success, false);
  assert.equal(joinAttachments(null, () => undefined), null);
  assert.deepEqual(attachmentRefs({ diary: "x", exams: [null] }), []);
});
