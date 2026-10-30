import test from "node:test";
import assert from "node:assert/strict";
import {
  resolveResearchPlan,
  withResearchProgress,
  researchContinuationContext,
} from "../src/lib/research-turn.ts";

const scene = JSON.stringify({
  activeArtworkId: "a",
  cueCards: [
    {
      id: "known",
      origin: "research",
      facts: ["An established fact."],
      sources: [{ title: "Museum", url: "https://www.artic.edu/test" }],
      lookAt: "Look at the shaded foreground.",
    },
  ],
});
test("the partial introduction resolves only supplied facts and visual anchors", () => {
  const plan = resolveResearchPlan(
    { coverage: "partial", knownFacts: [{ cardId: "known", factIndex: 0 }], visualCardId: null },
    scene,
    "a",
  );
  assert.equal(plan.valid, true);
  assert.equal(plan.knownFacts[0].text, "An established fact.");
  assert.equal(
    resolveResearchPlan({ coverage: "missing", knownFacts: [], visualCardId: "known" }, scene, "a")
      .visualAnchor,
    "Look at the shaded foreground.",
  );
});
test("invented references, wrong artwork and unsupported visual details cannot become confirmed context", () => {
  for (const raw of [
    { coverage: "partial", knownFacts: [{ cardId: "invented", factIndex: 0 }], visualCardId: null },
    { coverage: "partial", knownFacts: [{ cardId: "known", factIndex: 8 }], visualCardId: null },
    { coverage: "missing", knownFacts: [], visualCardId: "invented" },
  ]) {
    const plan = resolveResearchPlan(raw, scene, "a");
    assert.equal(plan.valid, false);
    assert.deepEqual(plan.knownFacts, []);
    assert.equal(plan.visualAnchor, null);
  }
  assert.equal(
    resolveResearchPlan(
      { coverage: "partial", knownFacts: [{ cardId: "known", factIndex: 0 }], visualCardId: null },
      scene,
      "b",
    ).valid,
    false,
  );
});
test("the same question links the verified prefix, remaining gap and generated versus heard speech", () => {
  const progress = {
    questionId: "call",
    artworkId: "a",
    originalQuestion: "Two details?",
    missingQuestion: "The missing detail?",
    plan: resolveResearchPlan(
      { coverage: "partial", knownFacts: [{ cardId: "known", factIndex: 0 }], visualCardId: null },
      scene,
      "a",
    ),
    introduction: [
      {
        itemId: "intro",
        text: "An established fact; I will check the rest.",
        heard: false,
        interrupted: false,
      },
    ],
  };
  const output = JSON.parse(
    withResearchProgress('{"status":"unavailable","sourcesChecked":false}', progress),
  );
  assert.equal(output.status, "unavailable");
  assert.equal(output.answerProgress.questionId, "call");
  assert.equal(output.answerProgress.introduction[0].heard, false);
  assert.match(researchContinuationContext(progress), /do not repeat its facts/);
  assert.match(researchContinuationContext(progress), /failure to the missing part/);
});
