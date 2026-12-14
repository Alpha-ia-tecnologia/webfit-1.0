import { test } from "node:test";
import assert from "node:assert/strict";
import {
  howWeCalculate,
  insightPrivacy,
  type InsightPrivacy,
} from "../src/lib/progress-insights";
import { profileFixture } from "./fixtures";

/** Segunda-feira. */
const T = "2026-09-28";
const P: InsightPrivacy = { calm: false, hideCalories: false, fluidRestriction: false };
const NO_STREAK = /sequ[eê]ncia|seguid|streak|recorde|perdeu|falhou|quebr|melhor semana/i;
const CAUSAL =
  /porque|por causa|causou|faz bem|faz mal|melhora|piora|deveria|você deve|precisa|recomend|diagn|depress|insôni|distúrbio|transtorno|tratamento/i;

test("insightPrivacy: calmo para transtorno alimentar ou menor de 18; restrição hídrica e calorias ocultas", () => {
  const profile = profileFixture();
  assert.deepEqual(insightPrivacy(profile, T), P);
  assert.equal(insightPrivacy({ ...profile, eatingDisorder: "sim" }, T).calm, true);
  assert.equal(insightPrivacy({ ...profile, birthDate: "2010-09-28" }, T).calm, true);
  assert.deepEqual(insightPrivacy({ ...profile, fluidRestriction: "sim", hideCalories: true }, T), {
    calm: false,
    hideCalories: true,
    fluidRestriction: true,
  });
});

test("Como calculamos: seções por perfil, sem energia, sequência nem causa", () => {
  const keys = (privacy: InsightPrivacy) => howWeCalculate(privacy).map((s) => s.key);
  assert.deepEqual(keys(P), ["medias", "dias", "tendencia", "ritmo", "proteina", "bem_estar", "semana"]);
  const calm = { ...P, calm: true };
  assert.deepEqual(keys(calm), ["medias", "dias", "bem_estar", "semana"]);
  const hidden = { ...P, hideCalories: true };
  assert.ok(keys(hidden).includes("proteina"));
  const dias = howWeCalculate(P).find((s) => s.key === "dias")!;
  assert.ok(dias.paragraphs.includes("Ausência de registro não significa ausência de consumo."));
  for (const privacy of [P, calm, hidden, { ...calm, hideCalories: true, fluidRestriction: true }]) {
    const text = JSON.stringify(howWeCalculate(privacy));
    assert.doesNotMatch(text, /kcal|calori/i);
    assert.doesNotMatch(text, NO_STREAK);
    assert.doesNotMatch(text, CAUSAL);
  }
});
