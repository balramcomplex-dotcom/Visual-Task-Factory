import test from "node:test";
import assert from "node:assert/strict";
import { generateLayout, generateTask, isReachable, makeQuestion } from "../src/generator.js";
import { TASK_TYPES, validateLayout } from "../src/contracts.js";

test("same seed produces the same layout and task", () => {
  assert.deepEqual(generateTask(8024, "fixture_count"), generateTask(8024, "fixture_count"));
});

test("different seeds produce valid layouts with stable room geometry", () => {
  for (let seed = 0; seed < 250; seed += 1) {
    const layout = generateLayout(seed);
    assert.deepEqual(validateLayout(layout), [], `seed ${seed}`);
    assert.equal(layout.rooms.length, 6);
    assert.ok(layout.connections.length >= 4);
    assert.ok(layout.rooms.every((room) => room.x >= 0 && room.x < layout.width && room.y >= 0 && room.y < layout.height));
  }
});

test("every task type has an answer that can be derived from its layout", () => {
  for (let seed = 0; seed < 60; seed += 1) {
    const layout = generateLayout(seed);
    for (const type of TASK_TYPES) {
      const question = makeQuestion(layout, type);
      assert.equal(typeof question.answer, "string");
      assert.ok(question.acceptedAnswers.includes(question.answer));
      assert.ok(question.text.length > 15);
      if (type === "room_count") assert.equal(question.answer, String(layout.rooms.length));
      if (type === "fixture_count") {
        const count = layout.rooms.reduce((sum, room) => sum + room.fixtures.filter((item) => item === question.fixture).length, 0);
        assert.equal(question.answer, String(count));
      }
      if (type === "room_adjacency") {
        const [from, to] = question.targetRoomIds;
        const linked = layout.connections.some((edge) => (edge.from === from && edge.to === to) || (edge.to === from && edge.from === to));
        assert.equal(question.answer, linked ? "yes" : "no");
      }
      if (type === "route_exists") {
        assert.equal(question.answer, isReachable(layout, ...question.targetRoomIds) ? "yes" : "no");
      }
    }
  }
});

test("rejects invalid seeds and unsupported task types", () => {
  assert.throws(() => generateLayout("not-a-seed"), /safe integer/);
  assert.throws(() => generateTask(4, "guessing"), /Unsupported task type/);
});
