// Fig 5: the cursor (BtCursor, docs/cursor.md) as a reading gantry over trays of pages.
// The gantry only knows iRow and eState; where the row lives is btree.c's business.
import * as k from "../../anatomy/kit/iso-kit.mjs";
import { S, L, D, feetAndPlate, gantry, rail, LOOP_JS, ROWS_PER_PAGE, ROW_SIZE, PAGE_SIZE } from "./parts.mjs";

const SHOWN = 3;            // pages drawn; the real table has 100
const SLOT = 7;             // world units per row slot
const TRAY_W = ROWS_PER_PAGE * SLOT + 4;
const PITCH = TRAY_W + 8;
const LIMIT = SHOWN * ROWS_PER_PAGE;
const trayX = (p) => p * PITCH;
const slotX = (r) => trayX(Math.floor(r / ROWS_PER_PAGE)) + 2 + (r % ROWS_PER_PAGE) * SLOT;

const CODE = [
  ["select", "sqlite3BtreeCursor(db, &amp;cur);", "OP_OpenRead"],
  ["select", "sqlite3BtreeFirst(&amp;cur);", "OP_Rewind"],
  ["select", "while (!sqlite3BtreeEof(&amp;cur)) {", ""],
  ["select", "  sqlite3VdbeSerialGet(sqlite3BtreePayloadFetch(&amp;cur, &amp;nAmt), &amp;row);", "OP_Column"],
  ["select", "  print_row(&amp;row);", "OP_ResultRow"],
  ["select", "  sqlite3BtreeNext(&amp;cur);", "OP_Next"],
  ["select", "}", ""],
  ["insert", "sqlite3BtreeCursor(db, &amp;cur);", "OP_OpenWrite"],
  ["insert", "sqlite3VdbeSerialPut(row_to_insert, aRecord);", "OP_MakeRecord"],
  ["insert", "sqlite3BtreeInsert(&amp;cur, aRecord, ROW_SIZE);", "OP_Insert"],
];

export function cursorFigure() {
  const W = 680, H = 280;
  const LEN = SHOWN * PITCH - 8;
  const PLATE = { x: -24, y: -38, w: LEN + 54, d: 78, r: 6 };
  const RAILS = [-27, 22];
  const FLOOR = 2, CARD_H = 5, TOP = FLOOR + CARD_H, BAR_Z = 26, DROP = 16;
  const P = k.fitProjection([...k.boxCorners(PLATE, -12, 0), [0, RAILS[0], BAR_Z + 9], [LEN + 20, RAILS[1] + 6, BAR_Z + 9]], W, H, { pad: 14, azimuth: 70 });
  const s = S(P);
  const at = (p) => k.iso(p, P);
  const box = (plan, z, h, tone, bevel = 0.3, extra = {}) => s(k.slabOf(plan, z, h, P, 2, bevel), { tone, ...extra });
  const deeper = (a, b) => k.depthOf(a, P) - k.depthOf(b, P);

  const card = (r, lit = false) => {
    const x = slotX(r);
    const out = [box({ x: x + 0.35, y: -12, w: SLOT - 0.7, d: 24, r: 0.4 }, FLOOR, CARD_H, "hi", 0.3, { crease: "lo", lit })];
    out.push(L(k.lineOnTop([x + 1.6, -8], [x + 1.6, 9], TOP, P), { tone: lit ? "mid" : "lo" }));
    out.push(L(k.lineOnTop([x + 3, -8], [x + 3, 4], TOP, P), { tone: "faint", free: true }));
    out.push(k.faceTextSvg(k.topMatrix([x + SLOT / 2 + 1.4, 10.4], TOP, P, "y"), String(r), { size: 2.2, tone: lit ? "hi" : "mid", anchor: "start" }));
    return out.join("");
  };

  const out = [feetAndPlate(P, PLATE, 8, 4, 22)];
  out.push(k.faceTextSvg(k.sideMatrix([PLATE.x + 14, PLATE.y + PLATE.d], -2.2, P, "left"), "BTCURSOR · { DB, IROW, ESTATE } · DOCS/CURSOR.MD", { size: 2.3, tone: "lo" }));
  out.push(rail(P, -14, LEN + 34, RAILS[0]));
  const parts = gantry(P, RAILS, BAR_Z, TOP);
  const dim = gantry(P, RAILS, BAR_Z, TOP, { lit: false });
  out.push(`<g data-part="back">${parts.back}</g>`);

  const trays = Array.from({ length: SHOWN }, (_, p) => p).sort((a, b) => deeper([trayX(a), 0, 0], [trayX(b), 0, 0]));
  for (const p of trays) {
    const x = trayX(p);
    const foot = { x, y: -15, w: TRAY_W, d: 30, r: 0.8 };
    out.push(L(k.planOutline(foot, 0, P, 2), { tone: "faint", dotted: true }));
    const t = [box(foot, 0, FLOOR, "lo", 0.3)];
    t.push(box({ x, y: -15, w: TRAY_W, d: 2, r: 0.4 }, FLOOR, 6, "mid"));
    const walls = [[x, 0], [x + TRAY_W - 2, 0]].sort((a, b) => deeper([a[0], 0, 0], [b[0], 0, 0]));
    t.push(box({ x: walls[0][0], y: -15, w: 2, d: 30, r: 0.4 }, FLOOR, 6, "mid"));
    for (let i = 0; i <= ROWS_PER_PAGE; i++) t.push(L(k.lineOnTop([x + 2 + i * SLOT, -13], [x + 2 + i * SLOT, 13], FLOOR, P), { tone: "faint" }));
    const rows = Array.from({ length: ROWS_PER_PAGE }, (_, i) => p * ROWS_PER_PAGE + i).sort((a, b) => deeper([slotX(a), 0, 0], [slotX(b), 0, 0]));
    for (const r of rows) t.push(`<g data-card="${r}">${card(r)}</g>`);
    t.push(box({ x: walls[1][0], y: -15, w: 2, d: 30, r: 0.4 }, FLOOR, 6, "mid"));
    t.push(box({ x, y: 13, w: TRAY_W, d: 2, r: 0.4 }, FLOOR, 3, "mid"));
    t.push(D([at([x + 3, 14, FLOOR + 3]), at([x + TRAY_W - 3, 14, FLOOR + 3])], { size: 0.4 }));
    out.push(`<g data-tray="${p}">${t.join("")}</g>`);
    out.push(`<g data-null="${p}">${k.faceTextSvg(k.topMatrix([x + TRAY_W / 2, 2], 0, P, "x"), "NULL", { size: 4, tone: "faint", anchor: "middle" })}</g>`);
    out.push(k.faceTextSvg(k.topMatrix([x + 3, 19.4], 0, P, "x"), `apPage[${p}] · octets ${p * PAGE_SIZE}–${(p + 1) * PAGE_SIZE - 1}`, { size: 2.1, tone: "lo" }));
  }
  out.push(`<g data-part="drop">${card(0, true)}</g>`);
  out.push(`<g data-part="probe">${parts.probe}</g><g data-part="probe-dim" style="display:none">${dim.probe}</g>`);
  out.push(rail(P, -14, LEN + 34, RAILS[1]));
  out.push(`<g data-part="front">${parts.front}</g><g data-part="bar">${parts.bar}</g>`);

  const svg = k.figureSvg({
    width: W, height: H,
    label: `Quatre plateaux, un par page de ${PAGE_SIZE} octets, avec ${ROWS_PER_PAGE} cases de ligne chacun. Un portique de lecture, le curseur, glisse au-dessus : sa pointe allumée montre la ligne courante (CURSOR_VALID), éteinte quand il est après la dernière ligne (CURSOR_INVALID). Une insertion fait descendre une nouvelle carte dans la case nRow.`,
    body: out,
  });

  const live = `
(() => {
  ${LOOP_JS}
  const fig = document.getElementById("fig-cursor");
  const stage = fig.querySelector(".iso-stage"), svg = stage.querySelector("svg");
  const P = ${JSON.stringify(P)}, N = ${ROWS_PER_PAGE}, ROW = ${ROW_SIZE}, PAGE = ${PAGE_SIZE}, SLOT = ${SLOT}, PITCH = ${PITCH}, LIMIT = ${LIMIT}, DROP = ${DROP}, SHOWN = ${SHOWN};
  const slotX = (r) => Math.floor(r / N) * PITCH + 2 + (r % N) * SLOT + SLOT / 2;
  const q = (sel) => svg.querySelector(sel);
  const cards = []; svg.querySelectorAll("[data-card]").forEach((g) => cards[+g.dataset.card] = g);
  const trays = [...svg.querySelectorAll("[data-tray]")].sort((a, b) => a.dataset.tray - b.dataset.tray);
  const nulls = [...svg.querySelectorAll("[data-null]")].sort((a, b) => a.dataset.null - b.dataset.null);
  const moving = ["back", "probe", "probe-dim", "front", "bar"].map((n) => q('[data-part="' + n + '"]'));
  const probe = q('[data-part="probe"]'), probeDim = q('[data-part="probe-dim"]'), drop = q('[data-part="drop"]');
  const readout = fig.querySelector("[data-readout]");
  const lines = [...fig.querySelectorAll("[data-l]")];
  const out = fig.querySelector(".stdout"), st = fig.querySelector(".struct");
  const btn = (n) => fig.querySelector('[data-op="' + n + '"]');
  let nRow = 15, iRow = 0, valid = false, x = slotX(0), dz = 0, dropRow = -1, plan = [], clock = 0, touring = !still.matches, idle = 0, printed = [];
  const say = (line, op) => {
    lines.forEach((l, i) => l.toggleAttribute("data-on", i === line));
    const where = valid ? "page " + Math.floor(iRow / N) + " · slot " + (iRow % N) + " · octet " + (Math.floor(iRow / N) * PAGE + (iRow % N) * ROW) + " du fichier" : "aucune ligne sous la pointe";
    readout.textContent = op + " · iRow " + iRow + " · " + (valid ? "CURSOR_VALID" : "CURSOR_INVALID");
    stage.setAttribute("aria-valuetext", readout.textContent + " · " + where);
    st.innerHTML = "<b>BtCursor cur</b>\\n  .db     = db           <i>// nRow = " + nRow + "</i>\\n  .iRow   = " + iRow + "\\n  .eState = " + (valid ? "CURSOR_VALID" : "<em>CURSOR_INVALID</em>") + "\\n<i>// " + where + "</i>";
    probe.style.display = valid ? "" : "none"; probeDim.style.display = valid ? "none" : "";
    btn("next").disabled = !valid; btn("insert").disabled = nRow >= LIMIT;
  };
  const fill = () => {
    cards.forEach((c, r) => c.style.display = r < nRow && r !== dropRow ? "" : "none");
    const pages = Math.ceil(nRow / N);
    trays.forEach((t, p) => t.style.display = p < pages ? "" : "none");
    nulls.forEach((t, p) => t.style.display = p < pages ? "none" : "");
  };
  const print = (r) => { printed.push("(" + (r + 1) + ", user" + (r + 1) + ", person" + (r + 1) + "@example.com)"); printed = printed.slice(-5); out.textContent = printed.join("\\n"); };
  const OPS = {
    cursor: () => { iRow = 0; valid = false; printed = []; out.textContent = ""; say(0, "sqlite3BtreeCursor"); },
    first: () => { iRow = 0; valid = nRow > 0; say(1, "sqlite3BtreeFirst"); },
    eof: () => say(2, "sqlite3BtreeEof → " + (valid ? "0, on continue" : "1, fin")),
    fetch: () => say(3, "sqlite3BtreePayloadFetch · " + ROW + " octets"),
    print: () => { print(iRow); say(4, "print_row"); },
    next: () => { iRow += 1; if (iRow >= nRow) valid = false; say(5, "sqlite3BtreeNext"); },
    wcursor: () => say(7, "sqlite3BtreeCursor"),
    record: () => say(8, "sqlite3VdbeSerialPut → aRecord"),
    insert: () => {
      if (nRow >= LIMIT) return;
      dropRow = nRow; dz = DROP; iRow = nRow; valid = true; nRow += 1; fill();
      drop.innerHTML = cards[dropRow].innerHTML; drop.style.display = "";
      say(9, "sqlite3BtreeInsert · memcpy " + ROW + " octets · nRow += 1");
    },
  };
  const selectPlan = () => {
    const p = ["cursor", "first"];
    for (let r = 0; r < nRow; r++) p.push("eof", "fetch", "print", "next");
    p.push("eof", "wcursor", "record", "insert");
    return p;
  };
  const run = loopOf(stage, (dt) => {
    if (touring) {
      clock += dt;
      const op = plan[0], wait = op === "fetch" || op === "print" ? 0.32 : op === "eof" || op === "next" ? 0.42 : 1.1;
      if (!plan.length) { if (nRow >= LIMIT) { nRow = 15; fill(); } plan = selectPlan(); }
      else if (clock > wait) { clock = 0; OPS[plan.shift()](); }
    }
    const to = slotX(iRow);
    x = ease(x, to, dt, 0.16);
    dz = ease(dz, 0, dt, 0.18);
    const t = translateAlong(P, [x, 0, 0]);
    moving.forEach((m) => m.setAttribute("transform", t));
    if (dropRow >= 0) {
      drop.setAttribute("transform", translateAlong(P, [0, 0, dz]));
      if (dz === 0) { drop.style.display = "none"; const r = dropRow; dropRow = -1; cards[r].style.display = ""; }
    }
    return touring || x !== to || dropRow >= 0;
  });
  const manual = (op) => { touring = false; plan = []; clearTimeout(idle); idle = setTimeout(() => { touring = !still.matches; clock = 0; run(); }, 9000); OPS[op](); run(); };
  fig.querySelectorAll("[data-op]").forEach((b) => b.addEventListener("click", () => manual(b.dataset.op)));
  stage.addEventListener("keydown", (e) => {
    const op = { ArrowRight: "next", Home: "first", Enter: "insert", Insert: "insert" }[e.key];
    if (op) { e.preventDefault(); manual(op); }
  });
  drop.style.display = "none";
  fill(); OPS.cursor(); plan = selectPlan().slice(1);
})();
`;
  let group = "";
  const code = CODE.map(([g, text, op], i) => {
    const head = g !== group ? `<span class="code-h">${g === "select" ? "vdbeExecSelect" : "vdbeExecInsert"}</span>` : "";
    group = g;
    return `${head}<span data-l="${i}">${text}${op ? ` <i>// ${op}</i>` : ""}</span>`;
  }).join("");
  const body = k.plateHtml({
    fig: "Fig 5",
    title: "Le curseur · BtCursor",
    hint: "Boutons ou ← Début · → Next · Entrée Insert",
    readout: "sqlite3BtreeCursor · iRow 0 · CURSOR_INVALID",
    keys: [
      { mark: "lit", label: "Pointe allumée : la ligne sous le curseur, eState = CURSOR_VALID" },
      { mark: "dim", label: "Pointe éteinte : après la dernière ligne, CURSOR_INVALID (end_of_table du tutoriel)" },
      { mark: "dotted", label: "Contour pointillé : page encore NULL dans apPage" },
    ],
    caption: `La figure montre ${SHOWN} pages ; la vraie table en a 100. Le VDBE ne connaît que les six fonctions du curseur : il ne calcule plus jamais de page ni d'offset. Avec un B-tree, seul btree.c changera.`,
    body: `<div class="ctl"><button type="button" data-op="first">sqlite3BtreeFirst</button><button type="button" data-op="next">sqlite3BtreeNext</button><button type="button" data-op="insert">sqlite3BtreeInsert</button></div>
<div class="iso-stage" tabindex="0" role="group" aria-label="Curseur sur les pages">${svg}</div>
<div class="cur-panels"><pre class="code">${code}</pre><div><pre class="struct"></pre><pre class="stdout" aria-live="off"></pre></div></div>`,
  });
  return { html: `<div id="fig-cursor">${body}</div>`, live };
}
