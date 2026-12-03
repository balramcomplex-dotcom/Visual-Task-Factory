import { TASK_TYPES } from "./contracts.js";

export function normalizeAnswer(value, type) {
  const text = String(value ?? "").trim().toLowerCase().replace(/[’']/g, "'");
  if (type === "room_adjacency" || type === "route_exists") {
    const match = text.match(/\b(yes|no|true|false)\b/);
    if (!match) return null;
    return ["yes", "true"].includes(match[1]) ? "yes" : "no";
  }
  if (type === "room_count" || type === "fixture_count") {
    const listMarkers = [...text.matchAll(/(^|\s)\d+[.)]\s+(?=[A-Za-z])/g)];
    const answerText = listMarkers.length > 1
      ? text.replace(/(^|\s)\d+[.)]\s+(?=[A-Za-z])/g, " ")
      : text;
    const match = answerText.match(/-?\d+(?:\.\d+)?/);
    return match ? String(Number(match[0])) : null;
  }
  return text || null;
}

export function evaluateResponse(question, response) {
  if (!question || !TASK_TYPES.includes(question.type)) throw new TypeError("A supported question is required.");
  const normalizedResponse = normalizeAnswer(response, question.type);
  const normalizedAnswer = normalizeAnswer(question.answer, question.type);
  return {
    correct: normalizedResponse !== null && normalizedResponse === normalizedAnswer,
    expected: normalizedAnswer,
    received: normalizedResponse,
  };
}

export function buildModelPayload({ imageBase64, question, model = "qwen3-vl:8b" }) {
  return {
    model,
    stream: false,
    options: { temperature: 0 },
    messages: [{ role: "user", content: question, images: [imageBase64] }],
  };
}

export async function askLocalModel({ imageBase64, question, model = "qwen3-vl:8b", provider = "ollama", apiKey = "", signal }) {
  if (provider === "gemini") {
    const response = await fetch("/api/gemini", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ model, apiKey, prompt: question, imageBase64 }),
      signal,
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(payload.error || `Gemini request failed (${response.status}).`);
    const answer = payload.message?.content;
    if (!answer) throw new Error("Gemini returned an empty answer.");
    return answer;
  }
  const response = await fetch("/api/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(buildModelPayload({ imageBase64, question, model })),
    signal,
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload.error || `Local model request failed (${response.status}).`);
  const answer = payload.message?.content;
  if (!answer) throw new Error("The local model returned an empty answer.");
  return answer;
}
