# MemoryMirror

A calm, privacy-first memory companion for the people you love.

**Live:** [memorymirror-app.pages.dev](https://memorymirror-app.pages.dev) · **Source:**
[github.com/wert-coder/memorymirror](https://github.com/wert-coder/memorymirror)

| Mirror | Moments | People |
| --- | --- | --- |
| <img src="docs/screenshots/mirror.png" width="240" alt="Mirror waiting for the camera"> | <img src="docs/screenshots/timeline.png" width="240" alt="Timeline of memories"> | <img src="docs/screenshots/people.png" width="240" alt="The people in your circle"> |
| **A person** | **Settings** | |
| <img src="docs/screenshots/person.png" width="240" alt="A person's profile"> | <img src="docs/screenshots/settings.png" width="240" alt="Privacy and AI settings"> | |

MemoryMirror is a mobile-first PWA that helps you recognise familiar faces, keep the important
parts of conversations, and hold on to the small details that make someone who they are. It was
rebuilt from the ground up in 2026 from the original MemoryMirror idea.

Face data never leaves the browser. Audio only leaves the device when you record a conversation
and ask for a transcript.

---

## What it does

### The mirror

- Live face detection with MediaPipe FaceLandmarker (GPU, with CPU fallback).
- On-device face recognition with OpenCV SFace (int8) through ONNX Runtime Web.
- Multiple faces tracked at once, with 5-point alignment and a confidence + margin check to avoid
  confusing two similar people.
- A gentle presence card shows a person's name, relationship, and match confidence.
- A new face can be enrolled in a single tap; extra views can be added to an existing person.
- Nothing is recorded from the camera. The stream stays in the page and stops when you leave.

### Keeping memories

- Record up to five minutes of audio, with an optional live caption preview via the Web Speech API.
- Cloudflare Whisper transcribes the recording; Llama 3.1 extracts a title, summary, memorable
  details, follow-ups, and tags.
- If the AI helper is unavailable, a private on-device extractor keeps a simple summary and lets
  you edit the transcript before saving.
- Write notes by hand, attach them to a person, and keep a timeline of everything.

### People and timeline

- A searchable circle of people with relationships, notes, remembered faces, and moments together.
- Person profiles with stats, face views, and all memories in one place.
- A searchable, filterable timeline grouped by day.
- Follow-ups surface as small "remember next time" prompts.

### Private by default

- People, face embeddings, face thumbnails, memories, and settings live in IndexedDB.
- JSON export/import for backups, with validation on restore.
- Demo library to explore the app without entering anything personal.
- One-tap erase for everything on the device.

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
3. **Embed.** The aligned crop is converted to RGB `[0, 1]` NCHW and run through the int8 SFace
   model, producing a 128-d L2-normalised embedding.
4. **Match.** Cosine similarity is compared with every enrolled sample. A match must clear both the
   configurable threshold (default `0.50`) and a margin over the runner-up, so two similar faces are
   never confidently swapped.
5. **Track.** Each face is followed across frames. Recognition is throttled per track, and an
   unknown face must be visible for a moment before the app offers to remember it.

The ONNX WASM runtime is served from `public/wasm/` so the face model works without cross-origin
isolation (no COOP/COEP headers required). The SFace model and the MediaPipe face model live in
`public/models/`; MediaPipe's own WASM runtime is fetched from jsDelivr on first use and then cached
by the service worker. No face image or embedding ever leaves the device.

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
| `people` | Name, relationship, notes, avatar, last seen, encounter count |
| `faces` | One row per enrolled view: 128-d embedding + 112 px thumbnail |
| `memories` | Conversation, note, or observation, with transcript, highlights, follow-ups, tags |
| `settings` | Onboarding, recognition threshold, language, timestamps |

Backups are a single JSON file containing all four stores. Importing validates the shape and
replaces the local library.

---

## Tests

The Playwright scripts drive a mobile viewport and a fake camera or microphone. Start the dev
server first for the local suites.

```bash
npm run test:visual   # screenshots and layout checks
npm run test:ui       # people, notes, search, backup, demo, erase
npm run test:face     # fake-camera enrolment and recognition across reload
npm run test:pwa      # manifest, icons, service worker, offline boot
npm run test:live     # Whisper + Llama against the deployed app
```

`test:face` needs a synthetic face video; set `FACE_VIDEO` to its path. `test:live` uses the bundled
`scripts/fixtures/speech.wav`; set `FAKE_AUDIO` to another WAV file and `BASE_URL` to another
deployment. `test:pwa` expects a production preview on `http://127.0.0.1:4173`; run
`npm run build && npx vite preview --port 4173` first, or set `BASE_URL`.

---

## Project layout

```
functions/
  _shared.ts            Shared CORS/JSON/env helpers
  api/health.ts         Reports whether the AI binding is available
  api/stt.ts            multipart audio -> Whisper transcript
  api/llm.ts            messages -> Llama JSON
public/
  models/               Local SFace + FaceLandmarker models
  wasm/                 ORT single-threaded WASM binaries
src/
  components/           Sheets, cards, overlays, navigation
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
- Web Speech live captions are browser-dependent and are only a preview; the saved transcript comes
  from Whisper (or your typed edits).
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
