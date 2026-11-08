// Shared truth and bench parts for the anatomy figures.
// Every number mirrors src/sqliteInt.h; sizeof values were measured on macOS arm64.
import * as k from "../../anatomy/kit/iso-kit.mjs";

// ---- truth: same arithmetic as sqliteInt.h ---------------------------------
export const ID_SIZE = 4;
export const USERNAME_SIZE = 32 + 1;
export const EMAIL_SIZE = 255 + 1;
export const ID_OFFSET = 0;
export const USERNAME_OFFSET = ID_OFFSET + ID_SIZE;
export const EMAIL_OFFSET = USERNAME_OFFSET + USERNAME_SIZE;
export const ROW_SIZE = ID_SIZE + USERNAME_SIZE + EMAIL_SIZE;
export const STRUCT_ROW = Math.ceil(ROW_SIZE / 4) * 4;
export const PAGE_SIZE = 4096;
export const MAX_PAGES = 100;
export const ROWS_PER_PAGE = Math.floor(PAGE_SIZE / ROW_SIZE);
export const TABLE_MAX_ROWS = ROWS_PER_PAGE * MAX_PAGES;
export const PAGE_USED = ROWS_PER_PAGE * ROW_SIZE;
export const PAGE_WASTE = PAGE_SIZE - PAGE_USED;
export const SIZEOF = { Row: 296, Vdbe: 300, sqlite3: 16, Pager: 808, InputBuffer: 24, BtCursor: 16 };
export const FIELDS = [
  { name: "id", type: "u32", from: ID_OFFSET, size: ID_SIZE },
  { name: "username", type: "char[33]", from: USERNAME_OFFSET, size: USERNAME_SIZE },
  { name: "email", type: "char[256]", from: EMAIL_OFFSET, size: EMAIL_SIZE },
];

// Same formulas as sqlite3_close (write) and sqlite3_open (read back).
export const fileSizeOf = (nRow) => Math.floor(nRow / ROWS_PER_PAGE) * PAGE_SIZE + (nRow % ROWS_PER_PAGE) * ROW_SIZE;
export const rowsOfFile = (szFile) => Math.floor(szFile / PAGE_SIZE) * ROWS_PER_PAGE + Math.floor((szFile % PAGE_SIZE) / ROW_SIZE);

export const nf = (n) => n.toLocaleString("fr-FR").replace(/ /g, " ");

export const S = () => (paths, style) => k.solidSvg(paths, style);
export const L = (d, style) => k.lineSvg(d, style);
export const D = (points, style) => k.dotsSvg(points, style);

export function feetAndPlate(P, plate, plateH, footH, inset = 18) {
  const s = S(P);
  const byDepth = (points) => [...points].sort((a, b) => k.depthOf([a[0], a[1], 0], P) - k.depthOf([b[0], b[1], 0], P));
  const out = [`<path class="iso-halo" d="${k.haloOf(plate, -plateH - footH, plateH, P)}"/>`];
  for (const [x, y] of byDepth(k.corners(plate, inset))) {
    out.push(s(k.cylinder(x, y, 6, -plateH - footH, 1.4, P, 28), { tone: "lo" }));
    out.push(s(k.cylinder(x, y, 4.6, -plateH - footH + 1.4, footH - 1.4, P, 28), { tone: "mid" }));
  }
  out.push(s(k.slabOf(plate, -plateH, plateH, P, 8, 1.4), { tone: "mid" }));
  out.push(L(k.planOutline(k.insetPlan(plate, 4.5), 0, P), { tone: "faint" }));
  const screws = k.corners(plate, 9);
  out.push(L(screws.map(([x, y]) => k.ring(x, y, 2, 0, P, 16)).join(""), { tone: "lo" }));
  out.push(D(screws.map(([x, y]) => k.iso([x, y, 0], P)), { size: 0.5 }));
  return out.join("");
}

export function ruler(P, strip, from, to, step, every, labels) {
  const s = S(P);
  const out = [s(k.slabOf(strip, 0, 0.6, P, 3), { tone: "lo", crease: "none" })];
  const ticks = k.topTicks(from, to, step, every, strip.y + 0.6, 0.6, [1.8, 3.4], P);
  out.push(L(ticks.minor, { tone: "lo" }), L(ticks.major, { tone: "mid" }));
  out.push(L(k.lineOnTop([from, strip.y + 0.6], [from, strip.y + 4.4], 0.6, P), { tone: "hi" }));
  for (const [at, text] of labels) out.push(k.faceTextSvg(k.topMatrix([at, strip.y + strip.d - 1], 0.6, P, "x"), text, { size: 2.1, tone: "lo", anchor: "middle" }));
  out.push(D([k.iso([strip.x + 1.6, strip.y + strip.d / 2, 0.6], P), k.iso([strip.x + strip.w - 1.6, strip.y + strip.d / 2, 0.6], P)], { size: 0.45 }));
  return out.join("");
}

// A rectangle on a vertical face facing +y (the front of a box), for recesses and windows.
export const frontRect = (P, x0, z0, w, h, y) =>
  k.pathOf([[x0, y, z0], [x0 + w, y, z0], [x0 + w, y, z0 + h], [x0, y, z0 + h]].map((p) => k.iso(p, P)), true);

// Gantry pieces shared by the row probe and the cursor: shoes on two rails, posts, a bridge and a knob.
export function gantry(P, rails, barZ, probeTop, { lit = true } = {}) {
  const s = S(P);
  const at = (p) => k.iso(p, P);
  const shoe = (y) => s(k.slabOf({ x: -6, y: y - 1.5, w: 12, d: 8, r: 1.4 }, 3, 4, P, 3, 0.5), { tone: "mid" });
  const post = (y) => s(k.slabOf({ x: -3, y: y + 0.5, w: 6, d: 4, r: 1 }, 7, barZ - 7, P, 3, 0.4), { tone: "mid" });
  const back = [shoe(rails[0]), post(rails[0]), D([at([-4, rails[0] + 1, 7]), at([4, rails[0] + 1, 7])], { size: 0.4 })].join("");
  const probe = [
    s(k.cylinder(0, 0, 1, probeTop + 2.4, barZ - probeTop - 2.4, P, 16), { tone: "hi", crease: "none", lit }),
    s(k.cylinder(0, 0, 1.9, probeTop + 0.3, 2.1, P, 20), { tone: "hi", lit }),
    L(k.sideArc(0, 0, 1, probeTop + 10, P, 10), { tone: "lo" }),
  ].join("");
  const front = [shoe(rails[1]), post(rails[1]), D([at([-4, rails[1] + 6, 7]), at([4, rails[1] + 6, 7])], { size: 0.4 })].join("");
  const bar = [
    s(k.slabOf({ x: -4.5, y: rails[0] - 1, w: 9, d: rails[1] - rails[0] + 7, r: 1.4 }, barZ, 5, P, 3, 0.6), { tone: "mid" }),
    D([rails[0] + 2.5, rails[1] + 2.5].map((y) => at([0, y, barZ + 5])), { size: 0.45 }),
    s(k.cylinder(0, 0, 3.4, barZ + 5, 3.4, P, 32), { tone: "mid" }),
    L(k.knurl(0, 0, 3.4, barZ + 5, barZ + 8.4, 26, P), { tone: "lo" }),
    L(k.ring(0, 0, 1.2, barZ + 8.4, P, 14), { tone: "mid" }),
  ].join("");
  return { back, probe, front, bar };
}

export function rail(P, x0, len, y) {
  const s = S(P);
  const at = (p) => k.iso(p, P);
  const out = [s(k.slabOf({ x: x0, y, w: len, d: 5, r: 1 }, 0, 3, P, 3, 0.4), { tone: "mid" })];
  out.push(D([x0 + 6, x0 + len / 2, x0 + len - 6].map((x) => at([x, y + 2.5, 3])), { size: 0.4 }));
  for (const x of [x0 - 4, x0 + len]) out.push(s(k.slabOf({ x, y: y - 2, w: 4, d: 9, r: 1 }, 0, 7, P, 3, 0.5), { tone: "mid" }));
  return out.join("");
}

// Live-code boilerplate: a frame loop that runs only while visible, with an idle tour.
export const LOOP_JS = `
const loopOf = (stage, tick) => {
  let frame = 0, last = 0, visible = false;
  const step = (now) => {
    const dt = last ? Math.min((now - last) / 1000, 1 / 30) : 1 / 60; last = now;
    frame = visible && tick(dt) ? requestAnimationFrame(step) : 0;
  };
  const run = () => { if (!frame && visible) { last = 0; frame = requestAnimationFrame(step); } };
  new IntersectionObserver((e) => { visible = e[e.length - 1].isIntersecting; if (visible) run(); }).observe(stage);
  return run;
};
const still = matchMedia("(prefers-reduced-motion: reduce)");
const ease = (x, to, dt, tau) => still.matches ? to : Math.abs(to - x) < 0.01 ? to : x + (to - x) * (1 - Math.exp(-dt / tau));
`;
