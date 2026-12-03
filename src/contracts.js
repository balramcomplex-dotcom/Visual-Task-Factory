export const TASK_TYPES = Object.freeze([
  "room_count",
  "room_adjacency",
  "fixture_count",
  "route_exists",
]);

export const TASK_LABELS = Object.freeze({
  room_count: "Count the rooms",
  room_adjacency: "Check room connections",
  fixture_count: "Count a fixture",
  route_exists: "Check a route",
});

export function validateLayout(layout) {
  const errors = [];
  if (!layout || typeof layout !== "object") return ["Layout must be an object."];
  if (!Number.isInteger(layout.seed)) errors.push("Layout seed must be an integer.");
  if (!Array.isArray(layout.rooms) || layout.rooms.length < 2) errors.push("Layout must contain at least two rooms.");
  if (!Array.isArray(layout.connections)) errors.push("Layout connections must be an array.");

  const roomIds = new Set();
  for (const room of layout.rooms ?? []) {
    if (!room.id || roomIds.has(room.id)) errors.push(`Room id is missing or duplicated: ${room.id ?? ""}`);
    roomIds.add(room.id);
    if (!Number.isFinite(room.x) || !Number.isFinite(room.y) || !Number.isFinite(room.w) || !Number.isFinite(room.h)) {
      errors.push(`Room ${room.id ?? "?"} has invalid geometry.`);
    } else if (room.w <= 0 || room.h <= 0) {
      errors.push(`Room ${room.id ?? "?"} must have positive dimensions.`);
    }
    if (!Array.isArray(room.fixtures)) errors.push(`Room ${room.id ?? "?"} fixtures must be an array.`);
  }

  const connectionPairs = new Set();
  for (const connection of layout.connections ?? []) {
    const { from, to } = connection;
    const pair = [from, to].sort().join("::");
    if (!roomIds.has(from) || !roomIds.has(to) || from === to) errors.push(`Connection references an invalid room: ${from} → ${to}`);
    if (connectionPairs.has(pair)) errors.push(`Duplicate connection: ${from} → ${to}`);
    connectionPairs.add(pair);
    const first = layout.rooms.find((room) => room.id === from);
    const second = layout.rooms.find((room) => room.id === to);
    if (first && second) {
      const horizontal = (first.x + first.w === second.x || second.x + second.w === first.x)
        && first.y < second.y + second.h && second.y < first.y + first.h;
      const vertical = (first.y + first.h === second.y || second.y + second.h === first.y)
        && first.x < second.x + second.w && second.x < first.x + first.w;
      if (!horizontal && !vertical) errors.push(`Connection must join side-adjacent rooms: ${from} → ${to}`);
    }
  }
  return errors;
}
