import { TASK_TYPES, validateLayout } from "./contracts.js";

const TEMPLATES = [
  {
    name: "Courtyard compact",
    rooms: [
      ["living", "Living room", "living"], ["kitchen", "Kitchen", "kitchen"], ["dining", "Dining room", "dining"],
      ["bedroom", "Bedroom", "bedroom"], ["hall", "Hallway", "hall"], ["bath", "Bathroom", "bathroom"],
    ],
    edges: [["living", "kitchen"], ["kitchen", "dining"], ["living", "bedroom"], ["hall", "kitchen"], ["hall", "bath"]],
  },
  {
    name: "Family corner",
    rooms: [
      ["bed-a", "Bedroom 1", "bedroom"], ["bath", "Bathroom", "bathroom"], ["bed-b", "Bedroom 2", "bedroom"],
      ["living", "Living room", "living"], ["hall", "Hallway", "hall"], ["kitchen", "Kitchen", "kitchen"],
    ],
    edges: [["living", "hall"], ["hall", "kitchen"], ["living", "bed-a"], ["hall", "bath"], ["kitchen", "bed-b"]],
  },
  {
    name: "Open plan",
    rooms: [
      ["living", "Living room", "living"], ["dining", "Dining room", "dining"], ["kitchen", "Kitchen", "kitchen"],
      ["bed-a", "Bedroom 1", "bedroom"], ["bath", "Bathroom", "bathroom"], ["bed-b", "Bedroom 2", "bedroom"],
    ],
    edges: [["living", "dining"], ["dining", "kitchen"], ["living", "bed-a"], ["dining", "bath"], ["kitchen", "bed-b"]],
  },
];

const FIXTURES = {
  living: ["sofa", "coffee table"],
  kitchen: ["sink", "stove", "refrigerator"],
  dining: ["dining table", "chair", "chair"],
  bedroom: ["bed", "wardrobe"],
  hall: ["console"],
  bathroom: ["toilet", "sink", "shower"],
};

function randomFor(seed) {
  let state = seed >>> 0;
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function normalizeSeed(seed) {
  const number = Number(seed);
  if (!Number.isSafeInteger(number)) throw new TypeError("Seed must be a safe integer.");
  return number;
}

export function generateLayout(seed) {
  const normalizedSeed = normalizeSeed(seed);
  const random = randomFor(normalizedSeed);
  const template = TEMPLATES[Math.floor(random() * TEMPLATES.length)];
  const removedDoorIndex = Math.floor(random() * template.edges.length);
  const doors = template.edges.filter((_, index) => index !== removedDoorIndex);
  const rooms = template.rooms.map(([id, label, type], index) => ({
    id,
    label,
    type,
    x: index % 3,
    y: Math.floor(index / 3),
    w: 1,
    h: 1,
    fixtures: [...(FIXTURES[type] ?? [])],
  }));
  const layout = {
    seed: normalizedSeed,
    title: template.name,
    width: 3,
    height: 2,
    rooms,
    connections: doors.map(([from, to]) => ({ from, to })),
  };
  const errors = validateLayout(layout);
  if (errors.length) throw new Error(`Generated invalid layout: ${errors.join(" ")}`);
  return layout;
}

export function isReachable(layout, startId, destinationId) {
  const graph = new Map(layout.rooms.map((room) => [room.id, []]));
  for (const { from, to } of layout.connections) {
    graph.get(from).push(to);
    graph.get(to).push(from);
  }
  const visited = new Set([startId]);
  const queue = [startId];
  while (queue.length) {
    const current = queue.shift();
    if (current === destinationId) return true;
    for (const next of graph.get(current) ?? []) {
      if (!visited.has(next)) {
        visited.add(next);
        queue.push(next);
      }
    }
  }
  return false;
}

export function makeQuestion(layout, type) {
  if (!TASK_TYPES.includes(type)) throw new TypeError(`Unsupported task type: ${type}`);
  const random = randomFor(layout.seed ^ (type.length * 7919));
  if (type === "room_count") {
    return { type, text: "How many separate rooms are shown?", answer: String(layout.rooms.length), acceptedAnswers: [String(layout.rooms.length)] };
  }
  if (type === "room_adjacency") {
    const firstIndex = Math.floor(random() * layout.rooms.length);
    const first = layout.rooms[firstIndex];
    const possible = layout.rooms.filter((room) => room.id !== first.id);
    const second = possible[Math.floor(random() * possible.length)];
    const connected = layout.connections.some(({ from, to }) => (from === first.id && to === second.id) || (to === first.id && from === second.id));
    return {
      type,
      targetRoomIds: [first.id, second.id],
      text: `Is there a direct doorway between the ${first.label.toLowerCase()} and the ${second.label.toLowerCase()}? Answer yes or no.`,
      answer: connected ? "yes" : "no",
      acceptedAnswers: connected ? ["yes", "yes, there is", "yes, they are directly connected"] : ["no", "no, there is not", "no, they are not directly connected"],
    };
  }
  if (type === "fixture_count") {
    const fixture = ["sink", "bed", "chair", "toilet"][Math.floor(random() * 4)];
    const count = layout.rooms.reduce((sum, room) => sum + room.fixtures.filter((item) => item === fixture).length, 0);
    return { type, fixture, text: `How many ${fixture}s are shown in the floor plan?`, answer: String(count), acceptedAnswers: [String(count)] };
  }
  const firstIndex = Math.floor(random() * layout.rooms.length);
  const first = layout.rooms[firstIndex];
  const second = layout.rooms[(firstIndex + 2 + Math.floor(random() * (layout.rooms.length - 2))) % layout.rooms.length];
  const hasRoute = isReachable(layout, first.id, second.id);
  return {
    type,
    targetRoomIds: [first.id, second.id],
    text: `Can you travel from the ${first.label.toLowerCase()} to the ${second.label.toLowerCase()} by passing through doorways? Answer yes or no.`,
    answer: hasRoute ? "yes" : "no",
    acceptedAnswers: hasRoute ? ["yes", "yes, there is a route"] : ["no", "no, there is no route"],
  };
}

export function generateTask(seed, type = "room_count") {
  const layout = generateLayout(seed);
  return { id: `plan-${layout.seed}-${type}`, layout, question: makeQuestion(layout, type) };
}
