import test from "node:test";
import assert from "node:assert/strict";
import {
  parseNarration,
  NARRATE_ANSWER_TOOL,
  navigationNarrationTool,
} from "../src/lib/narration.ts";

test("brief answers accept one sentence without limiting the longer story budget", () => {
  assert.equal(NARRATE_ANSWER_TOOL.parameters.properties.sentences.minItems, 1);
  assert.equal(NARRATE_ANSWER_TOOL.parameters.properties.sentences.maxItems, 10);
  const bridge = navigationNarrationTool(1).parameters.properties.sentences;
  assert.equal(bridge.minItems, 1);
  assert.equal(bridge.maxItems, 1);
  assert.equal(
    parseNarration('{"artworkId":null,"sentences":["Notice the light as you move closer."]}')
      .sentences.length,
    1,
  );
});

test("a multi-sentence recommendation cannot become one uninterruptible playback item", () => {
  assert.deepEqual(
    parseNarration(
      JSON.stringify({
        artworkId: null,
        sentences: [
          "I recommend Vermeer's Girl with a Pearl Earring. Its quiet gaze is striking. Turner offers a more dramatic scene.",
        ],
      }),
    ).sentences,
    [
      "I recommend Vermeer's Girl with a Pearl Earring.",
      "Its quiet gaze is striking.",
      "Turner offers a more dramatic scene.",
    ],
  );
});

test("sentence segmentation keeps artist initials with the artist's name", () => {
  assert.deepEqual(
    parseNarration(
      JSON.stringify({
        artworkId: "turner",
        sentences: ["This is J. M. W. Turner's The Fighting Temeraire. Notice the sunset."],
      }),
    ).sentences,
    ["This is J. M. W. Turner's The Fighting Temeraire.", "Notice the sunset."],
  );
});

test("story plans reject repeated or unbounded speech instead of looping it", () => {
  const sentences = [
    "Notice the light.",
    "Follow the blue fabric.",
    "The background makes the face stand out.",
  ];
  assert.deepEqual(
    parseNarration(JSON.stringify({ artworkId: "vermeer", sentences })).sentences,
    sentences,
  );
  for (const invalid of [
    [...sentences, sentences[0]],
    Array(11).fill("Too many."),
    [" ", ...sentences],
    [...sentences, "word ".repeat(51)],
  ])
    assert.throws(() => parseNarration(JSON.stringify({ artworkId: null, sentences: invalid })));
});
