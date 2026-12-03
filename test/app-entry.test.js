import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";

test("app shell references its local entry point and required panels", () => {
  const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  assert.ok(existsSync(new URL("../src/main.js", import.meta.url)));
  assert.ok(existsSync(new URL("../src/styles.css", import.meta.url)));
  for (const id of ["generate-button", "plan-image", "question-text", "evaluate-button", "gold-answer"]) {
    assert.ok(html.includes(`id="${id}"`), `missing app element: ${id}`);
  }
  assert.match(html, /type="module" src="\/src\/main\.js"/);
});
