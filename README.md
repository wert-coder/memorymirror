# MemoryMirror

A calm, privacy-first memory companion for the people you love.

**Live:** [memorymirror-app.pages.dev](https://memorymirror-app.pages.dev) · **Source:**
[github.com/wert-coder/memorymirror](https://github.com/wert-coder/memorymirror)

| Mirror | Moments | People |
| --- | --- | --- |
| <img src="docs/screenshots/mirror.png" width="240" alt="Mirror waiting for the camera"> | <img src="docs/screenshots/timeline.png" width="240" alt="Timeline of memories"> | <img src="docs/screenshots/people.png" width="240" alt="The people in your circle"> |
| **A person** | **Settings** | |
| <img src="docs/screenshots/person.png" width="240" alt="A person's profile"> | <img src="docs/screenshots/settings.png" width="240" alt="Privacy and AI settings"> | |

MemoryMirror is a mobile-first PWA and a **memory aid for people living with memory loss**, built to
be set up and maintained by someone who cares for them. It recognises familiar faces, surfaces the
right detail at the right moment, and keeps the important parts of conversations.

It is **not a medical device**. It does not diagnose, treat, monitor, or prevent any condition.

Face data never leaves the browser. Audio only leaves the device when you deliberately stop a
recording and ask for a transcript. Nothing records in the background.

> **Status:** this is the phone-companion prototype of a glasses-oriented idea. A PWA cannot run a
> camera and microphone continuously in the background on iOS or Android, so the next hardware step
> is a native companion app, not a hidden always-on web app.

---

## What it does

### The mirror

- Live face detection with MediaPipe FaceLandmarker (GPU, with CPU fallback).
- On-device face recognition with OpenCV SFace (int8) through ONNX Runtime Web.
- Multiple faces tracked at once, with 5-point alignment and a confidence + margin check to avoid
  confusing two similar people.
- A presence card shows a person's name, relationship, and — the point of the product — **what you
  talked about last time** and **one thing to ask about**.
- "Looks like a familiar name" language when the match is less certain.
- A "Not them?" correction that hides a wrong match immediately.
- A new face can be enrolled after an explicit consent check; extra views can be added to an
  existing person, and individual face views can be removed from their profile.
- Nothing is recorded from the camera. The stream stays in the page and stops when you leave.

### Keeping memories

- An explicit consent check before the microphone opens, plus an audible chime and vibration when
  recording starts and stops. There is no covert mode.
- Record up to five minutes of audio. Audio is sent to Cloudflare Whisper only when you stop, and is
  not stored there.
- Llama 3.1 extracts a title, summary, memorable details, follow-ups, and tags.
- If the AI helper is unavailable, a private on-device extractor keeps a simple summary and lets
  you edit the transcript before saving.
- A conversation can belong to **several people** at once.
- Every saved moment can be edited, reassigned, or removed later.
- Write notes by hand, attach them to one or more people, and keep a timeline of everything.

### People and timeline

- A searchable circle of people with relationships, notes, good questions to ask, remembered faces,
  and moments together.
- Per-person consent notes: “They know their face is remembered here.” Recognition only uses face
  views for people whose consent is noted. Withdrawing consent removes that person’s saved face
  views and stops recognition; their moments stay.
- Person profiles with stats, face views, conversation starters, and all memories in one place.
- A searchable, filterable timeline grouped by day.
- Follow-ups surface as small "remember next time" prompts.

### Private by default

- People, face embeddings, face thumbnails, memories, and settings live in IndexedDB.
- No account, no analytics, no cloud library.
- The AI endpoints reject foreign browser origins and apply a best-effort per-IP rate limit, so
  another site cannot quietly spend the Workers AI allowance.
- Static responses carry a Content Security Policy and other security headers.
- JSON export/import for backups, with normalising validation and an atomic restore.
- Open tabs stay in step: withdrawing consent or changing the library in one tab updates the
  others without a reload.
- Demo library to explore the app without entering anything personal.
- One-tap erase for everything on the device.

---

## Consent and safety

MemoryMirror is designed around the people in front of the wearer, not only the person using it.

- **Ask first.** The app requires a confirmation that everyone present knows a recording may be
  made. A chime and vibration make the start and stop audible.
- **No background capture.** The camera is only used while the mirror is open. Audio is only
  captured after an explicit tap.
- **No live captions.** The earlier Web Speech preview was removed because browsers may send that
  audio to their own vendors. The only audio that leaves the device is the recording you choose to
  transcribe, and it goes to your Cloudflare deployment.
- **Correction is part of the design.** A wrong name can be dismissed, a wrong face view deleted,
  and a wrong summary edited. AI summaries should be treated as notes, not facts.
- **No medical claims.** MemoryMirror is a memory aid. It does not diagnose or treat memory loss.
  Discuss any care decisions with a qualified clinician.

---

## Stack

| Layer | Choice |
| --- | --- |
| UI | React 19, TypeScript, Tailwind CSS v4, lucide-react |
| Build | Vite 8, vite-plugin-pwa |
| Local data | IndexedDB via `idb` |
| Face detection | `@mediapipe/tasks-vision` FaceLandmarker |
| Face recognition | OpenCV SFace int8 + `onnxruntime-web` 1.17.1 (single-threaded WASM) |
| AI | Cloudflare Pages Functions with Workers AI binding |
| Speech-to-text | `@cf/openai/whisper-large-v3-turbo` |
| Memory extraction | `@cf/meta/llama-3.1-8b-instruct-fp8-fast` |

---

## How recognition works

1. **Detect.** FaceLandmarker runs in `VIDEO` mode and returns 478 landmarks per face.
2. **Align.** Eye centres, nose, and mouth corners are used for a 5-point similarity transform onto
   the 112 × 112 SFace template.
3. **Embed.** The aligned crop is converted to RGB 0–255 NCHW and run through the int8 SFace model,
   producing a 128-d L2-normalised embedding. The 0–255 scale matches OpenCV's SFace preprocessing;
   using 0–1 compresses the embedding space and makes different faces look far too similar. Each
   sample records its embedding version; if preprocessing changes, stored samples are rebuilt from
   their aligned thumbnails when the camera next starts, so stale vectors cannot cause false matches.
4. **Match.** Cosine similarity is compared with every enrolled sample. A match must clear both the
   configurable threshold (default `0.50`) and a margin over the runner-up, so two similar faces are
   never confidently swapped.
5. **Track.** Each face is followed across frames. Recognition is throttled per track, and an
   unknown face must be visible for a moment before the app offers to remember it.

The ONNX WASM runtime is served from `public/wasm/` so the face model works without cross-origin
isolation (no COOP/COEP headers required). The SFace model and the MediaPipe face model live in
`public/models/`, and MediaPipe's own WASM runtime is vendored from `@mediapipe/tasks-vision`
0.10.35 into `public/mediapipe-wasm/`. Face tracking therefore has no third-party runtime
dependency. No face image or embedding ever leaves the device.

---

## Run locally

```bash
npm install
npm run dev
```

Open the printed URL. The camera requires `localhost` or HTTPS.

The Vite dev server does not run Cloudflare Pages Functions. In this mode the app falls back to the
local summary helper and typed notes. To exercise transcription and AI extraction locally, build and
serve through Wrangler:

```bash
npm run build
npx wrangler pages dev dist
```

`wrangler.jsonc` declares the Workers AI binding, so no API token is needed. If you want the REST
fallback instead, copy `.dev.vars.example` to `.dev.vars` and fill in an account ID and API token.

Set a non-default AI model with the `STT_MODEL` or `LLM_MODEL` environment variable in
`wrangler.jsonc` / the Pages dashboard.

---

## Deploy to Cloudflare Pages

The app is deployed at <https://memorymirror-app.pages.dev> as the `memorymirror-app` Pages
project. To ship a new build:

```bash
npx wrangler login
npm run deploy
```

Or with the Cloudflare dashboard:

- Build command: `npm run build`
- Build output: `dist`
- Bind a Workers AI instance to the variable name `AI` (Settings → Functions → AI bindings).

The `/api/stt`, `/api/llm`, and `/api/health` routes are Cloudflare Pages Functions. Workers AI
includes a free daily allowance; check current pricing in the Cloudflare dashboard. A Workers AI
binding works on Pages without registering a `workers.dev` subdomain.

### Data model

| Store | Holds |
| --- | --- |
| `people` | Name, relationship, notes, conversation starters, consent note, avatar, last seen, encounter count |
| `faces` | One row per enrolled view: 128-d embedding + 112 px thumbnail |
| `memories` | Conversation, note, or observation, with `personIds`, transcript, highlights, follow-ups, tags |
| `settings` | Onboarding, recognition threshold, timestamps |

`personIds` lists everyone who was part of a moment; `personId` remains as the primary person for
older records and single-person views. Backups are a single JSON file containing all four stores.
Importing normalises older backups and replaces the local library in one transaction; a failed
restore leaves the current library untouched.

---

## Tests

The Playwright scripts drive a mobile viewport and a fake camera or microphone. Start the dev
server first for the local suites.

```bash
npm run test:visual   # screenshots and layout checks
npm run test:ui       # consent gate, multi-person moments, people, notes, search, backup, erase
npm run test:face     # fake-camera enrolment and recognition across reload
npm run test:faces    # virtual camera, six real portraits, false-match and multi-face checks
npm run test:record   # recording, discard/reopen isolation, transcript save
npm run test:pwa      # manifest, icons, service worker, offline boot
npm run test:live     # Whisper + Llama against the deployed app
```

Both face suites need no camera and no video file: they replace `getUserMedia` with a canvas.
`test:face` enrols one identity with explicit consent, checks it is recognised again after a
reload, then removes consent while keeping the face sample and checks recognition stops. `test:faces`
enrols two identities, checks that four other faces are not mistaken for them, verifies two faces
are recognised at once, checks the result survives a reload, and confirms a sample from the old
preprocessing build is rebuilt in place. Its six portraits are synthetic, generated images of
people who do not exist, from the CC-BY-4.0 Synthetic Identity Faces dataset; they are not
photographs of real people. Sources and licence details are in `scripts/fixtures/faces/README.md`.
Set `CALIBRATE=1` with `test:faces` to print the similarity scores for the same person and for
impostors; this is how the recognition threshold is tuned.

`test:live` uses the bundled `scripts/fixtures/speech.wav`, a synthetic text-to-speech clip with no
human voice; set `FAKE_AUDIO` to another WAV file and
`BASE_URL` to another deployment. `test:pwa` expects a production preview on
`http://127.0.0.1:4173`; run `npm run build && npx vite preview --port 4173` first, or set
`BASE_URL`.

---

## Project layout

```
functions/
  _shared.ts            Same-origin guard, rate limit, JSON/env helpers
  api/health.ts         Reports whether the AI binding is available
  api/stt.ts            multipart audio -> Whisper transcript
  api/llm.ts            messages -> Llama JSON
public/
  _headers              CSP and security headers for Pages
  models/               Local SFace + FaceLandmarker models
  wasm/                 ORT single-threaded WASM binaries
  mediapipe-wasm/       MediaPipe FaceLandmarker WASM runtime
src/
  components/           Sheets, cards, pickers, overlays, navigation
  hooks/                Camera, face engine, install prompt
  lib/
    face/               Alignment, detection, recognition, tracking
    ai/                 STT + extraction clients, private fallback
    db.ts               IndexedDB schema
    backup.ts           Export/import
    demo.ts             Optional demo library
  pages/                Welcome, Mirror, Timeline, People, Person, Settings
  App.tsx               App shell and data refresh
```

---

## Configuration

- **Recognition threshold** — Settings → Recognition. `0.35` is more willing, `0.70` is more
  cautious. Default `0.50`.
- **Enrollment duration** — `FACE_MODELS.ENROLL_STABLE_MS` (1.8 s) in `src/lib/constants.ts`.
- **Detection rate / max faces** — `FACE_MODELS.DETECT_FPS`, `FACE_MODELS.MAX_FACES`.
- **Recording length** — `STT.MAX_DURATION_MS` (five minutes).
- **Models** — `wrangler.jsonc` vars or the Pages dashboard.

---

## Known constraints

- Face recognition needs a reasonably lit, front-facing view. Very small faces are ignored until
  they are close enough to enrol.
- iOS Safari can pause the camera when audio recording starts; if that happens, the recording still
  continues and the camera resumes when you return to the mirror.
- A PWA cannot capture camera or microphone continuously in the background. This build is the
  foreground phone companion; an always-available glasses product needs a native runtime.
- AI summaries can be incomplete or wrong. They are editable and should never be treated as a
  clinical record.
- Workers AI free allowances and model availability vary by region and account.

---

## Credits

Built with [MediaPipe Tasks Vision](https://developers.google.com/mediapipe),
[OpenCV SFace](https://github.com/opencv/opencv_zoo/tree/main/models/face_recognition_sface),
[ONNX Runtime Web](https://onnxruntime.ai/docs/tutorials/web/), and
[Cloudflare Workers AI](https://developers.cloudflare.com/workers-ai/).

The original MemoryMirror concept was an AR memory prosthetic: recognise people, record
conversations, and keep the details that matter. This rebuild keeps that heart and puts privacy,
clarity, and a calmer interface first.
