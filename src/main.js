import { TASK_LABELS } from "./contracts.js";
import { generateTask } from "./generator.js";
import { askLocalModel, evaluateResponse } from "./evaluator.js?v=2";
import { renderPlanSvg, svgToPngBase64 } from "./renderer.js";

const el = (id) => document.getElementById(id);
const state = { task: null, availableModels: [], geminiConfigured: false, checking: false, toastTimer: null, lastEval: null };
const PROVIDER_MODELS = {
  ollama: [
    ["qwen3-vl:8b", "Qwen3-VL · 8B"],
    ["qwen3-vl:4b", "Qwen3-VL · 4B"],
    ["llama3.2-vision:11b", "Llama 3.2 Vision · 11B"],
    ["llava:7b", "LLaVA · 7B"],
  ],
  gemini: [
    ["gemini-4-neon", "Gemini 4 Neon"],
    ["gemini-3.5-flash-lite", "Gemini 3.5 Flash Lite"],
    ["gemini-3.5-flash", "Gemini 3.5 Flash"],
    ["gemini-3-flash-preview", "Gemini 3 Flash Preview"],
  ],
};
const TYPE_BADGES = {
  room_count: "COUNTING",
  room_adjacency: "SPATIAL RELATION",
  fixture_count: "OBJECT COUNTING",
  route_exists: "ROUTE REASONING",
};

function currentSeed() {
  const seed = Number(el("seed-input").value);
  if (!Number.isSafeInteger(seed)) throw new Error("Enter a whole-number seed.");
  return seed;
}

function createTask() {
  const task = generateTask(currentSeed(), el("task-select").value);
  state.task = task;
  const svg = renderPlanSvg(task.layout);
  el("plan-image").src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  el("plan-caption").textContent = `Floor plan · Seed ${task.layout.seed} · ${task.layout.rooms.length} rooms · ${task.layout.title}`;
  el("question-text").textContent = task.question.text;
  el("question-type").textContent = TYPE_BADGES[task.question.type];
  el("task-id").textContent = task.id.toUpperCase().replaceAll("_", "-");
  el("gold-answer").textContent = task.question.answer;
  el("result-card").dataset.result = "idle";
  el("result-status").textContent = "WAITING";
  el("response-body").innerHTML = '<span class="response-placeholder">Run an evaluation to see the model’s answer here.</span>';
  el("response-body").classList.remove("has-answer");
  el("score-value").textContent = "—";
  state.lastEval = null;
  updateEvaluationAvailability();
}

function toast(message) {
  const node = el("toast");
  node.textContent = message;
  node.classList.add("visible");
  clearTimeout(state.toastTimer);
  state.toastTimer = setTimeout(() => node.classList.remove("visible"), 3200);
}

function presentModelAnswer(response, result) {
  const body = el("response-body");
  body.replaceChildren();
  body.classList.add("has-answer");

  const answerCard = document.createElement("div");
  answerCard.className = "model-answer";
  const label = document.createElement("span");
  label.className = "model-answer-label";
  label.textContent = "MODEL ANSWER";
  const value = document.createElement("strong");
  value.className = "model-answer-value";
  value.textContent = result.received === "yes" ? "Yes" : result.received === "no" ? "No" : result.received ?? "Unclear";
  answerCard.append(label, value);
  body.append(answerCard);

  const original = String(response ?? "").trim();
  if (original && original.toLowerCase() !== String(result.received ?? "").toLowerCase()) {
    const details = document.createElement("details");
    details.className = "response-details";
    const summary = document.createElement("summary");
    summary.textContent = "View full model response";
    const explanation = document.createElement("p");
    explanation.textContent = original;
    details.append(summary, explanation);
    body.append(details);
  }
}

function modelInstalled(selected) {
  return state.availableModels.some((name) => name === selected || name.startsWith(`${selected}-`) || name.startsWith(`${selected}:`));
}

function selectedProvider() {
  return el("provider-select")?.value || "ollama";
}

function syncModelOptions() {
  const prov = selectedProvider();
  const sel = el("model-select");
  if (!sel) return;
  const presets = PROVIDER_MODELS[prov] || PROVIDER_MODELS.ollama;
  const extra = prov === "ollama"
    ? state.availableModels.filter((m) => !presets.some(([id]) => id === m)).map((m) => [m, m])
    : [];
  const options = [...presets, ...extra];
  sel.innerHTML = options.map(([id, label]) => `<option value="${escapeHtml(id)}">${escapeHtml(label)}</option>`).join("");
  if (el("api-key-row")) el("api-key-row").hidden = prov !== "gemini";
  updateEvaluationAvailability();
}

function updateEvaluationAvailability() {
  const prov = selectedProvider();
  if (prov === "gemini") {
    const hasKey = Boolean(el("api-key-input")?.value.trim() || state.geminiConfigured);
    const enabled = hasKey && !!state.task && !state.checking;
    el("evaluate-button").disabled = !enabled;
    updateCustomQuestionAvailability();
    el("action-hint").textContent = hasKey
      ? `Sends floor plan PNG + question to Google Gemini (${el("model-select").value}).`
      : "Paste a Gemini API key above (or configure GEMINI_LLM_KEY in .env).";
    return;
  }
  const online = el("connection-card").dataset.state === "online";
  const installed = modelInstalled(el("model-select").value);
  const enabled = online && installed && !!state.task && !state.checking;
  el("evaluate-button").disabled = !enabled;
  updateCustomQuestionAvailability();
  if (!online) el("action-hint").textContent = "Open Ollama to connect the local model service.";
  else if (!installed) el("action-hint").textContent = `Install ${el("model-select").value} in Terminal, then refresh this page.`;
  else el("action-hint").textContent = "The prompt and image are sent only to Ollama on this machine.";
}

function updateCustomQuestionAvailability() {
  const prov = selectedProvider();
  const ready = prov === "gemini"
    ? Boolean(el("api-key-input")?.value.trim() || state.geminiConfigured)
    : (el("connection-card").dataset.state === "online" && modelInstalled(el("model-select").value));
  el("custom-question-send").disabled = !ready || !state.task || state.checking || !el("custom-question-input").value.trim();
}

async function checkOllama() {
  const card = el("connection-card");
  try {
    const response = await fetch("/api/health", { cache: "no-store" });
    const health = await response.json();
    state.availableModels = health.models ?? [];
    state.geminiConfigured = Boolean(health.geminiConfigured);
    if (health.ollama === "online") {
      card.dataset.state = "online";
      el("connection-title").textContent = "Ollama connected";
      el("connection-detail").textContent = state.availableModels.length ? `${state.availableModels.length} local model${state.availableModels.length === 1 ? "" : "s"} detected${state.geminiConfigured ? " · Gemini key ready" : ""}` : "Service is ready · no models detected";
    } else {
      card.dataset.state = "offline";
      el("connection-title").textContent = "Ollama is offline";
      el("connection-detail").textContent = state.geminiConfigured ? "Switch to Remote · Gemini or start Ollama" : "Start the Ollama app to connect";
    }
  } catch {
    card.dataset.state = "offline";
    el("connection-title").textContent = "Local server unavailable";
    el("connection-detail").textContent = "Start the Visual Task Factory server";
  }
  syncModelOptions();
}

function exportTask() {
  if (!state.task) return;
  const payload = {
    schemaVersion: "1.0",
    generatedAt: new Date().toISOString(),
    task: {
      id: state.task.id,
      family: "residential_floor_plan",
      seed: state.task.layout.seed,
      questionType: state.task.question.type,
      question: state.task.question.text,
      imageSvg: renderPlanSvg(state.task.layout),
      groundTruth: {
        answer: state.task.question.answer,
        acceptedAnswers: state.task.question.acceptedAnswers,
        source: "structured_layout_data",
      },
      sourceLayout: state.task.layout,
    },
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `${state.task.id}.json`;
  anchor.click();
  URL.revokeObjectURL(url);
  toast("Task and verified answer exported.");
}

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
}

function exportHtmlReport() {
  if (!state.task) return;
  const { task } = state;
  const svg = renderPlanSvg(task.layout);
  const evalInfo = state.lastEval;
  const verdictBadge = evalInfo
    ? (evalInfo.mode === "custom"
      ? `<span class="badge neutral">FREE-FORM PROBE</span>`
      : evalInfo.correct
        ? `<span class="badge pass">PASS · CORRECT</span>`
        : `<span class="badge fail">MISS · HALLUCINATION / ERROR</span>`)
    : `<span class="badge neutral">NOT EVALUATED YET</span>`;

  const roomsRows = task.layout.rooms.map((r) => `<tr><td><strong>${escapeHtml(r.label)}</strong></td><td>(${r.x}, ${r.y})</td><td>${escapeHtml((r.fixtures || []).join(", ") || "—")}</td></tr>`).join("");
  const doorList = task.layout.connections.map((c) => `<li><code>${escapeHtml(c.from)}</code> ↔ <code>${escapeHtml(c.to)}</code></li>`).join("");

  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>FORGE Visual Task Report · ${escapeHtml(task.id)}</title>
<style>
  body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; background: #f3f2ee; color: #1f2a25; margin: 0; padding: 28px; }
  .sheet { max-width: 960px; margin: 0 auto; background: #fff; border: 1px solid #dfe3dc; border-radius: 16px; padding: 28px; box-shadow: 0 12px 32px rgba(31,42,37,0.06); }
  .head { display: flex; justify-content: space-between; align-items: center; border-bottom: 1px solid #dfe3dc; padding-bottom: 16px; margin-bottom: 20px; }
  .brand { display: flex; align-items: center; gap: 12px; }
  .mark { width: 38px; height: 38px; border-radius: 11px; background: #e5725e; color: #fff; display: grid; place-items: center; font-size: 20px; }
  h1 { margin: 0; font-size: 20px; }
  .sub { font-family: ui-monospace, monospace; font-size: 11px; color: #76847d; letter-spacing: 0.06em; }
  .badge { font-family: ui-monospace, monospace; font-size: 11px; font-weight: 700; padding: 6px 10px; border-radius: 999px; }
  .badge.pass { background: #e5f5ec; color: #065f46; border: 1px solid #2d9566; }
  .badge.fail { background: #ffecea; color: #c9443a; border: 1px solid #c9443a; }
  .badge.neutral { background: #f3f2ee; color: #4e5d56; border: 1px solid #cbd3cb; }
  .grid { display: grid; grid-template-columns: 1.25fr 1fr; gap: 20px; align-items: start; }
  .svg-box { background: #f8f7f3; border: 1px solid #dfe3dc; border-radius: 12px; padding: 12px; text-align: center; }
  .svg-box svg { max-width: 100%; height: auto; }
  .card { border: 1px solid #dfe3dc; border-radius: 12px; padding: 14px; margin-bottom: 14px; background: #fff; }
  .card.gold { border: 1.5px solid #2d9566; background: #e5f5ec; }
  .card.question { border: 1px solid #f4c8bf; background: #fff1ed; }
  .kicker { font-family: ui-monospace, monospace; font-size: 10px; text-transform: uppercase; letter-spacing: 0.08em; color: #76847d; display: block; margin-bottom: 6px; }
  .gold .kicker { color: #065f46; }
  .big-ans { font-size: 26px; font-weight: 800; color: #065f46; text-transform: uppercase; }
  pre { white-space: pre-wrap; font-family: inherit; font-size: 13px; line-height: 1.5; margin: 0; color: #2b3a33; }
  table { width: 100%; border-collapse: collapse; font-size: 12.5px; margin-top: 8px; }
  th, td { text-align: left; padding: 7px 9px; border-bottom: 1px solid #e6eae4; }
  th { font-family: ui-monospace, monospace; font-size: 10.5px; color: #76847d; text-transform: uppercase; }
  ul { margin: 6px 0 0; padding-left: 18px; font-size: 13px; }
  @media print { body { background: #fff; padding: 0; } .sheet { box-shadow: none; border: 0; } }
</style>
</head>
<body>
  <div class="sheet">
    <div class="head">
      <div class="brand">
        <div class="mark">✦</div>
        <div>
          <h1>FORGE · Visual Task Evaluation Report</h1>
          <div class="sub">${escapeHtml(task.id.toUpperCase())} · SEED ${task.layout.seed} · ${escapeHtml(task.layout.title.toUpperCase())}</div>
        </div>
      </div>
      ${verdictBadge}
    </div>
    <div class="grid">
      <div>
        <div class="svg-box">${svg}</div>
        <div class="card" style="margin-top:14px;">
          <span class="kicker">Structured Room &amp; Fixture Table (Ground Truth Source)</span>
          <table><thead><tr><th>Room</th><th>Grid</th><th>Fixtures</th></tr></thead><tbody>${roomsRows}</tbody></table>
          <span class="kicker" style="margin-top:12px;">Doorway Graph Edges (${task.layout.connections.length} open doorways)</span>
          <ul>${doorList}</ul>
        </div>
      </div>
      <div>
        ${evalInfo?.mode === "custom" ? `
        <div class="card question">
          <span class="kicker">Free-Form Probe Question (Unscored)</span>
          <strong>${escapeHtml(evalInfo.question)}</strong>
        </div>
        <div class="card">
          <span class="kicker">Local Ollama Vision Model Response (${escapeHtml(evalInfo.model || el("model-select")?.value || "qwen3-vl:8b")})</span>
          <pre>${escapeHtml(evalInfo.response)}</pre>
        </div>
        <div class="card gold">
          <span class="kicker">Paired Deterministic Benchmark Task (BFS / Layout Math)</span>
          <div style="font-size:13px;font-weight:600;color:#1f2a25;margin-bottom:8px;">Q: ${escapeHtml(task.question.text)}</div>
          <div class="big-ans">${escapeHtml(task.question.answer)}</div>
          <div style="font-size:12px;color:#065f46;margin-top:4px;">Note: Gold answer above corresponds strictly to the deterministic benchmark question shown here, not the unscored free-form probe.</div>
        </div>
        ` : `
        <div class="card question">
          <span class="kicker">Benchmark Visual Question (${escapeHtml(task.question.type)})</span>
          <strong>${escapeHtml(task.question.text)}</strong>
        </div>
        <div class="card gold">
          <span class="kicker">Deterministic Gold Answer (BFS / Layout Math)</span>
          <div class="big-ans">${escapeHtml(task.question.answer)}</div>
          <div style="font-size:12px;color:#065f46;margin-top:4px;">Computed independently from layout graph — zero LLM involvement.</div>
        </div>
        <div class="card">
          <span class="kicker">Vision Model Response (${escapeHtml(evalInfo?.model || el("model-select")?.value || "qwen3-vl:8b")})</span>
          <pre>${escapeHtml(evalInfo?.response || "Run an evaluation in PlanSight before exporting to capture the model response here.")}</pre>
        </div>
        `}
      </div>
    </div>
  </div>
</body>
</html>`;

  const blob = new Blob([html], { type: "text/html;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `${task.id}-report.html`;
  anchor.click();
  URL.revokeObjectURL(url);
  toast("Printable HTML evaluation report exported.");
}

async function runEvaluation() {
  if (!state.task || el("evaluate-button").disabled) return;
  state.checking = true;
  updateEvaluationAvailability();
  el("evaluate-button").classList.add("loading");
  el("evaluate-button").querySelector(".button-label").textContent = "Evaluating locally…";
  el("result-card").dataset.result = "loading";
  el("result-status").textContent = "REASONING";
  el("response-body").innerHTML = `<div class="reasoning-loader"><div class="reasoning-loader-row"><span class="reasoning-dots"><i></i><i></i><i></i></span><span class="reasoning-text">Analyzing floor plan with ${escapeHtml(el("model-select").value)}…</span></div><div class="reasoning-bar"></div></div>`;
  el("score-value").textContent = "…";
  try {
    const base64 = await svgToPngBase64(renderPlanSvg(state.task.layout));
    const response = await askLocalModel({
      imageBase64: base64,
      question: state.task.question.text,
      model: el("model-select").value,
      provider: selectedProvider(),
      apiKey: el("api-key-input")?.value.trim() || "",
    });
    const result = evaluateResponse(state.task.question, response);
    state.lastEval = { mode: "benchmark", model: el("model-select").value, question: state.task.question.text, response, correct: result.correct, received: result.received, expected: result.expected };
    presentModelAnswer(response, result);
    el("score-value").textContent = result.correct ? "Correct" : "Incorrect";
    el("result-status").textContent = result.correct ? "PASS" : "MISS";
    el("result-card").dataset.result = result.correct ? "correct" : "incorrect";
    if (!result.correct) el("score-value").title = `Expected: ${result.expected}${result.received ? ` · Parsed: ${result.received}` : " · Could not parse an answer"}`;
  } catch (error) {
    el("result-card").dataset.result = "error";
    el("result-status").textContent = "ERROR";
    el("response-body").textContent = error.message;
    el("score-value").textContent = "Not scored";
    toast(error.message);
  } finally {
    state.checking = false;
    el("evaluate-button").classList.remove("loading");
    el("evaluate-button").querySelector(".button-label").textContent = "Evaluate with local model";
    updateEvaluationAvailability();
  }
}

async function askCustomQuestion() {
  const question = el("custom-question-input").value.trim();
  if (!question || !state.task || el("custom-question-send").disabled) return;
  state.checking = true;
  updateEvaluationAvailability();
  el("custom-question-send").classList.add("loading");
  el("custom-question-send").querySelector(".button-label").textContent = "Asking model…";
  el("result-card").dataset.result = "loading";
  el("result-status").textContent = "REASONING";
  el("response-body").innerHTML = `<div class="reasoning-loader"><div class="reasoning-loader-row"><span class="reasoning-dots"><i></i><i></i><i></i></span><span class="reasoning-text">Reasoning over floor plan with ${escapeHtml(el("model-select").value)}…</span></div><div class="reasoning-bar"></div></div>`;
  el("score-value").textContent = "—";
  try {
    const base64 = await svgToPngBase64(renderPlanSvg(state.task.layout));
    const response = await askLocalModel({
      imageBase64: base64,
      question,
      model: el("model-select").value,
      provider: selectedProvider(),
      apiKey: el("api-key-input")?.value.trim() || "",
    });
    state.lastEval = { mode: "custom", model: el("model-select").value, question, response, correct: null };
    const body = el("response-body");
    body.replaceChildren();
    body.classList.add("has-answer");
    const answerCard = document.createElement("div");
    answerCard.className = "custom-model-answer";
    const label = document.createElement("span");
    label.className = "model-answer-label";
    label.textContent = "MODEL RESPONSE";
    const answer = document.createElement("p");
    answer.textContent = response.trim();
    answerCard.append(label, answer);
    body.append(answerCard);
    el("result-status").textContent = "ANSWERED";
    el("result-card").dataset.result = "custom";
    el("score-value").textContent = "Custom question";
  } catch (error) {
    el("result-card").dataset.result = "error";
    el("result-status").textContent = "ERROR";
    el("response-body").textContent = error.message;
    el("score-value").textContent = "Not scored";
    toast(error.message);
  } finally {
    state.checking = false;
    el("custom-question-send").classList.remove("loading");
    el("custom-question-send").querySelector(".button-label").textContent = "Send to model";
    updateEvaluationAvailability();
  }
}

el("generate-button").addEventListener("click", () => {
  try { createTask(); toast("New task generated from the selected seed."); }
  catch (error) { toast(error.message); }
});
el("task-select").addEventListener("change", () => {
  try { createTask(); } catch (error) { toast(error.message); }
});
el("shuffle-seed").addEventListener("click", () => {
  el("seed-input").value = String(currentSeed() + 1);
  try { createTask(); } catch (error) { toast(error.message); }
});
el("seed-input").addEventListener("keydown", (event) => { if (event.key === "Enter") el("generate-button").click(); });
el("provider-select")?.addEventListener("change", syncModelOptions);
el("api-key-input")?.addEventListener("input", updateEvaluationAvailability);
el("model-select").addEventListener("change", updateEvaluationAvailability);
el("evaluate-button").addEventListener("click", runEvaluation);
el("custom-question-send").addEventListener("click", askCustomQuestion);
el("custom-question-input").addEventListener("input", updateCustomQuestionAvailability);
el("custom-question-input").addEventListener("keydown", (event) => {
  if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) askCustomQuestion();
});
el("export-button").addEventListener("click", exportTask);
el("export-report-button")?.addEventListener("click", exportHtmlReport);

function setEvalTab(tab) {
  const isBenchmark = tab === "benchmark";
  el("tab-benchmark")?.classList.toggle("active", isBenchmark);
  el("tab-custom")?.classList.toggle("active", !isBenchmark);
  el("tab-benchmark")?.setAttribute("aria-selected", String(isBenchmark));
  el("tab-custom")?.setAttribute("aria-selected", String(!isBenchmark));
  if (el("panel-benchmark")) el("panel-benchmark").hidden = !isBenchmark;
  if (el("panel-custom")) el("panel-custom").hidden = isBenchmark;
}
el("tab-benchmark")?.addEventListener("click", () => setEvalTab("benchmark"));
el("tab-custom")?.addEventListener("click", () => setEvalTab("custom"));

createTask();
checkOllama();
