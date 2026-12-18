# Medimate Unified Backend (`medimate-api`)

A single, modern **Express + TypeScript** backend unifying Medimate's authentication, patient medical history, clinical AI chatbot, multimodal prescription/lab OCR, drug interaction checking, and medicine catalog — designed to run **100% on free tiers** and deploy zero-config on **Vercel Functions (Fluid Compute)**.

## Stack & Free Services (\$0/month)
- **Runtime:** Node.js 22+ / Express + TypeScript on **Vercel Functions (Fluid Compute)**
- **Database:** **MongoDB Atlas M0** (512 MB permanent free tier)
- **Avatar Storage:** **Vercel Blob** (Free Hobby store) + static defaults in `public/uploads/`
- **Primary AI & Vision OCR:** **Groq Free Tier** (`llama-3.3-70b-versatile`, `llama-3.1-8b-instant`, `qwen/qwen3.8-27b`) via `groq-sdk`
- **Automatic AI & Vision Fallback:** **OpenRouter Free Tier** (`openrouter/free` auto-router) — plus optional **Google Gemini** (`@google/genai`)
- **Authoritative Free Clinical APIs:**
  - **NIH RxNav / RxNorm API** — brand-to-generic active ingredient normalization
  - **OpenFDA Drug Labeling API** — official FDA bi-directional drug interaction lookup
  - **NIH NLM Clinical Tables API** — clinical drug autocomplete & live fallback
- **MongoDB Keep-Alive:** Daily Vercel Schedule (`GET /api/keepalive` at `0 8 * * *` UTC) prevents MongoDB Atlas M0 free tier from auto-pausing.

## Quick Start (Local Development)

```bash
cd backend
npm install
cp .env.example .env
# Fill in MONGO_URL, JWT_SECRET, GEMINI_API_KEY (and optional GROQ_API_KEY)
npm run seed:medicines
npm run dev
```

The API will run at `http://localhost:5001`.

## Deploying to Vercel (Free Hobby Plan)

1. Import this repository in Vercel and set **Root Directory** to `backend`.
2. Add Environment Variables in Vercel Project Settings:
   - `MONGO_URL` — MongoDB Atlas connection string
   - `JWT_SECRET` — Strong random string (32+ chars)
   - `GEMINI_API_KEY` — Free key from [Google AI Studio](https://aistudio.google.com/apikey)
   - `GEMINI_MODEL` — Active free flash model (e.g., `gemini-2.5-flash`)
   - `GROQ_API_KEY` — Free key from [Groq Console](https://console.groq.com/keys) *(automatic fallback)*
   - `OPENFDA_API_KEY` — Optional free key from [OpenFDA](https://open.fda.gov/apis/authentication/) *(120k req/day)*
   - `CORS_ORIGINS` — `https://medimate-v2.vercel.app,http://localhost:3000`
3. Enable **Vercel Blob** in the Vercel Dashboard → **Storage** tab (auto-injects `BLOB_READ_WRITE_TOKEN`).
4. Deploy, then update your frontend (`medimate-v2.vercel.app`) env vars:

```env
NEXT_PUBLIC_API_MODE=live
NEXT_PUBLIC_API_URL=https://<your-backend>.vercel.app
NEXT_PUBLIC_AUTH_API_URL=https://<your-backend>.vercel.app/api
NEXT_PUBLIC_MEDICINE_API_URL=https://<your-backend>.vercel.app
```

## API Endpoints

### Health & Keep-Alive
- `GET /`, `GET /health`, `GET /api/test`
- `GET /api/keepalive` — Daily Vercel Schedule ping to keep MongoDB Atlas M0 active (optionally protected by `CRON_SECRET`)

### Auth & Users (`/api`)
- `POST /api/register`
- `POST /api/login`
- `GET /api/users` *(Admin only)*
- `GET /api/users/:id` *(Owner or Admin)*
- `PATCH /api/users/:id` *(Owner — username, email, bio)*
- `PUT /api/users/:id` *(Owner — multipart `profileImage` upload to Vercel Blob)*
- `PUT /api/users/changepassword/:id` *(Owner)*
- `DELETE /api/users/:id` *(Admin — cascades history & blob cleanup)*

### Medical History (`/api/history`, JWT required)
- `POST /api/history/prescription`
- `POST /api/history/medical-test`
- `GET /api/history?type=prescription|medical-test&limit=50&offset=0`
- `GET /api/history/prescription`
- `GET /api/history/medical-test`
- `DELETE /api/history/:id`

### Clinical AI & Medicines
- `POST /chat` — Single-call dialect-aware medical chatbot with safety triage
- `POST /extract-prescriptions` — Multimodal image/PDF prescription extractor (`file` <= 4 MB)
- `POST /extract-medical-tests` — Single-call lab test extractor + real historical trend detection (`file` <= 4 MB)
- `POST /drug-interactions` — RxNorm normalization + bi-directional OpenFDA + severity classification
- `GET /medicines` (alias `GET /api/medicines`) — Indexed MongoDB catalog + NIH fallback
- `GET /medicines/autocomplete?q=asp` (alias `/api/medicines/autocomplete`) — NIH NLM Clinical Tables autocomplete
- `POST /recommendations` *(JWT required)* — Personalized preventive health recommendations

## Scripts
- `npm run dev` — Local development server with hot reload
- `npm run typecheck` — TypeScript strict type check
- `npm run build` — Compile to `dist/`
- `npm test` — Run Vitest + Supertest suite
- `npm run seed:medicines` — Seed MongoDB medicines catalog (also accepts an optional JSON file path)
