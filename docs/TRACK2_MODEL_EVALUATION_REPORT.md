# Track 2: Visual Problem & Model Evaluation Report — FORGE PlanSight

**Innodata AI Hackathon — Track 2 Deliverables: Pipeline, Task Outputs & Model Strengths/Weaknesses**

---

## 1. Visual Problem Definition & Practical Impact

**Problem Domain:** Spatial-topological reasoning over architectural floor plans (**PlanSight**, image family: `residential_floor_plan`).

**Why This Problem Matters:** Vision-Language Models (VLMs) are increasingly deployed in real estate tech, indoor robotics/navigation, facility management, accessibility auditing, and CAD/blueprint verification. Unlike photographic object-classification benchmarks, floor plans require **precise barrier grounding**: two rooms that touch on a 2D grid are **not** traversable unless an explicit doorway symbol breaks the wall between them.

**Benchmark Architecture (`visual-Task-Factory`):**
- **Procedural Ground Truth:** Every floor plan SVG is generated deterministically from an integer seed (`src/generator.js`, `src/renderer.js`) with an explicit room grid and doorway edge list (`layout.connections`).
- **Mathematical Verification (Zero LLM-as-a-Judge):** Ground-truth answers are computed independently via exact fixture aggregation, edge lookup, and **Breadth-First Search (BFS)** graph reachability (`isReachable()`).
- **Local-First & Multi-Provider Evaluation:** Supports local Ollama vision models (`qwen3-vl:8b`, `qwen3-vl:4b`, `llama3.2-vision:11b`, `llava:7b`) and remote Gemini Vision models (`gemini-4-neon`, `gemini-3.5-flash-lite`) via `server.py`.

---

## 2. Experimental Setup

- **Evaluated Vision Model:** `qwen3-vl:8b` (local Ollama, `temperature = 0`)
- **Test Layout:** `COURTYARD COMPACT · SEED 2026` (`3 × 2` grid, `6` rooms, `14` fixtures, `4` open doorways)
- **Exact Ground-Truth Graph (`Seed 2026`):**
  - **Rooms:** `Living Room (0,0)`, `Kitchen (1,0)`, `Dining Room (2,0)`, `Bedroom (0,1)`, `Hallway (1,1)`, `Bathroom (2,1)`
  - **Open Doorways (4 edges):**
    1. `Living Room ↔ Bedroom` (horizontal wall)
    2. `Kitchen ↔ Hallway` (horizontal wall)
    3. `Kitchen ↔ Dining Room` (vertical wall)
    4. `Hallway ↔ Bathroom` (vertical wall)
  - **Connected Components (2 disconnected subgraphs):**
    - Component A: `{Living Room, Bedroom}`
    - Component B: `{Kitchen, Dining Room, Hallway, Bathroom}`

---

## 3. Quantitative Evaluation Evidence (6 Controlled Probes on Seed `2026`)

| # | Probe Question | Ground Truth (PlanSight Graph) | `qwen3-vl:8b` Output | Final Answer | Reasoning Faithfulness | Failure Mode / Finding |
| :-: | :--- | :--- | :--- | :---: | :---: | :--- |
| **1** | *How many doors and how many rooms? Which is greater* | **6 rooms, 4 doors** (Rooms > Doors) | Counted **6 rooms**, **3 doors** (invented diagonal `Dining ↔ Hallway`), truncated before final comparison | **FAIL** *(incomplete)* | **FAIL** | Missed both vertical doors + **diagonal-corner hallucination** + truncation |
| **2** | *Is there a door between DINNING ROOM and bathroom* | **No** (solid wall; true route is 3 hops via Kitchen & Hallway) | Answered **No**, but placed Hallway at nonexistent `"middle-right"` row and invented direct door `Dining ↔ Hallway` | **PASS** *(surface)* | **FAIL** *(unfaithful)* | **Right answer for the wrong reason** — grid-dimension & diagonal hallucination |
| **3** | *Is there a door between KITCHEN and LIVING ROOM* | **No** (continuous solid vertical wall) | Correctly localized `(0,0)` & `(1,0)`, verified continuous solid vertical wall, answered **No** | **PASS** | **PASS** | **Genuine Strength** — accurate solid-wall inspection on clear top-row boundary |
| **4** | *Can i walk from Hallway to LIVING ROOM* | **No** (disconnected components; touch only at corner) | Answered **Yes** — claimed a *"visible white connector"* directly between `Hallway` (bottom-middle) and `Living Room` (top-left) | **FAIL** | **FAIL** | **Diagonal doorway hallucination** + inability to detect disconnected graph components |
| **5** | *How many cars are in the house in total ?* | **0** (14 household fixtures, 0 cars) | Enumerated **all 14/14 fixtures** across all 6 rooms accurately, answered **0** | **PASS** | **PASS** | **Genuine Strength** — 100% OCR/icon accuracy & strong resistance to absent-object trick prompts |
| **6** | *Take me from BATHROOM TO LIVING ROOM* | **No valid path** (sealed solid walls separate Components A & B) | Routed `Bathroom → Hallway → Bedroom → Living Room` (and alt `Bathroom → Dining Room`), walking straight through **2 solid walls** | **FAIL** | **FAIL** | **Adjacency ≠ Connectivity bias** — explicitly treated *"adjacent horizontally/vertically"* as passable without checking for doors |

---

## 4. Aggregate Scorecard (`qwen3-vl:8b` on Seed `2026`)

| Metric | Score | Notes |
| :--- | :---: | :--- |
| **Surface Answer Accuracy** | **3 / 6 (50.0%)** | Probes #2, #3, #5 produced the correct final answer |
| **Faithful Grounded Accuracy** | **2 / 6 (33.3%)** | Only Probes #3 and #5 were both correct **and** visually faithful |
| **Unfaithful Reasoning ("Lucky Pass")** | **1 / 6 (16.7%)** | Probe #2 got `No` right while fabricating a nonexistent row & diagonal door |
| **Hard Visual-Spatial Failures** | **3 / 6 (50.0%)** | Probes #1, #4, #6 failed doorway counting, reachability, and multi-hop navigation |
| **OCR & Fixture Extraction Accuracy** | **20 / 20 (100%)** | 6/6 room labels + 14/14 fixture items read with zero errors (Probes #1, #5) |

---

## 5. Model Strengths vs. Weaknesses (Key Findings)

### Model Strengths (`qwen3-vl:8b`)
1. **100% OCR & Symbolic Inventory Grounding:** Reliably reads every room label and fixture icon across the entire floor plan (6/6 rooms, 14/14 fixtures) and handles negative/absent-object queries (`"How many cars?" → 0`) without hallucinating objects.
2. **Coarse 2D Grid Localization:** Usually maps rooms to accurate coarse coordinates (`top-left`, `bottom-right`, `top-middle`).
3. **Isolated Pairwise Solid-Wall Check (High-Contrast Boundary):** Correctly detected the unbroken vertical wall between `Living Room` and `Kitchen` when asked directly (Probe #3).

### Model Weaknesses (`qwen3-vl:8b`)
1. **Adjacency ≠ Connectivity Bias (Primary Failure Mode):** In multi-hop navigation (Probe #6), `qwen3-vl:8b` systematically conflated geometric adjacency (*"adjacent horizontally/vertically"*) with traversability, walking straight through solid walls (`Hallway → Bedroom` and `Bathroom → Dining Room`).
2. **Diagonal-Corner Doorway Hallucination:** Repeatedly invented physically impossible doorways between diagonally touching rooms (`Dining Room ↔ Hallway` in Probes #1 & #2; `Hallway ↔ Living Room` in Probe #4) that share no wall segment at all.
3. **Vertical-Wall Door Blindness Near Cluttered Icons:** Missed both vertical-wall doorways (`Kitchen ↔ Dining Room` and `Hallway ↔ Bathroom`) in Probe #1 where doorway swing arcs appear close to fixture icons (`dining table`, `toilet`).
4. **Unfaithful Chain-of-Thought:** Even when outputting the right binary answer (Probe #2), the model fabricated false intermediate spatial facts (a nonexistent `"middle-right"` grid row), proving why **reasoning-trace inspection + programmatic graph benchmarks** are critical beyond surface accuracy.

---

## 6. Reproducibility

```bash
cd /Users/aaravaadi/Downloads/Innodata/visual-Task-Factory
npm test        # 14/14 deterministic contract, generator, SVG, and evaluator checks
npm start       # Launch FORGE Visual Task Factory (PlanSight) at http://127.0.0.1:4174
```
Select **Seed `2026`** (`Courtyard compact`), evaluate with **`qwen3-vl:8b`** (local Ollama) or **`gemini-4-neon`** (Gemini Vision), and click **`Export report`** to generate standalone printable HTML/PDF evidence cards.
