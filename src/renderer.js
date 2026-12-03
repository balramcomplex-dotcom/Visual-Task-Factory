const COLORS = {
  living: "#e8f1ff",
  kitchen: "#fff1e7",
  dining: "#fff6d9",
  bedroom: "#efeaff",
  hall: "#e7f6ef",
  bathroom: "#e4f5f8",
};

const escapeXml = (value) => String(value).replace(/[<>&'\"]/g, (char) => ({
  "<": "&lt;", ">": "&gt;", "&": "&amp;", "'": "&apos;", '"': "&quot;",
}[char]));

function fixtureIcon(name, x, y) {
  const common = `fill="none" stroke="#5f6f84" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"`;
  if (name === "sink") return `<g ${common}><rect x="${x}" y="${y}" width="28" height="18" rx="4"/><path d="M${x + 5} ${y + 9}h18m-9-5v5m-5 9v4m10-4v4"/></g>`;
  if (name === "bed") return `<g ${common}><path d="M${x} ${y + 22}v-17m0 9h30v-8H${x + 8}v8M${x} ${y + 22}v-8m30 8v-8"/></g>`;
  if (name === "chair") return `<g ${common}><path d="M${x + 7} ${y + 9}v9h17v-9m-17 5h17m-14 4v5m11-5v5"/><rect x="${x + 7}" y="${y + 4}" width="17" height="6" rx="2"/></g>`;
  if (name === "toilet") return `<g ${common}><path d="M${x + 8} ${y + 4}h12v7H${x + 8}zM${x + 8} ${y + 11}h14l-2 8H${x + 10}zM${x + 13} ${y + 19}v4m-5 0h12"/></g>`;
  if (name === "shower") return `<g ${common}><path d="M${x + 4} ${y + 7}a9 9 0 0 1 18 0m-9 0v3m-6 3v2m6-2v2m6-2v2"/></g>`;
  if (name === "refrigerator") return `<g ${common}><rect x="${x + 4}" y="${y + 2}" width="20" height="24" rx="2"/><path d="M${x + 4} ${y + 13}h20m-4-7v4m0 7v4"/></g>`;
  if (name === "stove") return `<g ${common}><rect x="${x + 3}" y="${y + 3}" width="24" height="22" rx="3"/><circle cx="${x + 10}" cy="${y + 10}" r="3"/><circle cx="${x + 20}" cy="${y + 10}" r="3"/><circle cx="${x + 10}" cy="${y + 19}" r="3"/><circle cx="${x + 20}" cy="${y + 19}" r="3"/></g>`;
  if (name === "sofa") return `<g ${common}><path d="M${x + 4} ${y + 13}v-6a4 4 0 0 1 4-4h16a4 4 0 0 1 4 4v6m-4 0h42v10H${x}zM${x + 8} ${y + 23}v3m21-3v3"/></g>`;
  if (name === "dining table" || name === "coffee table") return `<g ${common}><rect x="${x + 4}" y="${y + 7}" width="24" height="13" rx="3"/><path d="M${x + 9} ${y + 20}v5m14-5v5"/></g>`;
  if (name === "wardrobe") return `<g ${common}><rect x="${x + 4}" y="${y + 2}" width="24" height="24" rx="2"/><path d="M${x + 16} ${y + 2}v24m-4-13h1m6 0h1"/></g>`;
  if (name === "console") return `<g ${common}><rect x="${x + 3}" y="${y + 8}" width="28" height="12" rx="2"/><path d="M${x + 7} ${y + 20}v4m20-4v4"/></g>`;
  return `<g ${common}><circle cx="${x + 16}" cy="${y + 13}" r="9"/></g>`;
}

function doorMark(layout, connection, cell, ox, oy) {
  const a = layout.rooms.find((room) => room.id === connection.from);
  const b = layout.rooms.find((room) => room.id === connection.to);
  const ax = ox + a.x * cell;
  const ay = oy + a.y * cell;
  const bx = ox + b.x * cell;
  const by = oy + b.y * cell;
  const middle = cell * 0.55;
  if (a.x !== b.x) {
    const x = ox + Math.max(a.x, b.x) * cell;
    const y = oy + a.y * cell + middle;
    return `<path d="M${x} ${y - 20}v40" stroke="#fff" stroke-width="9"/><path d="M${x} ${y - 20}a20 20 0 0 1 20 20" fill="none" stroke="#7e8ba0" stroke-width="2"/>`;
  }
  const y = oy + Math.max(a.y, b.y) * cell;
  const x = ox + a.x * cell + middle;
  return `<path d="M${x - 20} ${y}h40" stroke="#fff" stroke-width="9"/><path d="M${x - 20} ${y}a20 20 0 0 0 20 20" fill="none" stroke="#7e8ba0" stroke-width="2"/>`;
}

export function renderPlanSvg(layout) {
  const cell = 220;
  const ox = 48;
  const oy = 58;
  const width = ox * 2 + layout.width * cell;
  const height = oy + layout.height * cell + 52;
  const rooms = layout.rooms.map((room) => {
    const x = ox + room.x * cell;
    const y = oy + room.y * cell;
    const fixtures = room.fixtures.map((fixture, index) => {
      const perRow = 3;
      const ix = x + 18 + (index % perRow) * 58;
      const iy = y + 80 + Math.floor(index / perRow) * 48;
      return `<g>${fixtureIcon(fixture, ix, iy)}<text x="${ix + 16}" y="${iy + 39}" text-anchor="middle" font-family="Arial,sans-serif" font-size="11" font-weight="600" fill="#3f5067">${escapeXml(fixture)}</text></g>`;
    }).join("");
    return `<g><rect x="${x}" y="${y}" width="${cell}" height="${cell}" fill="${COLORS[room.type] ?? "#f1f4f8"}" stroke="#2b394c" stroke-width="5"/><text x="${x + 15}" y="${y + 31}" font-family="Arial,sans-serif" font-size="17" font-weight="700" fill="#253449">${escapeXml(room.label.toUpperCase())}</text>${fixtures}</g>`;
  }).join("");
  const doors = layout.connections.map((connection) => doorMark(layout, connection, cell, ox, oy)).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="Generated apartment floor plan">
    <rect width="100%" height="100%" fill="#fbfcfe"/>
    <text x="${ox}" y="31" font-family="Arial,sans-serif" font-size="15" font-weight="700" letter-spacing="1.5" fill="#5f6f85">${escapeXml(layout.title.toUpperCase())} · SEED ${layout.seed}</text>
    ${rooms}${doors}
    <text x="${width - 51}" y="${height - 16}" text-anchor="end" font-family="Arial,sans-serif" font-size="11" fill="#718096">VISUAL TASK FACTORY</text>
  </svg>`;
}

export async function svgToPngBase64(svg) {
  const blob = new Blob([svg], { type: "image/svg+xml;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    canvas.getContext("2d").drawImage(image, 0, 0);
    return canvas.toDataURL("image/png").split(",")[1];
  } finally {
    URL.revokeObjectURL(url);
  }
}
