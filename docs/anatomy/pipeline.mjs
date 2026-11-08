// Fig 1: the whole program as a workbench, one station per source file, and a shuttle
// that carries a command from station to station in the order the C code calls them.
import * as k from "../../anatomy/kit/iso-kit.mjs";
import { S, L, D, feetAndPlate, frontRect, rail, LOOP_JS, ROWS_PER_PAGE, ROW_SIZE, PAGE_SIZE, TABLE_MAX_ROWS } from "./parts.mjs";

export const STATIONS = [
  { file: "shell.c", what: "le terminal" },
  { file: "prepare.c", what: "la presse" },
  { file: "vdbe.c", what: "le pupitre" },
  { file: "vdbeaux.c", what: "l'emballeuse" },
  { file: "btree.c", what: "le curseur", planned: true },
  { file: "pager.c", what: "le meuble à pages" },
  { file: "main.c", what: "l'interrupteur" },
  { file: "test.db", what: "le disque" },
];

// [station, function, what happens]. Each list follows the real call order in src/.
const OPEN = [
  [0, "main", "argv[1] = \"test.db\" → sqlite3_open"],
  [6, "sqlite3_open", "ouvre le pager, puis recalcule nRow"],
  [5, "sqlite3PagerOpen", "open(O_RDWR | O_CREAT) · szFile = lseek(SEEK_END) · apPage[0..99] = NULL"],
  [7, "test.db", "rien n'est lu : les pages viendront à la demande"],
  [6, "sqlite3_open", `nRow = (szFile / ${PAGE_SIZE}) × ${ROWS_PER_PAGE} + (szFile % ${PAGE_SIZE}) / ${ROW_SIZE}`],
  [0, "main", "boucle REPL · print_prompt → « sqlite > »"],
];
const INSERT = [
  [0, "one_input_line", "getline → InputBuffer.buffer · le '\\n' final devient '\\0'"],
  [1, "sqlite3_prepare", "strncmp(zSql, \"insert \", 7) → prepareInsert"],
  [1, "prepareInsert", "strtok ×4 · strtol(id) · id < 0 ? · strlen ≤ 32 / ≤ 255 ? → Vdbe.row_to_insert"],
  [2, "sqlite3VdbeExec", "switch (p->type) → vdbeExecInsert"],
  [2, "vdbeExecInsert", `db->nRow ≥ ${TABLE_MAX_ROWS} ? → EXECUTE_TABLE_FULL`],
  [2, "rowSlot", `pgno = nRow / ${ROWS_PER_PAGE} · slot = nRow % ${ROWS_PER_PAGE} · + slot × ${ROW_SIZE}`],
  [5, "sqlite3PagerGet", `apPage[pgno] NULL ? → calloc(${PAGE_SIZE}) + read depuis le fichier`],
  [3, "sqlite3VdbeSerialPut", `memcpy 4 @0 · 33 @4 · 256 @37 → ${ROW_SIZE} octets dans la page`],
  [2, "vdbeExecInsert", "db->nRow += 1"],
  [0, "main", "EXECUTE_SUCCESS → « Executed. »"],
];
const INSERT_CURSOR = [
  INSERT[0], INSERT[1], INSERT[2], INSERT[3],
  [2, "vdbeExecInsert", `nRow ≥ ${TABLE_MAX_ROWS} ? · BtCursor cur et aRecord[296] sur la pile`],
  [4, "sqlite3BtreeCursor", "cur = { db, iRow 0, CURSOR_INVALID }  (OP_OpenWrite)"],
  [3, "sqlite3VdbeSerialPut", "sérialise dans aRecord, pas dans la page  (OP_MakeRecord)"],
  [4, "sqlite3BtreeInsert", "rowSlot(db, nRow) : où va la nouvelle ligne  (OP_Insert)"],
  [5, "sqlite3PagerGet", `apPage[pgno] NULL ? → calloc(${PAGE_SIZE}) + read`],
  [4, "sqlite3BtreeInsert", `memcpy(slot, aRecord, ${ROW_SIZE}) · nRow += 1 · cur sur la nouvelle ligne`],
  [0, "main", "EXECUTE_SUCCESS → « Executed. »"],
];
const SELECT = [
  [0, "one_input_line", "getline → \"select\""],
  [1, "sqlite3_prepare", "strcmp(zSql, \"select\") → STATEMENT_SELECT"],
  [2, "sqlite3VdbeExec", "switch (p->type) → vdbeExecSelect"],
  [2, "vdbeExecSelect", "for (i = 0; i < db->nRow; i++)"],
  [2, "rowSlot", `page i / ${ROWS_PER_PAGE} · slot i % ${ROWS_PER_PAGE}`],
  [5, "sqlite3PagerGet", "la page est en cache, ou lue depuis le fichier"],
  [3, "sqlite3VdbeSerialGet", `${ROW_SIZE} octets → Row local sur la pile`],
  [2, "print_row", "printf(\"(%d, %s, %s)\") · ligne suivante"],
  [0, "main", "fin de la boucle → « Executed. »"],
];
const SELECT_CURSOR = [
  SELECT[0], SELECT[1], SELECT[2],
  [4, "sqlite3BtreeCursor", "cur sur la pile  (OP_OpenRead)"],
  [4, "sqlite3BtreeFirst", "iRow = 0 · CURSOR_VALID si nRow > 0  (OP_Rewind)"],
  [4, "sqlite3BtreeEof", "eState != CURSOR_VALID ? → sortie de la boucle"],
  [4, "sqlite3BtreePayloadFetch", `rowSlot(db, iRow) · *pAmt = ${ROW_SIZE}  (OP_Column)`],
  [5, "sqlite3PagerGet", "la page est en cache, ou lue depuis le fichier"],
  [3, "sqlite3VdbeSerialGet", `${ROW_SIZE} octets → Row local`],
  [2, "print_row", "printf(\"(%d, %s, %s)\")  (OP_ResultRow)"],
  [4, "sqlite3BtreeNext", "iRow += 1 · iRow ≥ nRow → CURSOR_INVALID  (OP_Next)"],
  [0, "main", "Eof → « Executed. »"],
];
const EXIT = [
  [0, "do_meta_command", "strcmp(buffer, \".exit\") → close_input_buffer"],
  [6, "sqlite3_close", `pages pleines : i < nRow / ${ROWS_PER_PAGE}, si apPage[i] est en cache`],
  [5, "sqlite3PagerFlushPage", `lseek(pgno × ${PAGE_SIZE}) · write ${PAGE_SIZE} octets`],
  [6, "sqlite3_close", `page partielle : nRow % ${ROWS_PER_PAGE} lignes`],
  [5, "sqlite3PagerFlushPage", `write (nRow % ${ROWS_PER_PAGE}) × ${ROW_SIZE} octets seulement`],
  [7, "test.db", "taille = pages pleines × 4096 + lignes de la dernière × 293"],
  [6, "sqlite3_close", "close(fd) · free(apPage[*]) · free(pPager) · free(db)"],
];
export const MODES = {
  open: { label: "démarrage", plain: OPEN, cursor: OPEN },
  insert: { label: "insert 1 cstack foo@bar.com", plain: INSERT, cursor: INSERT_CURSOR },
  select: { label: "select", plain: SELECT, cursor: SELECT_CURSOR },
  exit: { label: ".exit", plain: EXIT, cursor: EXIT },
};

export function pipelineFigure() {
  const W = 680, H = 300;
  const SP = 62, N = STATIONS.length;
  const cxOf = (i) => i * SP;
  const PLATE = { x: -38, y: -36, w: (N - 1) * SP + 76, d: 80, r: 6 };
  const RAIL_Y = 30;
  const P = k.fitProjection([...k.boxCorners(PLATE, -12, 0), [cxOf(0), -25, 26], [cxOf(1), -14, 32], [cxOf(5), -25, 30]], W, H, { pad: 16, azimuth: 70 });
  const s = S(P);
  const at = (p) => k.iso(p, P);
  const box = (plan, z, h, tone, bevel = 0.4, extra = {}) => s(k.slabOf(plan, z, h, P, 3, bevel), { tone, ...extra });
  const byDepth = (items) => items.map((it) => ({ ...it, d: k.depthOf(it.at, P) })).sort((a, b) => a.d - b.d).map((it) => it.svg);
  const recess = (d) => `<path class="iso-fill" d="${d}" style="fill:var(--anatomy-shade-0)"/>` + L(d, { tone: "lo" });

  const terminal = (cx) => {
    const out = [box({ x: cx - 15, y: -26, w: 30, d: 14, r: 1.2 }, 0, 25, "mid", 0.6)];
    const fy = -12;
    out.push(recess(frontRect(P, cx - 12, 7, 24, 15, fy)));
    out.push(k.faceTextSvg(k.sideMatrix([cx - 10.6, fy], 19.6, P, "left"), "sqlite >", { size: 2.6, tone: "hi" }));
    out.push(k.faceTextSvg(k.sideMatrix([cx - 10.6, fy], 15.6, P, "left"), "Executed.", { size: 2.6, tone: "mid" }));
    out.push(k.faceTextSvg(k.sideMatrix([cx - 10.6, fy], 11.6, P, "left"), "sqlite > _", { size: 2.6, tone: "lo" }));
    out.push(D([at([cx - 13, fy, 3.4]), at([cx + 13, fy, 3.4])], { size: 0.45 }));
    out.push(L(k.segment([cx - 9, fy, 3.4], [cx + 9, fy, 3.4], P), { tone: "faint" }));
    out.push(box({ x: cx - 17, y: -7, w: 34, d: 12, r: 1 }, 0, 2.4, "lo", 0.4));
    const keys = [];
    for (let r = 0; r < 3; r++) for (let c = 0; c < 8; c++) {
      const x = cx - 15.6 + c * 3.9 + (r === 1 ? 0.9 : 0), y = -5.6 + r * 3.3;
      keys.push({ at: [x, y, 2.4], svg: box({ x, y, w: 3.1, d: 2.6, r: 0.4 }, 2.4, 0.9, "mid", 0) });
    }
    out.push(...byDepth(keys));
    return out.join("");
  };

  const press = (cx) => {
    const out = [box({ x: cx - 18, y: -25, w: 36, d: 30, r: 1.4 }, 0, 4, "mid", 0.5)];
    out.push(L(k.planOutline(k.insetPlan({ x: cx - 18, y: -25, w: 36, d: 30, r: 1.4 }, 3), 4, P, 3), { tone: "faint" }));
    out.push(box({ x: cx - 10, y: -15, w: 20, d: 12, r: 0.6 }, 4, 2, "lo", 0.3));
    let x = cx - 9;
    for (const w of [6, 1.6, 5, 7]) { out.push(box({ x, y: -12, w, d: 6, r: 0.3 }, 6, 1.2, "hi", 0)); x += w + 0.8; }
    const posts = [cx - 14, cx + 14];
    out.push(s(k.cylinder(posts[0], -9, 2, 4, 23, P, 18), { tone: "mid" }));
    out.push(L(k.ring(posts[0], -9, 3, 4, P, 18), { tone: "lo" }));
    out.push(s(k.cylinder(cx, -9, 3, 15, 12, P, 24), { tone: "hi" }));
    out.push(box({ x: cx - 5, y: -13, w: 10, d: 8, r: 0.6 }, 13, 2, "hi", 0.3));
    out.push(s(k.cylinder(posts[1], -9, 2, 4, 23, P, 18), { tone: "mid" }));
    out.push(L(k.ring(posts[1], -9, 3, 4, P, 18), { tone: "lo" }));
    out.push(box({ x: cx - 18, y: -14, w: 36, d: 10, r: 1 }, 27, 5, "mid", 0.5));
    out.push(D([posts[0], posts[1]].map((px) => at([px, -9, 32])), { size: 0.5 }));
    out.push(s(k.cylinder(cx, -9, 2.4, 32, 2.4, P, 20), { tone: "mid" }));
    out.push(L(k.knurl(cx, -9, 2.4, 32, 34.4, 18, P), { tone: "lo" }));
    return out.join("");
  };

  const controller = (cx) => {
    const plan = { x: cx - 18, y: -25, w: 36, d: 30, r: 1.4 };
    const out = [box(plan, 0, 14, "mid", 0.6)];
    out.push(L(k.planOutline(k.insetPlan(plan, 3), 14, P, 3), { tone: "faint" }));
    out.push(D(k.corners(plan, 5.5).map(([x, y]) => at([x, y, 14])), { size: 0.45 }));
    out.push(s(k.cylinder(cx - 5, -10, 7.4, 14, 1.4, P, 40), { tone: "lo" }));
    out.push(s(k.cylinder(cx - 5, -10, 6, 15.4, 0.8, P, 40), { tone: "hi" }));
    const t = k.radialTicks(cx - 5, -10, 5.6, 24, 6, 16.2, [0.8, 1.6], P);
    out.push(L(t.minor, { tone: "lo" }), L(t.major, { tone: "mid" }));
    out.push(L(k.lineOnTop([cx - 5, -10], [cx - 5 + 3.8, -10 - 2.6], 16.2, P), { tone: "lit" }));
    out.push(D([at([cx - 5, -10, 16.2])], { size: 0.7, tone: "hi" }));
    for (const y of [-19, -11, -3]) {
      out.push(L(k.ring(cx + 9, y, 2.4, 14, P, 16), { tone: "lo" }));
      out.push(s(k.cylinder(cx + 9, y, 1.5, 14, 2.6, P, 14), { tone: "mid" }));
    }
    for (const [x, tone] of [[cx - 12, "hi"], [cx - 8, "lo"], [cx - 4, "lo"]]) out.push(D([at([x, 5, 9])], { size: 0.8, tone }));
    out.push(L(k.segment([cx + 2, 5, 9], [cx + 14, 5, 9], P), { tone: "faint" }));
    out.push(L(k.segment([cx + 2, 5, 6.5], [cx + 14, 5, 6.5], P), { tone: "faint" }));
    return out.join("");
  };

  const packer = (cx) => {
    const plan = { x: cx - 18, y: -23, w: 36, d: 27, r: 1.4 };
    const out = [box(plan, 0, 3, "mid", 0.5)];
    out.push(s(k.cylinder(cx - 16, -9, 1.4, 3, 12, P, 14), { tone: "mid" }));
    out.push(box({ x: cx - 15, y: -16, w: 30, d: 14, r: 0.8 }, 3, 1.6, "lo", 0.3));
    let x = cx - 14;
    // id, username, email at a common scale (id and username widened so they stay visible)
    for (const w of [1.8, 3.6, 22.4]) {
      out.push(box({ x, y: -14, w, d: 10, r: 0.3 }, 4.6, 4, "hi", w > 6 ? 0.3 : 0));
      if (w > 6) out.push(L(k.topTicks(x + 2, x + w - 2, 2, 4, -14, 8.6, [1.2, 2.2], P).minor, { tone: "faint" }));
      x += w + 0.1;
    }
    out.push(s(k.cylinder(cx + 16, -9, 1.4, 3, 12, P, 14), { tone: "mid" }));
    out.push(box({ x: cx - 18, y: -11, w: 36, d: 4, r: 0.8 }, 15, 2.6, "mid", 0.4));
    out.push(D([at([cx - 16, -9, 17.6]), at([cx + 16, -9, 17.6])], { size: 0.45 }));
    out.push(L(k.segment([cx - 12, 4, 1.5], [cx + 12, 4, 1.5], P), { tone: "faint" }));
    return out.join("");
  };

  const cursor = (cx) => {
    const plan = { x: cx - 19, y: -25, w: 38, d: 30, r: 1.4 };
    const out = [box(plan, 0, 3, "lo", 0.4)];
    out.push(box({ x: cx - 19, y: -25, w: 38, d: 3, r: 0.6 }, 3, 7, "mid", 0.3));
    out.push(box({ x: cx - 4, y: -26, w: 8, d: 5, r: 0.8 }, 10, 4, "mid", 0.3));
    out.push(box({ x: cx - 1.5, y: -22, w: 3, d: 10, r: 0.5 }, 12, 2, "mid", 0));
    for (let i = 0; i < 5; i++) out.push(box({ x: cx - 16.5 + i * 6.8, y: -18, w: 5.8, d: 16, r: 0.4 }, 3, 3.4, i === 2 ? "hi" : "mid", 0.2, i === 2 ? { lit: true } : {}));
    out.push(s(k.cylinder(cx + 0.4, -13, 0.8, 6.4, 5.6, P, 12), { tone: "hi", lit: true, crease: "none" }));
    out.push(L(k.segment([cx - 18, 4, 1.5], [cx + 18, 4, 1.5], P), { tone: "faint" }));
    return out.join("");
  };

  const cabinet = (cx) => {
    const plan = { x: cx - 17, y: -26, w: 34, d: 28, r: 1.2 };
    const out = [box(plan, 0, 29, "mid", 0.6)];
    out.push(L(k.planOutline(k.insetPlan(plan, 2.6), 29, P, 3), { tone: "faint" }));
    const fy = 2;
    for (let r = 0; r < 4; r++) for (let c = 0; c < 3; c++) {
      const x0 = cx - 14.5 + c * 10, z0 = 3 + r * 6.4;
      out.push(recess(frontRect(P, x0, z0, 9, 5.4, fy)));
      const full = !(r === 3 && c > 0);
      if (full) {
        out.push(L(frontRect(P, x0 + 0.6, z0 + 0.6, 7.8, 4.2, fy), { tone: r === 0 && c === 0 ? "hi" : "mid" }));
        out.push(D([at([x0 + 4.5, fy, z0 + 2.7])], { size: 0.5, tone: "hi" }));
      }
    }
    return out.join("");
  };

  const power = (cx) => {
    const plan = { x: cx - 15, y: -21, w: 30, d: 23, r: 1.2 };
    const out = [box(plan, 0, 11, "mid", 0.5)];
    out.push(L(k.planOutline(k.insetPlan(plan, 2.6), 11, P, 3), { tone: "faint" }));
    out.push(s(k.cylinder(cx - 4, -10, 6.4, 11, 3.2, P, 40), { tone: "mid" }));
    out.push(L(k.knurl(cx - 4, -10, 6.4, 11, 14.2, 30, P), { tone: "lo" }));
    out.push(s(k.cylinder(cx - 4, -10, 4.2, 14.2, 1, P, 32), { tone: "hi" }));
    out.push(L(k.lineOnTop([cx - 4, -10], [cx - 4 + 3.4, -10 + 2], 15.2, P), { tone: "lit" }));
    out.push(L(k.ring(cx + 8, -15, 2.6, 11, P, 18), { tone: "lo" }));
    out.push(s(k.cylinder(cx + 8, -15, 1.6, 11, 1.6, P, 14), { tone: "hi" }));
    out.push(D([at([cx + 6, 2, 7]), at([cx + 10, 2, 7])], { size: 0.8, tone: "hi" }));
    out.push(L(k.segment([cx - 12, 2, 4], [cx + 12, 2, 4], P), { tone: "faint" }));
    return out.join("");
  };

  const disk = (cx) => {
    const plan = { x: cx - 19, y: -25, w: 38, d: 30, r: 1.6 };
    const out = [box(plan, 0, 4, "mid", 0.5)];
    out.push(D(k.corners(plan, 3.5).map(([x, y]) => at([x, y, 4])), { size: 0.45 }));
    const sx = cx - 3, sy = -10;
    for (let i = 0; i < 4; i++) {
      const z = 5 + i * 3.4;
      out.push(s(k.cylinder(sx, sy, 3, z - 1, 1, P, 20), { tone: "lo" }));
      out.push(s(k.cylinder(sx, sy, 13, z, 1, P, 72, 0.3), { tone: "hi" }));
      out.push(L(k.ring(sx, sy, 9.5, z + 1, P, 56), { tone: "faint" }));
    }
    out.push(s(k.cylinder(sx, sy, 2.4, 18.6, 1.6, P, 20), { tone: "mid" }));
    out.push(s(k.cylinder(cx + 14, -20, 2.6, 4, 16, P, 20), { tone: "mid" }));
    out.push(box({ x: cx + 1, y: -21, w: 13, d: 2, r: 0.6 }, 18.6, 1, "mid", 0));
    out.push(D([at([cx + 1.6, -20, 19.6])], { size: 0.6, tone: "hi" }));
    return out.join("");
  };

  const DRAW = [terminal, press, controller, packer, cursor, cabinet, power, disk];
  const out = [feetAndPlate(P, PLATE, 8, 4, 20)];
  out.push(k.faceTextSvg(k.sideMatrix([PLATE.x + 14, PLATE.y + PLATE.d], -2.2, P, "left"), "SRC/ · UN POSTE PAR FICHIER, DANS L'ORDRE DES APPELS", { size: 2.3, tone: "lo" }));
  const order = STATIONS.map((st, i) => i).sort((a, b) => k.depthOf([cxOf(a), -10, 0], P) - k.depthOf([cxOf(b), -10, 0], P));
  for (const i of order) {
    const st = STATIONS[i];
    out.push(`<g data-station="${i}"${st.planned ? " data-planned" : ""}>${DRAW[i](cxOf(i))}</g>`);
  }
  for (let i = 0; i < N; i++) {
    out.push(`<g data-label="${i}">${k.faceTextSvg(k.topMatrix([cxOf(i), 12.5], 0, P, "x"), STATIONS[i].file, { size: 4.2, tone: "mid", anchor: "middle" })}</g>`);
  }
  out.push(rail(P, PLATE.x + 8, PLATE.w - 16, RAIL_Y));
  const shuttle = [
    box({ x: -6, y: RAIL_Y - 1.5, w: 12, d: 8, r: 1.2 }, 3, 3, "mid", 0.4),
    box({ x: -4.5, y: RAIL_Y - 0.4, w: 9, d: 5.8, r: 0.5 }, 6, 1.4, "hi", 0.3, { lit: true }),
    L(k.lineOnTop([-3, RAIL_Y + 1], [3, RAIL_Y + 1], 7.4, P), { tone: "mid", free: true }),
    L(k.lineOnTop([-3, RAIL_Y + 2.6], [1.5, RAIL_Y + 2.6], 7.4, P), { tone: "lo", free: true }),
    D([at([-4.5, RAIL_Y + 6, 4.5]), at([4.5, RAIL_Y + 6, 4.5])], { size: 0.4 }),
  ].join("");
  out.push(`<g data-part="shuttle">${shuttle}</g>`);

  const svg = k.figureSvg({
    width: W, height: H,
    label: "Un établi avec huit postes, un par fichier : terminal (shell.c), presse (prepare.c), pupitre (vdbe.c), emballeuse (vdbeaux.c), curseur (btree.c, prévu), meuble à pages (pager.c), interrupteur (main.c) et disque (test.db). Une navette sur un rail passe de poste en poste dans l'ordre des appels de fonctions.",
    body: out,
  });

  const modes = Object.fromEntries(Object.entries(MODES).map(([key, m]) => [key, { plain: m.plain, cursor: m.cursor }]));
  const live = `
(() => {
  ${LOOP_JS}
  const fig = document.getElementById("fig-pipeline");
  const stage = fig.querySelector(".iso-stage"), svg = stage.querySelector("svg");
  const shuttle = svg.querySelector('[data-part="shuttle"]');
  const labels = [...svg.querySelectorAll("[data-label] text")];
  const planned = svg.querySelector("[data-planned]");
  const list = fig.querySelector(".steps"), readout = fig.querySelector("[data-readout]");
  const modeButtons = [...fig.querySelectorAll("[data-mode]")], cursorBox = fig.querySelector("[data-cursor]");
  const P = ${JSON.stringify(P)}, SP = ${SP}, FILES = ${JSON.stringify(STATIONS.map((st) => st.file))};
  const MODES = ${JSON.stringify(modes)}, ORDER = ${JSON.stringify(Object.keys(MODES))};
  let mode = "insert", withCursor = false, step = 0, x = SP * 0, clock = 0, touring = !still.matches, idle = 0;
  const steps = () => MODES[mode][withCursor ? "cursor" : "plain"];
  const render = () => {
    const s = steps();
    list.innerHTML = s.map(([st, fn, text], i) => '<li data-i="' + i + '"><code>' + FILES[st] + '</code> <b>' + fn + '</b><span>' + text.replace(/</g, "&lt;") + '</span></li>').join("");
    modeButtons.forEach((b) => b.setAttribute("aria-pressed", b.dataset.mode === mode));
    planned.style.opacity = withCursor ? "" : "0.28";
    show(0);
  };
  const show = (i) => {
    const s = steps(); step = Math.max(0, Math.min(s.length - 1, i));
    const [st, fn, text] = s[step];
    [...list.children].forEach((li, j) => li.toggleAttribute("data-on", j === step));
    labels.forEach((t, j) => t.setAttribute("data-tone", j === st ? "lit" : "mid"));
    const msg = FILES[st] + " · " + fn + " · " + (step + 1) + "/" + s.length;
    readout.textContent = msg; stage.setAttribute("aria-valuetext", msg + " · " + text);
  };
  const run = loopOf(stage, (dt) => {
    if (touring) {
      clock += dt;
      if (clock > 1.7) {
        clock = 0;
        if (step + 1 < steps().length) show(step + 1);
        else { const next = ORDER[(ORDER.indexOf(mode) + 1) % ORDER.length]; if (next === "open") withCursor = !withCursor; cursorBox.checked = withCursor; mode = next; render(); }
      }
    }
    const to = steps()[step][0] * SP;
    x = ease(x, to, dt, 0.28);
    shuttle.setAttribute("transform", translateAlong(P, [x, 0, 0]));
    return touring || x !== to;
  });
  const pause = () => { touring = false; clearTimeout(idle); idle = setTimeout(() => { touring = !still.matches; clock = 0; run(); }, 8000); run(); };
  modeButtons.forEach((b) => b.addEventListener("click", () => { mode = b.dataset.mode; render(); pause(); }));
  cursorBox.addEventListener("change", () => { withCursor = cursorBox.checked; render(); pause(); });
  list.addEventListener("click", (e) => { const li = e.target.closest("li"); if (li) { show(+li.dataset.i); pause(); } });
  stage.addEventListener("keydown", (e) => {
    if (e.key === "ArrowRight" || e.key === "ArrowDown") { e.preventDefault(); show(step + 1); pause(); }
    if (e.key === "ArrowLeft" || e.key === "ArrowUp") { e.preventDefault(); show(step - 1); pause(); }
  });
  render();
})();
`;
  const controls = `<div class="ctl">${Object.entries(MODES).map(([key, m]) => `<button type="button" data-mode="${key}" aria-pressed="${key === "insert"}">${m.label}</button>`).join("")}<label><input type="checkbox" data-cursor> avec le curseur <small>(prévu, docs/cursor.md)</small></label></div>`;
  const body = k.plateHtml({
    fig: "Fig 1",
    title: "Le trajet d'une commande",
    hint: "Choisissez une commande · ← → étape par étape",
    readout: "shell.c · one_input_line",
    keys: [
      { mark: "lit", label: "La navette : la commande, là où le code se trouve" },
      { mark: "raised", label: "Un poste = un fichier de src/" },
      { mark: "dim", label: "btree.c est grisé tant que le curseur n'est pas dans le code" },
    ],
    caption: "Chaque étape est un appel de fonction réel, dans l'ordre du code. Cochez « avec le curseur » pour voir le trajet après docs/cursor.md : le VDBE ne parle plus au pager, il passe par btree.c.",
    body: `${controls}<div class="iso-stage" tabindex="0" role="group" aria-label="Trajet d'une commande dans les fichiers">${svg}</div><ol class="steps"></ol>`,
  });
  return { html: `<div id="fig-pipeline">${body}</div>`, live };
}
