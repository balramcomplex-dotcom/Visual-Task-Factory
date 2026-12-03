# Visual Task Factory · PlanSight

PlanSight is the first image family for Challenge 02: deterministic residential floor-plan tasks with answer keys calculated independently from the layout data.

## Deterministic development gates

Work advances only when the prior gate passes. A failed gate blocks all dependent work until it is fixed and rerun.

| Gate | Deliverable | Pass condition | Status |
|---|---|---|---|
| 0 · Scope | Fixed first image family, question types, and answer-source rule | Floor plans selected; gold answers are derived from structured data | PASS |
| 1 · Contracts | Layout and task contracts | Valid structures pass; malformed geometry, duplicate IDs, and invalid doors fail | PASS |
| 2 · Generator | Seeded plan and question generation | Repeated seeds reproduce output; 250 seeds generate valid plans; all question types have verifiable answers | PASS |
| 3 · Evaluator | Answer normalization and local model request | Correct and incorrect samples score as expected; gold answers are absent from the model payload | PASS |
| 4 · Renderer and app | SVG plan renderer and interactive studio | All 14 automated checks pass; entry files and required controls are present | PASS |
| 5 · Runtime smoke | Start local server and inspect the app in a browser | Server responds, UI renders, task controls work, local-model status is shown | BLOCKED: this execution sandbox denies local socket binding |
| 6 · Local inference | Evaluate through installed Ollama vision model | Run one task against Qwen3-VL and confirm score plus local-only request path | PENDING Ollama service/model |

The automated suite is the gate for code changes. Gates 5 and 6 require running the app and local model in the user's normal desktop session.

## Start locally

No npm packages are required. In Terminal:

```bash
cd /Users/aaravaadi/Downloads/Innodata/visual-Task-Factory
npm start
```

Open <http://127.0.0.1:4174>.

To enable local evaluation:

```bash
ollama pull qwen3-vl:8b
```

Start the Ollama desktop app (or `ollama serve` in Terminal), then refresh PlanSight. The model may be changed to the smaller `qwen3-vl:4b` in the UI. The Python app server proxies only to the local Ollama endpoint at `127.0.0.1:11434`; it does not call a hosted model service.

## Run the gates

```bash
npm test
node --check src/main.js
node --check src/renderer.js
python3 -m py_compile server.py
```

## What the MVP includes

- Three deterministic apartment layouts selected from the recorded integer seed.
- Room counting, direct doorway adjacency, fixture counting, and route-existence questions.
- SVG rendering from the same structured layout that supplies the verified answer.
- Side-adjacent doorway validation; diagonal or invalid room links are rejected.
- A browser UI for generating, changing seeds, revealing the gold answer, and exporting the task with its answer key.
- Optional local Qwen3-VL evaluation through Ollama, with strict numeric or yes/no scoring.

## Deliberate first-release boundaries

- Plan images are clean synthetic architectural diagrams, not photorealistic photos.
- The first evaluator handles numeric and yes/no responses. It does not use another model to judge correctness.
- Model comparison history, user accounts, server deployment, and natural-scene image families are later gates.
