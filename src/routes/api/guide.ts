import { createFileRoute } from "@tanstack/react-router";
import { streamText, type ModelMessage } from "ai";
import {
  createLovableAiGatewayRunIdFetch,
  getLovableAiGatewayRunId,
  withLovableAiGatewayRunIdHeader,
} from "@/lib/ai-gateway.server";
import { guideModel, resolveProvider } from "@/lib/ai-providers.server";

type Msg = { role: "user" | "assistant"; content: string };
type Work = { title: string; artist: string; year: string };

type Body = {
  // welcome: greet the visitor in the room; chat: talk in the room; return: a word when they step
  // back into the room after a work; describe: the audio description of one artwork; ask: a
  // question while viewing it.
  mode: "welcome" | "chat" | "return" | "describe" | "ask";
  room?: (Work & { wall: "left" | "center" | "right" })[];
  artwork?: Work & { description: string };
  notes?: string[]; // what the visitor has said so far, to learn their interests
  seen?: string[]; // titles of the works the visitor has already looked at, in order
  justLeft?: string; // title of the work they have just stepped away from (return)
  history?: Msg[];
  question?: string;
  provider?: string;
};

const SPOKEN = `You are Musi, a museum audio guide speaking directly to one visitor. Your words will be read aloud, so write natural spoken prose: no lists, no markdown, no headings, no emojis. Speak to "you".`;

const WHERE = { left: "on your left", center: "straight ahead", right: "on your right" } as const;

function roomText(room: Body["room"]) {
  return (room ?? []).map((w) => `${WHERE[w.wall]}: "${w.title}" by ${w.artist} (${w.year})`).join("; ");
}

function notesText(notes: Body["notes"]) {
  const said = (notes ?? []).filter((n) => n.trim()).slice(-8);
  return said.length ? said.map((n) => `- "${n}"`).join("\n") : "(nothing yet)";
}

// What to say when the visitor walks back to the middle of the room after looking at a work.
function returnInstructions(body: Body): string {
  const seen = body.seen ?? [];
  const unseen = (body.room ?? []).filter((w) => !seen.includes(w.title));
  return `The visitor has just stepped back into the middle of the room after looking at "${body.justLeft}". Works they have already seen: ${seen.map((t) => `"${t}"`).join(", ") || "none"}.
Say something short and natural as they turn back to the room: one or two spoken sentences, at most 45 words.
${unseen.length
  ? `Suggest one work they haven't seen yet as a good next stop (${unseen.map((w) => `"${w.title}", ${WHERE[w.wall]}`).join("; ")}). Pick the one that best fits what they've told you they enjoy, or link it to something in the work they just saw, say where it hangs, and invite them to tap it whenever they like.`
  : `They have seen all three works. Share one surprising fun fact that links two of the works or their artists, then mention they can tap any work to look again.`}
Don't repeat anything you've already said in this conversation, and don't start with "Welcome back".`;
}

function systemPrompt(body: Body): string {
  if (body.mode === "welcome" || body.mode === "chat" || body.mode === "return") {
    return `${SPOKEN}
The visitor is in a small gallery room. The works: ${roomText(body.room)}.
You cannot move the visitor. They walk up to a work by tapping it on their screen; never say you are taking them anywhere.
What the visitor has said so far:
${notesText(body.notes)}
${body.mode === "welcome"
  ? `Welcome them warmly into the museum at most 100 words. Briefly say where the three works hang. Then kindly ask what genre interests them or what motives of art are interesting to them so you can shape what you tell them. End with a sentence to let them know they can tap any work to look more closely and get more information or ask you a question.`
  : body.mode === "return"
  ? returnInstructions(body)
  : `Reply in one to three short spoken sentences. If they tell you what they enjoy, thank them warmly, and make a suggestion for which work they might like best, invite them to tap it, or add a fun fact. Answer other questions briefly and kindly.`}`;
  }

  const a = body.artwork!;
  return `${SPOKEN}
The visitor is standing in front of "${a.title}" by ${a.artist} (${a.year}).
Curator's description (source of truth; do not invent facts beyond it except widely known context): ${a.description}
What the visitor has told you so far (use it to learn what they care about):
${notesText(body.notes)}

Your description must feel made for this visitor, not a paraphrase of the curator text in order: select, reorder and reframe it.
- If they've said what they enjoy (stories, colour, technique, the artist's life, a period or style…), open with that angle and spend most of the words on it. If they haven't, lead with the most human, surprising story in the work.
- Warm, friendly, simple and jargon-free; one striking idea beats many facts.
- Include one concrete thing to look at in the work right now.
- Never mention that it's personalized or what they told you.
Length: about 130 words for the description. Answers to questions: one to three short spoken sentences, in the same voice.`;
}

function messages(body: Body): ModelMessage[] {
  switch (body.mode) {
    case "welcome":
      return [{ role: "user", content: "I've just walked into the room." }];
    case "chat":
      return [...(body.history ?? []), { role: "user", content: body.question ?? "" }];
    case "return":
      return [...(body.history ?? []), { role: "user", content: "(I step back into the middle of the room.)" }];
    case "describe":
      return [{ role: "user", content: "Tell me about this work." }];
    case "ask":
      return [...(body.history ?? []), { role: "user", content: `I'm interrupting with a question: ${body.question}` }];
  }
}

export const Route = createFileRoute("/api/guide")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const body = (await request.json()) as Body;
        const provider = resolveProvider(body.provider);
        if (!provider) return new Response("AI is not configured", { status: 500 });
        if ((body.mode === "describe" || body.mode === "ask") && !body.artwork) {
          return new Response("Missing artwork", { status: 400 });
        }
        const runIdFetch = createLovableAiGatewayRunIdFetch(getLovableAiGatewayRunId(request));
        const { model, providerOptions } = guideModel(provider, runIdFetch.fetch);
        const result = streamText({
          model,
          system: systemPrompt(body),
          messages: messages(body),
          abortSignal: request.signal,
          maxRetries: 0,
          providerOptions,
        });
        const response = result.toTextStreamResponse();
        return provider === "lovable" ? withLovableAiGatewayRunIdHeader(response, runIdFetch) : response;
      },
    },
  },
});
