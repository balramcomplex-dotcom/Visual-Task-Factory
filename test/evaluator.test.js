import test from "node:test";
import assert from "node:assert/strict";
import { buildModelPayload, evaluateResponse, normalizeAnswer } from "../src/evaluator.js";

test("normalizes simple natural language and numeric answers", () => {
  assert.equal(normalizeAnswer("There are 6 rooms in the plan.", "room_count"), "6");
  assert.equal(normalizeAnswer("Yes, there is a doorway.", "room_adjacency"), "yes");
  assert.equal(normalizeAnswer("No route is shown.", "route_exists"), "no");
  assert.equal(normalizeAnswer("I cannot tell", "fixture_count"), null);
});

test("scores exact answers and rejects wrong or ambiguous answers", () => {
  const question = { type: "room_count", answer: "6" };
  assert.equal(evaluateResponse(question, "There are 6 rooms.").correct, true);
  assert.equal(evaluateResponse(question, "There are 5 rooms.").correct, false);
  assert.equal(evaluateResponse(question, "unknown").correct, false);
});

test("rejects unsupported question types", () => {
  assert.throws(() => evaluateResponse({ type: "caption", answer: "x" }, "x"), /supported question/);
});

test("model request contains the image and question but never the gold answer", () => {
  const payload = buildModelPayload({ imageBase64: "encoded-plan", question: "How many rooms?", model: "qwen3-vl:8b" });
  assert.equal(payload.messages[0].content, "How many rooms?");
  assert.deepEqual(payload.messages[0].images, ["encoded-plan"]);
  assert.equal(JSON.stringify(payload).includes("groundTruth"), false);
  assert.equal(JSON.stringify(payload).includes("acceptedAnswers"), false);
});
