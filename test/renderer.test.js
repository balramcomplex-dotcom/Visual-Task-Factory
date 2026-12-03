import test from "node:test";
import assert from "node:assert/strict";
import { generateLayout } from "../src/generator.js";
import { renderPlanSvg } from "../src/renderer.js";

test("renders a valid SVG plan with every room label and fixture", () => {
  const layout = generateLayout(2026);
  const svg = renderPlanSvg(layout);
  assert.match(svg, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg/);
  for (const room of layout.rooms) assert.ok(svg.includes(room.label.toUpperCase()));
  assert.ok(svg.includes("stroke=\"#fff\""), "door openings should be visible over wall strokes");
  assert.ok(svg.includes("VISUAL TASK FACTORY"));
});

test("escapes text inserted into SVG markup", () => {
  const layout = generateLayout(1);
  layout.title = "Plan <script> & home";
  const svg = renderPlanSvg(layout);
  assert.ok(svg.includes("PLAN &lt;SCRIPT&gt; &amp; HOME"));
  assert.ok(!svg.includes("<script>"));
});
