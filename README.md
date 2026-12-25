# AI Job Hunter — Smart Career Assistant

**AI Job Hunter** is a personal career assistant web application that treats your **Master Profile** as a single source of truth and uses **Google Gemini (`google-genai`)** to analyze job descriptions, compute an explainable compatibility score, and generate strictly grounded, ATS-friendly tailored CVs and cover letters.

---

## Core Features (Phase 1 MVP)

- **CV Upload & Grounded Profile Extraction:** Upload an original PDF or DOCX CV (`PyMuPDF` / `python-docx`), preserve the original file untouched, extract structured data via Gemini Structured Outputs, review/edit, and save to MongoDB.
- **Master Profile Management:** Central, structured store for personal details, links, skills, work & cooperative training experiences, projects, education, certifications, and languages—each assigned a stable UUID.
- **Job Description Analysis:** Extracts mandatory skills, preferred skills, ATS keywords, responsibilities, and years of experience from any job posting.
- **Explainable Match Score (60 / 20 / 20):** Deterministic compatibility breakdown with matched skills, missing required skills, strengths, and gaps.
- **Zero-Hallucination CV Tailoring & Live ATS Preview:** Reorders and tailors bullet points using only verified Master Profile IDs, with real-time single-column ATS preview and manual editing.
- **ATS-Friendly PDF Export:** Generates selectable-text, clickable-link A4 PDFs for both the tailored CV (with controlled 1-page auto-fit and readable 2-page fallback) and the tailored Cover Letter.
- **Dashboard & History:** Real-time stats from MongoDB, recent analyzed jobs, and full application tracking (`draft` / `finalized` / `applied`).

---

## System Architecture

```mermaid
flowchart LR
    subgraph Frontend ["Frontend (React + Vite + TypeScript + Tailwind)"]
        Dash["Dashboard"]
        Prof["Master Profile & CV Upload"]
        Tailor["AI CV Tailor & Live ATS Preview"]
        Hist["History"]
    end

    subgraph Backend ["Backend (Python + FastAPI)"]
        Routers["API Routers (/api/v1)"]
        Services["Services (Profile, CV Parser, Gemini, Scoring, Tailor, PDF)"]
        Guard["ID Grounding & DB Hydration"]
    end

    DB[("MongoDB")]
    Gemini["Gemini API (google-genai)"]
    PW["Jinja2 + Playwright (Chromium)"]

    Frontend -->|REST JSON / Blob| Routers
    Routers --> Services
    Services --> Guard
    Guard --> DB
    Services --> Gemini
    Services --> PW
```

---

## Match Scoring Formula (60 / 20 / 20)

Rather than letting an LLM guess an arbitrary score, `scoring_service.py` computes the overall compatibility score deterministically:

$$\text{Overall Score} = (0.60 \times S_{\text{required}}) + (0.20 \times S_{\text{preferred}}) + (0.20 \times S_{\text{experience}})$$

- **Required Skills (`60%`):** Percentage of mandatory job requirements present in your Master Profile.
- **Preferred Skills (`20%`):** Percentage of nice-to-have skills you possess.
- **Experience & Projects Relevance (`20%`):** Relevance of your real work/cooperative training experiences and projects.

> **Disclaimer:** The Match Score is an estimate of compatibility with the written job requirements, not a probability of getting hired.

---

## Anti-Hallucination Guardrails (ID Grounding + DB Hydration)

1. **ID-Constrained Gemini Output:** Gemini is strictly instructed to return only `selected_skill_ids`, `experiences[].source_id`, `projects[].source_id`, tailored bullet points, summary, and cover letter—never company names, job titles, dates, or degrees.
2. **Programmatic Validation:** `tailor_service.py` checks every returned ID against your saved Master Profile in MongoDB. Any unknown or hallucinated ID is **rejected** and logged in `validation_warnings`.
3. **DB Hydration:** Fixed facts (company names, job titles, employment dates, project names/tech stacks/URLs, education, certifications, and languages) are retrieved directly from MongoDB.
4. **Skill Preservation:** All genuine skills and tools from your Master Profile are preserved in the tailored CV, with job-matched skills prioritized first.
5. **Transient Retry Mechanism:** `gemini_service.py` retries transient errors (`503`, `429`, timeouts) up to 3 times with exponential backoff before any database write occurs, while failing fast on permanent errors (such as invalid API keys).

---

## PDF Generation (Jinja2 + Playwright)

- **Templates:** `backend/app/templates/cv_ats.html` and `cover_letter.html` render a clean, single-column ATS layout with centered header, auto-categorized technical skills, clickable `https://` and `mailto:` links, and `dir="auto"` support for English and Arabic text.
- **Controlled Auto-Fit:** `pdf_service.py` renders the CV at standard readable proportions (`9.8pt`, `11mm/14mm` margins) and checks the page count with `PyMuPDF`. If it overflows 1 page, it steps through compact readable presets (`9.2pt` → `8.7pt`) and gracefully allows a 2nd page if content still exceeds 1 page—never shrinking below readable limits.

---

## Project Structure

```text
ai-job-hunter/
├── backend/
│   ├── app/
│   │   ├── core/          # Settings (.env) & MongoDB async lifecycle
│   │   ├── routers/       # health, dashboard, profile, cv, jobs, tailor
│   │   ├── schemas/       # Pydantic models & Gemini response schemas
│   │   ├── services/      # profile, cv_parser, gemini, scoring, tailor, pdf
│   │   ├── templates/     # cv_ats.html, cover_letter.html
│   │   └── main.py
│   ├── tests/             # pytest unit & integration tests
│   ├── requirements.txt
│   └── .env.example
└── frontend/
    ├── src/
    │   ├── api/           # Typed REST & PDF download client
    │   ├── components/    # SidebarLayout, CVUploadSection, MatchAnalysisCard, CvPreview
    │   ├── pages/         # DashboardPage, ProfilePage, TailorPage, HistoryPage
    │   └── types/         # TypeScript interfaces
    └── package.json
```

---

## Setup & Running Locally

### Prerequisites
- Python 3.12+
- Node.js 20+
- A MongoDB instance (local or MongoDB Atlas)
- A Google Gemini API key

### 1. Backend Setup

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\playwright.exe install chromium
```

Copy `backend/.env.example` to `backend/.env` and configure your credentials:

```env
MONGO_URI=mongodb+srv://<username>:<password>@<cluster>.mongodb.net/?retryWrites=true&w=majority
MONGO_DB_NAME=ai_job_hunter
GEMINI_API_KEY=your_gemini_api_key_here
CORS_ORIGINS=http://localhost:5173
```

Start the FastAPI server:

```powershell
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload
```

### 2. Frontend Setup

```powershell
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173` in your browser.

### 3. Running Tests

```powershell
cd backend
.\.venv\Scripts\python.exe -m pytest -v
```

---

## Running with Docker

The repository includes production-ready Dockerfiles for both services and a `docker-compose.yml` that connects to **MongoDB Atlas** via `backend/.env` (without copying `.env` into any image).

1. Ensure `backend/.env` exists with your `MONGO_URI` and `GEMINI_API_KEY`.
2. Build and start both containers:

```powershell
docker compose up --build -d
```

3. Access the app:
   - **Frontend (Nginx):** `http://localhost:5173` (proxies `/api/` to the backend)
   - **Backend API & Docs:** `http://localhost:8000/docs`
   - **Health Check:** `http://localhost:8000/api/v1/health`

4. Uploaded original CVs are persisted in the `cv_uploads` Docker volume (`/app/uploads`).
5. Stop the containers when finished:

```powershell
docker compose down
```
