import test from "node:test";
import assert from "node:assert/strict";
import { validateLayout } from "../src/contracts.js";

const validLayout = {
  seed: 17,
  rooms: [
    { id: "hall", x: 0, y: 0, w: 1, h: 1, fixtures: [] },
    { id: "kitchen", x: 1, y: 0, w: 1, h: 1, fixtures: ["sink"] },
  ],
  connections: [{ from: "hall", to: "kitchen" }],
};

test("accepts a valid layout contract", () => {
  assert.deepEqual(validateLayout(validLayout), []);
});

test("rejects duplicate room ids, invalid connections, and bad dimensions", () => {
  const broken = {
    ...validLayout,
    rooms: [...validLayout.rooms, { ...validLayout.rooms[0], x: 0, w: -1 }],
    connections: [...validLayout.connections, { from: "hall", to: "missing" }],
  };
  const errors = validateLayout(broken);
  assert.ok(errors.some((error) => error.includes("duplicated")));
  assert.ok(errors.some((error) => error.includes("positive dimensions")));
  assert.ok(errors.some((error) => error.includes("invalid room")));
});

test("rejects a doorway connecting diagonally placed rooms", () => {
  const diagonal = {
    seed: 3,
    rooms: [
      { id: "a", x: 0, y: 0, w: 1, h: 1, fixtures: [] },
      { id: "b", x: 1, y: 1, w: 1, h: 1, fixtures: [] },
    ],
    connections: [{ from: "a", to: "b" }],
  };
  assert.ok(validateLayout(diagonal).some((error) => error.includes("side-adjacent")));
});
