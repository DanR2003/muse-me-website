# Realtime i cue kartice

Implementacija je na grani `usability-demo`. Glasovni model ostaje
`gpt-realtime-2.1-mini`; istraživanje koristi `gpt-6-luna` i web pretraživanje
službenih muzejskih domena.

## Lokalno pokretanje

Koristi Node.js 24 i instaliraj ovisnosti s `npm install`. Serverski
`OPENAI_API_KEY` postavlja se u **`.env.local`**, koja je ignorirana u Gitu.
Predložak varijabli je `.env.example`. Stvarni ključ nikad nema prefiks `VITE_`.
Ako promijeniš ključ, ponovno pokreni razvojni server.

```sh
npm run dev -- --host 127.0.0.1 --port 5187
npm test
npm run build
```

Za objavljenu aplikaciju postavi iste serverske varijable u tajne hosting
okruženja. Lokalna `.env.local` ne prenosi se pushom na GitHub ili Lovable.
Nemoj dodavati privatni ključ u praćenu `.env` datoteku ovog projekta.

## Uključivanje razgovora

The interface and all new guide replies are in English. On the landing page,
choose **Enter with voice**, or press **Enable voice** in the gallery
or artwork view. Allow microphone access. **Realtime connected** means the
connection is ready. Speak freely, or use the microphone button to mute.
The same connection and microphone state are preserved while walking.

**Turn voice off** stops playback, closes the connection and releases the microphone.
**Enter without voice** starts a silent visit with visible text answers. Voice stays
off until explicitly enabled; nearby conversation cannot reactivate it.
Errors offer **Try again**; **Cancel** stops an attempt in progress.
Use Chrome or Edge if the embedded browser cannot access the microphone.
Deployed applications require HTTPS.

Selecting an artwork immediately sends `approaching_artwork`; arrival sends
`arrived_at_artwork`, with the artwork ID and timestamp. Realtime keeps the
audible speech segment, removes queued old segments and prepares a short,
natural transition to the new painting. See [voice navigation](voice-navigation.md)
for buffering, position context, verification and sentence-boundary limitations.

## Dva loopa

The default voice transport is buffered WebSocket PCM, with WebRTC as a fallback.
Aplikacija čeka i otvoren kanal i događaj
`session.created`, a zatim potvrdu prihvata konteksta. Ako prvi prijenos ne uspije ili
poruke ostanu bez potvrde, zatvara taj pokušaj i jednom pokušava drugi prijenos s
novim kratkotrajnim tokenom. Taj prijenos koristi PCM16 mono na 24 kHz, ulazni
AudioWorklet i red reprodukcije kroz Web Audio. Prekid briše neodsvirani zvuk
i šalje `conversation.item.truncate` s brojem milisekundi koje su odsvirane.
Uspjeli prijenos pamti se do kraja otvorenog posjeta za brže ponovno spajanje.

WebSocket je podržan i u pregledniku s kratkotrajnim tokenom; pogledaj
[službenu OpenAI dokumentaciju](https://developers.openai.com/api/docs/guides/voice-websockets).

1. **Razgovor:** preglednik prima kratkotrajni token s `/api/realtime-session`
   i uspostavlja Realtime vezu. Projektni ključ ostaje na serveru. Prate se
   transkripti korisnika i vodiča, trenutačno djelo i prekidi.
2. **Kontekst:** pri početku posjeta pripremaju se dosjei triju slika u sobi.
   Odabir slike također pokreće pripremu. Vodič ima alat
   `lookup_artwork_context` za pitanje na koje postojeće znanje nema odgovor.

Kustos na `/api/context` koristi kanonske podatke djela iz repoa. Kartica sadrži
temu, kratke činjenice, vizualni detalj, mogući nastavak i izvore. Za dodatne
istražene kartice prihvaćaju se samo URL-ovi službenih muzeja koji su stvarno
vraćeni u rezultatima pretraživanja. To provjerava podrijetlo poveznice;
činjenična točnost sažetka i dalje zahtijeva evaluaciju. Ako istraživanje ne
uspije ili je isključeno, ostaje izvorni kustoski opis, označen `curator-only`.

Istraživač reagira na događaje; ne vrti pretrage dok je korisnik tih. Promjena
slike ili novi korisnikov govor poništava zastarjeli upit. Nema automatskog
pretraživanja nakon svakog pitanja. Izričiti pozivi alata dijele isti upit za
trenutačni govorni potez. Rezultati za drugu
sliku ne ubacuju se u aktualni odgovor.

## Slanje kartice sadašnjem Realtimeu

Realtime najprije provjerava opis, postojeće kartice i razgovor. S
`tool_choice: "auto"` može odmah odgovoriti ili zatražiti nedostajuću činjenicu
kroz `lookup_artwork_context`. Nema pravila koje prisiljava istraživanje zbog
samog oblika pitanja. To vrijedi za upisano pitanje i govor. Semantic VAD
prepoznaje kraj govora i može prekinuti vodiča, ali `create_response: false`
sprječava odgovor prije nego klijent sinkronizira kontekst nakon transkripta.

Samo kad treba novi dohvat, vodič kratko kaže, primjerice: „Samo trenutak,
provjerit ću muzejske izvore.” Isti zahtjev odmah uključuje vidljivi status
„Provjeravam muzejske izvore…”. Status se uklanja po završetku, pogrešci,
prekidu, novom pitanju ili promjeni slike. Konačni odgovor čeka rezultat alata.

Pitanje „Iz kojeg izvora dolaze te informacije?” koristi postojeće kartice i
njihove naslove/poveznice, ako za isto djelo postoje istražene kartice. Time se
čuva veza između prethodnog odgovora i njegova izvora. Neuspjeh istraživačkog
servisa mora se opisati kao trenutačna nemogućnost provjere, a ne kao dokaz da
informacija ne postoji.

Regresijski test za „Girl in the Spotlight” pokreće stvarni Realtime: poznati
odgovor bez pretrage, nedostajuće znanje uz izgovorenu najavu, ponovno
korištenje rezultata bez nove pretrage, pitanje o izvoru i simulirani prekid
istraživačkog servisa:

```sh
node --experimental-transform-types scripts/smoke-research.mjs
node --experimental-transform-types scripts/smoke-research.mjs --spoken
```

Druga varijanta generira govorni upit na engleskom i šalje PCM u Realtime radi
provjere transkripcije i usmjeravanja pitanja. Ne koristi fizički mikrofon.
Obje varijante troše API kredit; `--spoken` dodatno koristi TTS s lokalnim
serverskim ključem. Ključ se ne zapisuje u skriptu niti ispisuje.

Postojeći WebRTC podatkovni kanal `oai-events` nosi JSON poruku:

```js
dataChannel.send(
  JSON.stringify({
    type: "conversation.item.create",
    event_id: "cue_update_1",
    item: {
      id: "ctx_example_1",
      type: "message",
      role: "system",
      content: [
        {
          type: "input_text",
          text: "Referentni podaci o trenutačnom djelu: ...",
        },
      ],
    },
  }),
);
```

To dopunjuje kontekst. **Ne šaljemo `response.create` samo zato što je stigla
kartica**, pa vodič ne započinje novi monolog. `RealtimeVoice.setContext()`
čeka potvrdu `conversation.item.added` (ili stariju `created`), a zatim uklanja
prethodni zapis istog kontekstnog mjesta. Odvojeno se održavaju `scene` i
`visit`. JSON podaci jasno su odvojeni od pravila ponašanja.

Ako je sam vodič tražio istraživanje putem alata, rezultat se vraća kao
`function_call_output` s izvornim `call_id`. Tada se pokreće nastavak odgovora,
ako su slika i pitanje još aktualni. Novi odgovor čeka završetak otkazanog
odgovora kako se dva odgovora ne bi sukobila.

## Kako bi se slalo GPT Liveu

GPT Live je drugi API; ovaj projekt zasad ostaje na Realtimeu. U Live sesiji
ekvivalent tihe cue kartice bio bi:

```js
connection.send({
  type: "session.thinking.append",
  event_id: "cue_update_1",
  delegation_id: null,
  content: "Kratki provjereni kontekst o trenutačnoj slici, s izvorom.",
});
```

Za samostalno prikupljeni kontekst koristi se `delegation_id: null`; za rezultat
poznate delegacije koristi se njezin ID. Svaki append smije imati do 500 tokena.
`session.thinking.append` daje kontekst za kasnije odgovore.
`session.commentary.append` koristi se kada informaciju treba izgovoriti.
`session.instructions.append` služi aplikacijskim pravilima ponašanja.
Potvrdu povezuješ putem `client_event_id`; potvrda ne dokazuje da je informacija
izgovorena ili čuta. U GPT Live ne šalje se Realtimeov `conversation.item.create`.

## Memorija, trošak i provjera

Transkripti, posjećena djela i kartice čuvaju se u `sessionStorage` iste kartice
preglednika, s ograničenom količinom povijesti. Ostaju pri osvježavanju stranice,
ali nisu baza korisničkih računa ni sinkronizacija među uređajima. Prekinuti
odgovor označava se kao potencijalno nepotpuno čut. Transkript bilježi generirani
govor, ne jamči koliko je korisnik čuo.

Javni dosjei predmemoriraju se u procesu servera do 24 sata; fallback se
predmemorira jednu minutu. Server restart ili drugi serverless proces ima
vlastitu predmemoriju. Pitanja s poviješću posjeta nisu u zajedničkoj serverskoj
predmemoriji. Svaki zahtjev koristi `store: false`. Web pretraživanje i kustoski
model naplaćuju se dodatno uz Realtime.

Automatski testovi pokrivaju memoriju, izolaciju slika, kasne rezultate,
ispravke pitanja, izvore, tihu injekciju i redoslijed prekidanja. Opcionalni
`node scripts/smoke-realtime.mjs` poziva stvarni API preko lokalnog servera i
troši malu količinu API kredita. Provjerava kratkotrajni token, potvrdu kartice
i odgovor koji koristi karticu, bez ispisivanja ključa. Zasebno testiraj stvarni
mikrofon, zvučnike, prekide i engleski izgovor u pregledniku.

Izvori: [Realtime događaji](https://developers.openai.com/api/reference/resources/realtime/client-events),
[GPT Live kontekst](https://developers.openai.com/api/docs/guides/live-conversations),
[GPT Live delegiranje](https://developers.openai.com/api/docs/guides/live-delegation).

## Lokalni AI monitor

Otvori `/monitor` u drugoj kartici dok razgovaraš s vodičem. Lijevo su poruke
posjetitelja i odgovori vodiča u obliku chata, a desno istraživanje i cue kartice
poravnate s pitanjem kojem pripadaju. Oba stupca pomiču se zajedno, uključujući
u užem prozoru. Odgovori se dopisuju tijekom generiranja, bez dupliciranja poruka.

Monitor prima događaje preko SSE-a. Istraživač također koristi Responses API
streaming pa se odmah vide stvarne faze pripreme, pretrage, čitanja izvora i
pisanja kartica. Gotovi nacrti prikazuju se prije dovršetka, ali nisu dokaz i
ne šalju se vodiču dok završni odgovor i izvori ne prođu postojeću validaciju.
Uz kartice su nazivi izvora, poveznice i vrijeme slanja vodiču. JSON ostaje
u razvojnom logu, a ne u korisničkom prikazu. Izbornik odvaja razgovore različitih
posjetitelja.

Log je u ignoriranom `.cache/guide-monitor.jsonl`, s jednom rotiranom datotekom
`.previous` (oko 8 MiB svaka); UI drži zadnjih 1000 događaja. Ključevi i tokeni
su redaktirani, audio sadržaj se ne sprema, a interno razmišljanje modela nije
dostupno. WebRTC audio ide izravno OpenAI-ju: aplikacija vidi transkripte i
kontrolne događaje, ne cijeli audio sadržaj. WebSocket audio ima brojače paketa.
Monitor je dostupan samo preko localhosta u razvojnom načinu, ne u produkciji.

Neuspjeh istraživanja sada vraća `diagnostics` s razlogom i trace ID-om umjesto
tihog fallbacka. Server čeka najviše 40 s, a klijent 55 s, uključujući mrežni
prijenos. Neuspješan prefetch može se ponovno pokušati tijekom istog posjeta.

## Vrijeme spajanja

Realtime se otvara samo na izričit klik, a ista sesija koristi se kroz cijeli
posjet. Promjena slike ne otvara novu sesiju. Nema unaprijed otvorenih sesija
za sve posjetitelje ni dijeljenja jedne konverzacije između korisnika.

Mikrofon i izdavanje kratkotrajnog tokena kreću paralelno. Tijekom tog koraka
učitava se i audio worklet, koji se ponovno koristi pri kasnijim spajanjima.
Buffered WebSocket is the default to support speech transitions. After a successful connection,
the browser remembers the working transport for 24 hours in localStorage. Sprema se samo naziv
transporta i rok, nikad token. Ako izabrani transport ne radi, pokušava se drugi.
WebRTC dobiva ukupno 6 sekundi za uspostavljanje, umjesto niza dugih čekanja.
Token i mikrofon za rezervni pokušaj ponovno se pribavljaju paralelno.

Monitorovi `connection/stage` događaji razdvajaju `microphone`, `session`,
`transport`, `context` i ukupni `ready`, uz transport i trajanja. `ready` ne
znači da se već čuje prvi audio. `scripts/smoke-realtime.mjs` dodatno mjeri
token, WebSocket, potvrdu konteksta i prvi audio; to je mrežni test bez
fizičkog mikrofona, ne jamstvo vremena u svakom pregledniku ili deployu.
