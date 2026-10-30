# Voice navigation

Each artwork in the room context includes its ID, wall, `galleryPosition` and
`positionReference`. Left, right and front are measured from the entrance while
facing the front wall. After arrival, the selected artwork also has
`currentViewPosition: "in front of you"`. These are known gallery positions,
not head tracking or an estimate from the microphone.

Selecting a painting updates the scene immediately. Once OpenAI acknowledges
the context, `transitionNarration()` keeps the audible audio segment and removes
unheard queued segments about the previous scene. It starts generating the new
painting introduction while the retained segment plays, whenever the transport
and generation timing allow. The guide is prompted to connect the movement to a
visual detail naturally, without a formal restart. Arrival updates the scene
again and does not schedule a duplicate introduction.

Navigation content is prepared as text with `input: []`, the current scene and
recent generated speech explicitly marked as facts to avoid repeating. This
excludes the old audio/question history from the transition request. A forced
`narrate_answer` call returns at most the requested bridge count (one in the app).
The voice then reads that prepared line in a separate audio response with empty
input too. There is no direct audio introduction that can re-answer the old question.
Connection acknowledgements likewise read only their fixed line without old history.

Spoken interruption follows a different rule from navigation: on the first VAD
speech-start event, playback stops immediately, generation is cancelled, and the
heard portion is truncated in the server conversation. Unheard queued items and
late chunks/transcripts from the cancelled reply are discarded. The microphone
remains open. New responses wait until speech ends AND all VAD utterance IDs have
their transcripts; a first transcript arriving after a second speech onset cannot
start an answer over the visitor's clarification. The hook also ignores older
asynchronous reply preparations when a newer transcript arrives.

Answer length is separate from playback segment length. Narrow questions receive
a brief answer. An explicit request for a description, story or detailed explanation
normally receives 120–180 words in 6–8 sentences, adapting to the requested length.
Realtime composes every answer, including brief replies and recommendations, once through `narrate_answer`; the existing
audio queue then reads each prepared sentence verbatim, with at most one segment
buffered ahead. It does not ask the original question again for every sentence.
The tool accepts one sentence for a brief reply and up to ten entries for a story.
Multi-sentence entries are split with English sentence segmentation before playback,
so navigation retains one actual sentence rather than a whole paragraph.
Ordinary replies require a tool choice between narration and research; only real
research may have a short direct audio introduction. A recommendation can refer
to a room artwork without selecting it. The actual selection takes priority and
is checked again after the plan acknowledgement. On the buffered WebSocket path,
audio produced during planning is held until the tool call arrives: a real lookup
releases its introduction; narration discards any unsolicited filler or summary
and reads only the prepared sentences.
The story stops when its prepared sentences end. Navigation and new questions
cancel its remaining queue; stale plan acknowledgements cannot restart it.

Each painting
selection requests one short bridge with a fresh visual detail, then waits for
the visitor. It does not force three continuation responses or repeat a previously
answered question, title or location. Arrival only updates context. A question
during the walk supersedes the introduction; arrival cannot restart it. Navigation
uses existing context without initiating research; visitor questions retain tool access.
When moving away from a different recommended work, the bridge briefly names the
newly selected painting so the change is clear.
WebSocket PCM allows future audio to be removed without
cutting the current segment. Discarded transcripts are excluded from visit memory.
The global one-sentence answer limit has been removed. The short limit applies
only to navigation bridges. Research happens before a story requiring missing
evidence; after its result, only the narration tool is available, preventing an
accidental repeat search. Unspoken drafts are removed from model history on a
new question or navigation; actual spoken messages remain.

There is no Realtime command to stop an arbitrary response exactly at the next
sentence. The API provides cancellation and millisecond-based truncation, without
precise transcript/audio alignment. The model can still produce more than one
sentence in a segment despite instructions, so this is a short-segment handoff,
not a guaranteed punctuation boundary. Network or model delays can also leave a
gap. WebRTC fallback retains the short segment but prepares its next segment
after playback, because the application cannot selectively edit its RTP buffer.
See [OpenAI's Realtime conversation guide](https://developers.openai.com/api/docs/guides/realtime-conversations).

**Enter without voice** opens the gallery without a microphone request or speech.
**Turn voice off** stops playback, cancels pending narration/research, closes the
connection and stops microphone tracks. Text questions and visible descriptions
remain available. Voice can only resume through **Enable voice**.

Automated tests cover position fields, preserving the audible segment, removing
queued old audio, seamless PCM scheduling, rapid navigation, discarded memory,
late cancellation events and microphone shutdown. The optional live smoke test
uses the real Realtime model with a simulated playback clock, without a physical
microphone or speakers, and consumes API credit:

```sh
node --experimental-transform-types scripts/smoke-sentence-transition.mjs
node --experimental-transform-types scripts/smoke-sentence-transition.mjs --repetition
node --experimental-transform-types scripts/smoke-sentence-transition.mjs --repetition --turner --restored
node --experimental-transform-types scripts/smoke-sentence-transition.mjs --story
node --experimental-transform-types scripts/smoke-sentence-transition.mjs --interrupt
node --experimental-transform-types scripts/smoke-sentence-transition.mjs --recommendation
```

It verifies that the new painting audio is buffered before the old segment ends,
and that the discarded old continuation does not enter heard-transcript memory.
The repetition scenario asks what is in front, selects Seurat's painting, then
checks that the single bridge adds a detail without repeating the identification
and that arrival and playback completion do not trigger further replies.
The story scenario asks for a rich description and checks its length, exact
sentence order, lack of added introductions, and silence after completion.
The interruption scenario synthesizes a correction with Realtime and streams it
back in 40 ms PCM chunks during a simulated spoken reply. It checks real VAD,
immediate local playback stop and a reply to the correction, without a physical
microphone. It requires available API credit; exhausted credit prevents a live
run, while the deterministic race and late-audio regression tests remain local.
Listen in a real browser to assess prosody and pauses on the target device.
