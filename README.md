# FORGE · Visual Task Factory (PlanSight — Track 2)

**PlanSight** is the **Visual Task Factory** built for **Track 2** of the Innodata AI Hackathon. Given any integer seed, PlanSight procedurally generates a residential floor plan as a structured scene graph, renders a clean vector SVG/PNG image, and computes **100% deterministic, zero-LLM ground-truth answers** (via BFS route traversal, doorway adjacency graphs, and exact fixture counts) to expose spatial reasoning failures in Vision-Language Models (VLMs).

---

## Architecture Overview

[![FORGE Visual Task Factory Architecture](docs/FORGE-Visual-Architecture.png)](docs/FORGE-Visual-Architecture.svg)

<sub>**FORGE Visual Task Factory Pipeline** ([SVG](docs/FORGE-Visual-Architecture.svg) · [PNG](docs/FORGE-Visual-Architecture.png)) — Seeded scene graphs fork into a procedural vector renderer and a deterministic BFS/graph solver whose gold key is strictly isolated from the VLM payload.</sub>

---

## PlanSight Visual Studio UI

![FORGE Visual Task Factory — PlanSight Visual Studio](docs/FORGE-Visual-Studio.jpg)

### Key Capabilities

- **Zero-LLM Ground Truth (`src/generator.js`):** Every layout, doorway connection, fixture count, and shortest-path route is computed mathematically from the seeded scene graph (`Mulberry32`) — never generated or judged by an LLM.
- **Anti-Leakage Isolation (`src/evaluator.js`):** The gold answer key is strictly excluded from model prompts and payloads; only the rasterized floor plan image and question are sent to the VLM.
- **Dual-Provider VLM Evaluation (`server.py`):**
  - **Local Ollama** (`127.0.0.1:11434`): `qwen3-vl:8b`, `qwen3-vl:4b`, `llama3.2-vision:11b`, `llava:7b`
  - **Remote Gemini Vision** (`/api/gemini`): `gemini-4-neon`, `gemini-3.5-flash-lite`, `gemini-3.5-flash`, `gemini-3-flash-preview`
- **Two Evaluation Modes:**
  - **Auto-Graded Benchmark:** Strict deterministic verification (`PASS` / `FAIL`) for room counts, fixture counts, doorway adjacency, and BFS route existence.
  - **Free-Form Probe:** Unscored custom visual reasoning prompts (e.g., *"Take me from BATHROOM TO LIVING ROOM"*) to inspect chain-of-thought spatial errors.
- **1-Click Evidence Export:** Export machine-readable benchmark JSON (`Export JSON`) or a self-contained printable HTML/PDF audit report (`Export report`) embedding the floor plan, locked ground truth, and VLM responses.

---

## Empirical Findings (6-Probe `qwen3-vl:8b` Audit on Seed `2026`)

Evaluating `qwen3-vl:8b` locally against Seed `2026` (`Courtyard compact`, 6 rooms) revealed a sharp **perception vs. spatial-topology gap**:

| Metric | Observed Result | Key Insight |
| :--- | :---: | :--- |
| **OCR & Furniture Inventory** | **100%** (20/20 labels) | Model accurately reads every room label and fixture icon |
| **Surface Answer Accuracy** | **50.0%** (3/6 probes) | Fails on direct doorway adjacency and route planning |
| **Faithful Spatial Reasoning** | **33.3%** (2/6 probes) | Even one `"No"` answer relied on a hallucinated room adjacency |
| **Dominant Failure Mode** | *Adjacency ≠ Connectivity* | Confuses solid walls with doorways ("wall-walking") and hallucinates diagonal portals (`Hallway → Living Room`) |

Full probe-by-probe transcripts and BFS proofs are documented in [docs/TRACK2_MODEL_EVALUATION_REPORT.md](docs/TRACK2_MODEL_EVALUATION_REPORT.md).

---

## Quick Start & Local Setup

No external `npm` packages are required — PlanSight runs on Node.js (`>= 20`) + Python 3 (`>= 3.10`) standard libraries.

```bash
# 1. Clone the repository
git clone https://github.com/balramcomplex-dotcom/Visual-Task-Factory.git
cd Visual-Task-Factory

# 2. (Optional) Configure Gemini API key in .env for Remote Gemini Vision
# GEMINI_LLM_KEY=<your_key>

# 3. Start the PlanSight studio server
npm start
```

Open **[http://127.0.0.1:4174](http://127.0.0.1:4174)** in your browser.

### Enabling Local Ollama Vision Models

```bash
ollama pull qwen3-vl:8b
# Start Ollama desktop app or run:
ollama serve
```

Refresh PlanSight — the top-right status badge will show **Local Ollama** connected and automatically list your installed vision models.

---

## Verification & Deterministic Gates

Run the automated test suite and syntax checks:

```bash
npm test
node --check src/main.js
node --check src/renderer.js
python3 -m py_compile server.py
```

| Gate | Deliverable | Pass Condition | Status |
| :--- | :--- | :--- | :---: |
| **0 · Scope** | First image family, question types, zero-LLM answer rule | Floor plans selected; gold keys derived purely from structured graph | **PASS** |
| **1 · Contracts** | Layout & task schema validation (`src/contracts.js`) | Valid structures pass; malformed geometry, duplicate IDs, and diagonal/invalid doors fail | **PASS** |
| **2 · Generator** | Seeded plan & question synthesis (`src/generator.js`) | Repeated seeds reproduce identical output; 250 seeds validate cleanly | **PASS** |
| **3 · Evaluator** | Strict answer normalization & anti-leakage (`src/evaluator.js`) | Correct/incorrect answers score accurately; gold keys excluded from VLM payload | **PASS** |
| **4 · Studio UI** | SVG renderer & FORGE Visual Studio (`index.html`, `src/`) | 14/14 automated tests pass; all controls, tabs, and report export verified | **PASS** |
| **5 · Runtime Smoke** | Live local server & browser verification (`server.py`) | Server responds on `:4174`, SVG renders, dual-provider proxy & PDF/JSON export work | **PASS** |
| **6 · Live VLM Audit** | Empirical evaluation via local Ollama (`qwen3-vl:8b`) | 6 controlled probes executed on Seed `2026` exposing spatial-topology hallucinations | **PASS** |

---

## Deliverables Index

| Deliverable | Location |
| :--- | :--- |
| **1. Runnable Source Code** | `index.html`, `server.py`, `src/` (`contracts.js`, `generator.js`, `renderer.js`, `evaluator.js`, `main.js`, `styles.css`) |
| **2. Automated Unit Test Suite (14/14 PASS)** | `tests/` (`npm test`) |
| **3. 6-Probe Empirical Evaluation Report** | [docs/TRACK2_MODEL_EVALUATION_REPORT.md](docs/TRACK2_MODEL_EVALUATION_REPORT.md) |
| **4. Track 2 Presentation Deck** | [docs/FORGE-Track2-Visual-Presentation.pptx](docs/FORGE-Track2-Visual-Presentation.pptx) · [PDF](docs/FORGE-Track2-Visual-Presentation.pdf) |
| **5. Architecture & Studio Visuals** | [docs/FORGE-Visual-Architecture.png](docs/FORGE-Visual-Architecture.png) · [docs/FORGE-Visual-Studio.jpg](docs/FORGE-Visual-Studio.jpg) |
