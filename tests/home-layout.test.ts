import { test } from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_HIDDEN,
  moveHomeSection,
  parseHomeLayout,
  serializeHomeLayout,
  toggleHomeSection,
} from "../src/lib/home-layout";
import { profileSchema } from "../src/types";
import { profileFixture, stateFixture } from "./fixtures";
import { updateProfile } from "../src/lib/domain";

test("sem preferência, o Hoje segue o conceito: combinados antes dos atalhos; bem-estar e água começam ocultos", () => {
  const sections = parseHomeLayout("");
  assert.deepEqual(
    sections.map((s) => `${s.isHidden ? "-" : ""}${s.key}`),
    ["meals", "habits", "activity", "injection", "diet", "pantry", "-mood", "-water"],
  );
  assert.deepEqual([...DEFAULT_HIDDEN].sort(), ["mood", "water"]);
  assert.equal(serializeHomeLayout(sections), "");
  // Reativar o bem-estar deixa de ser o padrão e passa a ser salvo.
  assert.equal(
    serializeHomeLayout(toggleHomeSection(sections, "mood")),
    "meals,habits,activity,injection,diet,pantry,mood,-water",
  );
});

test("ordens salvas antes da mudança continuam valendo; o que falta entra com a visibilidade padrão", () => {
  assert.deepEqual(
    parseHomeLayout("water,-mood,meals").map((s) => `${s.isHidden ? "-" : ""}${s.key}`),
    ["water", "-mood", "meals", "habits", "activity", "injection", "diet", "pantry"],
  );
  // A ordem antiga completa com tudo visível é uma preferência explícita (não vira ""); o relógio entra no fim.
  const legacy = "mood,water,meals,habits,injection,diet,pantry";
  assert.equal(serializeHomeLayout(parseHomeLayout(legacy)), `${legacy},activity`);
  assert.ok(parseHomeLayout("meals").find((s) => s.key === "water")!.isHidden);
});

test("lê ordem e ocultas, ignora chaves estranhas ou repetidas e completa as que faltam", () => {
  const sections = parseHomeLayout("water, -mood,xyz,water,habits");
  assert.deepEqual(
    sections.map((s) => `${s.isHidden ? "-" : ""}${s.key}`),
    ["water", "-mood", "habits", "meals", "activity", "injection", "diet", "pantry"],
  );
  assert.equal(sections[1]!.label, "Bem-estar");
});

test("mover e ocultar geram o texto salvo; nas pontas nada muda", () => {
  let sections = parseHomeLayout("");
  assert.equal(moveHomeSection(sections, "meals", -1), sections);
  assert.equal(moveHomeSection(sections, "water", 1), sections);
  sections = moveHomeSection(sections, "activity", -1);
  sections = toggleHomeSection(sections, "pantry");
  assert.equal(serializeHomeLayout(sections), "meals,activity,habits,injection,diet,-pantry,-mood,-water");
  assert.deepEqual(parseHomeLayout(serializeHomeLayout(sections)), sections);
});

test("perfis salvos antes do campo carregam homeLayout vazio", () => {
  const { homeLayout: _omit, ...legacy } = profileFixture();
  assert.equal(profileSchema.parse(legacy).homeLayout, "");
});

test("concluir a anamnese com um rascunho antigo mantém a ordem salva do Hoje", () => {
  const state = stateFixture();
  state.profile = { ...state.profile!, homeLayout: "water,-mood" };
  const next = updateProfile(state, { ...state.profile, homeLayout: "" });
  assert.equal(next.profile?.homeLayout, "water,-mood");
});
