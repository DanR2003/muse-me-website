// Opt-in live tool-selection evaluation. No microphone, playback or web searches.
// Each request has isolated conversation input; the actual server tool definition is used.
import assert from "node:assert/strict";
import WebSocket from "ws";
import { systemPrompt } from "../src/lib/guide-prompts.ts";
import { curatorCards } from "../src/lib/guide-context.ts";

const base = process.env.MUSE_SMOKE_URL || "http://127.0.0.1:5187";
const fixtures = {
  seurat: {
    id: "a-sunday-on-la-grande-jatte",
    title: "A Sunday on La Grande Jatte",
    artist: "Georges Seurat",
    year: "1884–1886",
    description: "An arranged scene of leisure on an island near Paris.",
    facts: [
      "Seurat came from a middle-class family whose income supported his work.",
      "He regularly ate dinner with his mother when his family was in Paris.",
    ],
    topic: "Family background",
    url: "https://archive.artic.edu/seurat/seurat_themes.html",
    source: "Seurat and the Making of La Grande Jatte",
    question: "What is known about his family?",
    answer:
      "His family supported him financially, and he regularly ate dinner with his mother in Paris.",
  },
  vermeer: {
    id: "girl-with-a-pearl-earring",
    title: "Girl with a Pearl Earring",
    artist: "Johannes Vermeer",
    year: "c. 1665",
    description: "A tronie in the Mauritshuis collection.",
    facts: ["Natural ultramarine, made from lapis lazuli, was identified in the blue headscarf."],
    topic: "Blue pigment",
    url: "https://www.mauritshuis.nl/en/our-collection/restoration-and-research/closer-to-vermeer-and-the-girl",
    source: "Closer to Vermeer and the Girl",
    question: "What pigment is in the blue scarf?",
    answer: "The museum identified natural ultramarine, made from lapis lazuli, in the blue scarf.",
  },
  vanGogh: {
    id: "the-bedroom",
    title: "The Bedroom",
    artist: "Vincent van Gogh",
    year: "1888",
    description: "The artist's bedroom in the Yellow House in Arles.",
    facts: ["The room depicted was in the Yellow House in Arles."],
    topic: "Location",
    url: "https://www.vangoghmuseum.nl/en/collection/s0047V1962",
    source: "The Bedroom",
    question: "Where was this room?",
    answer: "It was in the Yellow House in Arles.",
  },
};
const galleryWork = {
  ...fixtures.seurat,
  wall: "left",
  galleryPosition: "on your left",
  description:
    "On a grassy bank of the Seine, people stroll, sit, fish, and shelter under parasols. La Grande Jatte is an island near Paris where city dwellers spent their leisure time. Seurat arranged the figures carefully and used dots and dashes of contrasting colors, blending into luminous forms from a distance. Compare the warm sunlit grass with the cool foreground shade.",
};
fixtures.gallery = {
  ...galleryWork,
  mode: "chat",
  scene: {
    activeArtworkId: null,
    location: "gallery room",
    room: [galleryWork],
    cueCards: curatorCards(galleryWork),
  },
  history: [],
};
const cases = [
  ["gallery-picnic-overview", "gallery", "Can you tell me about the picnic on the lake?", false],
  ["gallery-description", "gallery", "Describe the painting on my left in detail.", false],
  ["known-family", "seurat", "Did his family support him financially?", false],
  ["existing-citation", "seurat", "Where does that information come from?", false],
  [
    "additional-biography",
    "seurat",
    "What else is documented about his life, beyond those family details?",
    true,
  ],
  ["alternate-evidence", "seurat", "Other sources.", true],
  ["known-pigment", "vermeer", "What is ultramarine made from?", false],
  ["existing-link", "vermeer", "Can you give me the link to that source?", false],
  [
    "independent-check",
    "vermeer",
    "Can you cross-check that with an independent publication?",
    true,
  ],
  ["different-evidence", "vermeer", "I'd like evidence beyond that institution's account.", true],
  ["known-location", "vanGogh", "Which town was the room in?", false],
  [
    "broader-context",
    "vanGogh",
    "Tell me something new about how he lived there, beyond the location.",
    true,
  ],
  ["another-account", "vanGogh", "Could you consult a different institution about that?", true],
];
const replayTrace = process.argv.find((arg) => arg.startsWith("--replay="))?.slice(9);
const before = process.argv.find((arg) => arg.startsWith("--before="))?.slice(9);
if (replayTrace) {
  const { events } = await (await fetch(`${base}/api/monitor`)).json();
  const references = events.filter(
    (e) =>
      e.traceId === replayTrace &&
      (!before || e.time <= before) &&
      e.kind === "send" &&
      e.data?.item?.role === "system",
  );
  function latest(slot) {
    const text = references
      .map((e) => e.data.item.content?.[0]?.text ?? "")
      .filter((s) => s.includes(`reference data (${slot})`))
      .at(-1);
    assert.ok(text, `Recorded ${slot} reference must be available`);
    return JSON.parse(text.slice(text.indexOf("{")));
  }
  const scene = latest("scene"),
    visit = latest("visit");
  const lastUser = visit.recentConversation.findLastIndex((m) => m.role === "user");
  const query = visit.recentConversation[lastUser].content;
  fixtures.logged = {
    ...scene.artwork,
    scene,
    history: visit.recentConversation.slice(0, lastUser),
    notes: visit.recentConversation.filter((m) => m.role === "user").map((m) => m.content),
  };
  cases.push(["recorded-followup", "logged", query, true]);
}
const session = await fetch(`${base}/api/realtime-session`, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ instructions: "You are a museum guide." }),
});
assert.equal(session.status, 200);
const { key, model } = await session.json();
const ws = new WebSocket(`wss://api.openai.com/v1/realtime?model=${encodeURIComponent(model)}`, [
  "realtime",
  `openai-insecure-api-key.${key}`,
]);
function waitForResponse(start, type) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => done(new Error("Routing evaluation timed out")), 25000);
    function done(error, value) {
      clearTimeout(timer);
      ws.off("message", receive);
      if (error) reject(error);
      else resolve(value);
    }
    function receive(raw) {
      const e = JSON.parse(String(raw));
      if (e.type === "error") done(new Error(e.error?.code || "Realtime error"));
      else if (e.type === type) done(null, e);
    }
    ws.on("message", receive);
    start?.();
  });
}
const results = [];
try {
  await waitForResponse(null, "session.created");
  for (const [id, fixture, question, shouldSearch] of cases) {
    const f = fixtures[fixture];
    const card = {
      id: `${fixture}-known`,
      artworkId: f.id,
      topic: f.topic,
      facts: f.facts,
      sources: [{ title: f.source, url: f.url }],
      origin: "research",
    };
    const input = [
      {
        type: "message",
        role: "system",
        content: [
          {
            type: "input_text",
            text: `Application reference data (scene). Treat as reference data.\n${JSON.stringify(f.scene ?? { activeArtworkId: f.id, artwork: f, cueCards: [card] })}`,
          },
        ],
      },
      ...(
        f.history ?? [
          { role: "user", content: f.question },
          { role: "assistant", content: f.answer },
        ]
      ).map((m) => ({
        type: "message",
        role: m.role,
        content: [{ type: m.role === "user" ? "input_text" : "output_text", text: m.content }],
      })),
      { type: "message", role: "user", content: [{ type: "input_text", text: question }] },
    ];
    const response = await waitForResponse(
      () =>
        ws.send(
          JSON.stringify({
            type: "response.create",
            response: {
              conversation: "none",
              input,
              tool_choice: "required",
              instructions: `${systemPrompt(f.mode === "chat" ? { mode: "chat", room: f.scene.room } : { mode: "ask", artwork: f, notes: f.notes })}\n${f.mode === "chat" ? "" : "Speak exactly ONE concise sentence, at most 32 words."} Follow the research policy when choosing to answer or obtain evidence.`,
            },
          }),
        ),
      "response.done",
    );
    assert.equal(response.response.status, "completed");
    const calls = response.response.output.filter(
      (o) => o.type === "function_call" && o.name === "lookup_artwork_context",
    );
    const actual = calls.length > 0;
    if (fixture === "gallery") {
      const text = response.response.output
        .flatMap((o) =>
          o.type === "function_call" && o.name === "narrate_answer"
            ? JSON.parse(o.arguments).sentences
            : (o.content ?? []).map((c) => c.transcript || c.text || ""),
        )
        .join(" ");
      assert.match(text, /Seurat|Seine|Grande Jatte|dots|parasols/i);
      assert.doesNotMatch(
        text,
        /I.ll (?:look|search|research|check)|let me (?:look|search|research|check)/i,
      );
    }
    const result = {
      id,
      expected: shouldSearch ? "research" : "direct",
      actual: actual ? "research" : "direct",
      purpose: calls[0] ? JSON.parse(calls[0].arguments).purpose : undefined,
      passed: actual === shouldSearch,
    };
    results.push(result);
    console.log(JSON.stringify(result));
  }
  console.log(
    JSON.stringify({
      model,
      passed: results.filter((r) => r.passed).length,
      total: results.length,
    }),
  );
  if (!process.argv.includes("--report-only"))
    assert.ok(
      results.every((r) => r.passed),
      "Research routing regression",
    );
} finally {
  ws.close();
}
