# Museum guide handoff and testing tasks

Handoff for the `usability-demo` branch, 30 October 2026.
The priority is natural conversation throughout a visit, including movement
between paintings and returning to earlier topics. The tasks below describe
the intended behavior; implementation alone does not establish that every
criterion has passed a listening test. The interface and guide speak English.

## Summary of additions

Added OpenAI Realtime voice conversation and two connected loops: the main
loop talks to the visitor, while the background loop prepares artwork context
and researches additional questions when needed. It delivers findings and
sources to the guide as short cue cards. Also added visit memory, artwork
position context, transitions when selecting a work, spoken interruptions,
complete voice shutdown, and local monitoring of conversations, research,
model requests, and results.

## How the two loops and monitoring work

**Conversation loop:** receives speech or text and responds using the current
artwork, conversation history, and available cards. Selecting another painting
updates the context immediately. Longer prepared answers play in short
segments so the remaining old story can be dropped when the visitor moves.

**Context loop:** prepares artwork dossiers ahead of time. When the guide
lacks a fact, or the visitor requests additional information or verification,
it researches relevant museum sources and returns cards containing facts,
a visual detail, and source links. It responds to events and requests rather
than searching continuously while the visitor is silent or after every
question. A new card does not trigger speech by itself. A stale result after
a topic or artwork change must not restart the old answer.

**Monitoring:** available locally at `/monitor`. It displays the conversation
alongside research stages, queries, sources, and cards associated with each
question. More detailed events, outgoing requests, and incoming results are
stored in the ignored `.cache/guide-monitor.jsonl` file. Model names, timings,
and errors are available; secrets are redacted, and the models' private
reasoning is not exposed. Monitoring is currently a local development tool.

## Current behavior and remaining work

| Area | Currently implemented | Still to complete or validate |
| --- | --- | --- |
| Gallery entry | A generic recorded welcome and a separate voice connection acknowledgement; artwork positions are available in context. | One coherent opening that identifies works on the left, right, and ahead, and recommends a starting point. |
| Artwork selection | Retains the current short audio segment and delivers one transition to the new painting. | Naturally finish the current thought and begin meaningful content about the new painting without finishing the old long answer or repeating introductions. |
| Answer length | Separate instructions for narrow questions and longer descriptions; a longer description currently targets roughly 120–180 words. | Tune detail to the request through listening tests rather than imposing the same sentence count on every answer. |
| Research | On-demand lookup, a brief announcement or known part of the answer before lookup, and continuation after the result. | Validate the actual waiting experience, citations, failures, and interrupted research. |
| Memory | Bounded history and cards in the same browser tab's `sessionStorage`. | Resume each painting's earlier topics during a long visit without mixing artworks or losing important visitor interests. |

Left, right, and ahead are anchored at the gallery entrance while facing the
front wall; there is no head tracking. Memory limits matter for testing: up to
80 messages and 48 cards are retained, while the compact visit context includes
initial visitor statements and the last 16 messages. This does not guarantee
access to the complete earlier discussion of every painting.

## Follow-up tasks

### T1 Automatic opening and gallery orientation

**Goal:** after entry with voice enabled, the guide starts naturally, explains
what is on the left, right, and ahead, and recommends a first painting.
It can briefly connect the works and begin a story without waiting for a question.

**Test:** start a fresh visit using **Enter with voice**, then repeat using
**Enter without voice**. During the introduction, ask “What is on my right?”
and then select another painting.

**Deliverable:** a working opening and recorded results for both entry modes.

**Acceptance criteria:** one coherent introduction with correct locations and
artwork names, without overlapping recorded and Realtime speech or duplicate
greetings. Silent entry produces no speech and does not activate the microphone.
The visitor can interrupt the spoken opening with a question.

### T2 Natural transitions after selecting a work

**Goal:** a click makes the new painting relevant immediately. The guide
finishes its current short thought, then naturally transitions to the new work,
for example, “As you move closer…”. It does not finish the entire previously
prepared answer. The transition should lead into meaningful artwork content
while giving the visitor a reasonable opportunity to join the conversation.

**Test:** select a work during the opening. During longer descriptions, move
A → B, B → C, C → A, and A → gallery. Repeat near the beginning and end of
a sentence, while the guide is silent, and with rapid successive selections.
Ask a question while moving.

**Deliverable:** consistent transitions from the entrance, between paintings,
and back to the gallery, with recorded examples and measured transition times.

**Acceptance criteria:** no cuts in the middle of a word, continuation of the
remaining old story, repeated answers to old questions, or duplicate arrival
announcements. With rapid clicks, the latest selection wins. A new question
takes priority over scheduled narration. Record noticeable gaps and transitions
that sound mechanical.

### T3 Natural answer length and detail

**Goal:** normal conversation with enough description and storytelling. A
narrow question gets a direct answer; a requested description gets a connected
account of visible details, background, and meaning. Longer answers must
preserve the transitions described in T2.

**Test:** for the same painting, ask “Who painted this?”, “Describe this
painting to me”, “Tell me more about the story”, “Keep it brief”, and a short
follow-up such as “Why?”. Select another work during a longer answer.

**Deliverable:** examples of short, medium, and more detailed answers, with
behavior adjusted if answers sound excessively brief or drawn out.

**Acceptance criteria:** answers match the request, add concrete detail, and
end naturally. They do not repeat their opening between audio segments,
recycle the same facts in response to “tell me more”, or offer the same
follow-up after every answer. Word count is a guide rather than the sole
measure of quality.

### T4 Research with natural waiting and verifiable sources

**Goal:** answer known information immediately. When only part is missing,
the guide can first share a relevant verified fact, then briefly announce
what it is checking. When the answer is missing, it acknowledges the lookup
and continues when the result arrives. It must not invent content to fill time.

**Test:** compare a known question with one that requires new research.
Example: “What did Girl in the Spotlight reveal about the background of
Girl with a Pearl Earring, and how did they establish it?”, followed by
“Which source supports that?” and “Can you find an independent source?”.
Repeat with a slow lookup and an unavailable service. Change painting or
question during research.

**Deliverable:** a record of the answer, announcement, actual query, findings,
sources, and failure behavior. Include a new question not already covered by
the initial dossier, because prefetch may already contain the example's answer.

**Acceptance criteria:** announcements accompany actual lookups, known answers
do not trigger unnecessary searches, and the continuation arrives once for the
current question. Sources support the specific claims. Failed access is
distinguished from a completed search without findings. Late results do not
return the conversation to an old topic.

### T5 Long visits and returning to earlier topics

**Goal:** after multiple circuits, the guide still knows the visitor's location,
interests, and previous discussion at each painting. Returning to a work allows
the conversation to resume without invented memories or a repeated full introduction.

**Test:** conduct a 45–60 minute visit with at least 100 total visitor and
guide messages to exceed the current 80-message retention limit.

1. At entry, say “I am most interested in light and everyday life, and I prefer simple explanations.”
2. At painting A, choose a specific detail and discuss it. Do the same at B and C with different topics.
3. Return to A and ask “Can we continue where we left off?” and “What detail were we discussing here?”.
4. Return to the gallery and request a recommendation based on the initial interests.
5. Repeat the circuit at least three times, including source questions, spoken interruptions, and artwork changes during research.
6. After exceeding the limit, check the initial interests and each painting's discussion again. Separately reload the same browser tab and check visit restoration.

Separately test pressure on the model's context with longer descriptions and
additional researched cards. One hundred messages exceeds the local retention
limit but does not itself establish that Realtime's context window is full.
Record available evidence of context usage, summarization or history removal,
and when behavior changes. If the model's limit is not reached, that part of
the test remains unverified.

**Deliverable:** a report with checkpoints at the beginning, middle, and end,
expected memories, and actual answers. If memory loss occurs, improve visit
summaries and topic retention per painting, then repeat the same scenario.
Record which older information dropped out of the available context.

**Acceptance criteria:** no artwork confusion, stale answers, or duplicate
continuations throughout the scenario. Initial interests and the key topic
at each painting remain available. The guide does not assume the visitor
heard discarded narration or invent forgotten details. Reconnection or reload
does not restart old answers.

### T6 Distinguish movement from spoken interruption

**Goal:** a click preserves the end of a short thought; visitor speech yields
the floor immediately. Fully disabled voice stays disabled.

**Test:** during an answer, say “Actually, I meant the house near the harbour”,
then add a correction after a short pause. Repeat during research and artwork
transitions. Press **Turn voice off**, speak nearby, change painting, and
submit a text question.

**Deliverable:** verification with a real microphone and speakers, including
time from speech onset to playback stopping and any continuation of old audio.

**Acceptance criteria:** old audio stops as soon as speech is detected, and
late audio does not restart it. The guide waits for the complete question and
answers the corrected version once. Disabled voice does not react to ambient
speech; text conversation still works. Re-enabling voice requires a user click.

### T7 Repeatable verification and result handoff

**Goal:** a colleague can repeat a test and connect an audible problem to the
specific events in the conversation and context loops.

**Test:** keep `/monitor` open during T1–T6. For a known answer, a lookup, a
failure, and a discarded late result, check the associated question, painting,
model, query, sources, and final answer. Repeat the basic circuit on a desktop
and one target mobile device.

**Deliverable:** a results table by task with **passed / failed / blocked**
status, code revision, device and browser, timestamp, reproduction steps,
expected and actual behavior, and a trace ID or log excerpt.

**Acceptance criteria:** every problem has repeatable steps. A research result
is not treated as proof that the guide spoke it or the visitor heard it.
Manual voice verification includes a recording or listener's notes. Tasks
T1–T6 have recorded outcomes, and blocked tests are not marked as passed.

## Setup and existing checks

Server key configuration and startup are described in the
[Realtime setup guide](realtime-cue-cards.md). Keep the key in ignored
`.env.local`; do not include it in a commit. Monitoring is available at
`http://127.0.0.1:5187/monitor` when the local server runs on port 5187.

```sh
npm run dev -- --host 127.0.0.1 --port 5187
npm test
npm run build
```

Existing local tests cover artwork context isolation, cards, memory,
interruption ordering, stale results, playback, and monitoring. Actual speech,
naturalness, and long conversations require the scenarios above. Optional
scripts test the real API and consume API credit:

```sh
node --experimental-transform-types scripts/smoke-research.mjs
node --experimental-transform-types scripts/smoke-research.mjs --spoken
node --experimental-transform-types scripts/smoke-sentence-transition.mjs --repetition --turner --restored
node --experimental-transform-types scripts/smoke-sentence-transition.mjs --story
node --experimental-transform-types scripts/smoke-sentence-transition.mjs --interrupt
```

These scripts use simulated playback or generated speech and do not replace
listening in a browser. If API credit or a required service is unavailable,
mark the live test as blocked. Technical details of the existing transition
and sentence-boundary limitations are in the
[voice navigation guide](voice-navigation.md).
