// The flat, clickable parts of the page: call graph, one card per file, struct layouts
// and the persistence calculator. Function names are checked against src/ at build time.
import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { ROWS_PER_PAGE, ROW_SIZE, PAGE_SIZE, PAGE_USED, TABLE_MAX_ROWS, SIZEOF, nf } from "./parts.mjs";

// name: [file, signature, what it does, SQLite counterpart]
const FN = {
  main: ["shell.c", "int main(int argc, char *argv[])", "Ouvre la base passée en argument, puis boucle : prompt, lecture, prepare, exec.", "main() de shell.c (shell.c.in)"],
  print_prompt: ["shell.c", "static void print_prompt()", "Affiche « sqlite > ».", "le prompt de shell.c"],
  one_input_line: ["shell.c", "static bool one_input_line(InputBuffer *input_buffer)", "getline sur stdin ; remplace le '\\n' final par '\\0'. Renvoie false en fin d'entrée (Ctrl-D).", "one_input_line() de shell.c, même nom"],
  do_meta_command: ["shell.c", "static MetaCommandResult do_meta_command(InputBuffer *input_buffer, sqlite3 *db)", "Commandes qui commencent par un point. Seule .exit existe : ferme proprement et quitte.", "do_meta_command() de shell.c, même nom"],
  new_input_buffer: ["shell.c", "static InputBuffer *new_input_buffer()", "malloc d'un InputBuffer vide (buffer NULL, getline l'allouera).", "—"],
  close_input_buffer: ["shell.c", "static void close_input_buffer(InputBuffer *input_buffer)", "free du texte lu puis du struct.", "—"],
  sqlite3_prepare: ["prepare.c", "PrepareResult sqlite3_prepare(char *zSql, Vdbe *p)", "Reconnaît le mot-clé : « insert » part vers prepareInsert, « select » remplit juste p->type.", "sqlite3_prepare_v2 → sqlite3Prepare (prepare.c) → parser"],
  prepareInsert: ["prepare.c", "static PrepareResult prepareInsert(char *zSql, Vdbe *p)", "strtok en 4 morceaux, strtol pour l'id, vérifie les longueurs, strcpy dans p->row_to_insert.", "parse.y + sqlite3Insert (insert.c) qui génère le bytecode"],
  sqlite3VdbeExec: ["vdbe.c", "ExecuteResult sqlite3VdbeExec(Vdbe *p, sqlite3 *db)", "Exécute la requête préparée : un switch sur p->type.", "sqlite3VdbeExec (vdbe.c), la grande boucle d'opcodes"],
  vdbeExecInsert: ["vdbe.c", "static ExecuteResult vdbeExecInsert(Vdbe *p, sqlite3 *db)", `Refuse au-delà de ${TABLE_MAX_ROWS} lignes, sérialise la ligne dans son slot, incrémente nRow.`, "les opcodes OP_MakeRecord + OP_Insert"],
  vdbeExecSelect: ["vdbe.c", "static ExecuteResult vdbeExecSelect(Vdbe *p, sqlite3 *db)", "Balaye les lignes 0 à nRow − 1, désérialise et affiche chacune.", "OP_Rewind, OP_Column, OP_ResultRow, OP_Next"],
  rowSlot: ["vdbe.c", "static void *rowSlot(sqlite3 *db, u32 iRow)", `Adresse de la ligne iRow : page iRow / ${ROWS_PER_PAGE}, puis + (iRow % ${ROWS_PER_PAGE}) × ${ROW_SIZE}.`, "findCell() dans btree.c (une cellule dans une page)"],
  print_row: ["vdbe.c", "static void print_row(Row *row)", "printf(\"(%d, %s, %s)\\n\").", "le callback d'affichage du shell"],
  sqlite3VdbeSerialPut: ["vdbeaux.c", "void sqlite3VdbeSerialPut(Row *pSrc, void *pDest)", `Trois memcpy : id @0, username @4, email @37. ${ROW_SIZE} octets écrits.`, "sqlite3VdbeSerialPut (vdbeaux.c), même nom"],
  sqlite3VdbeSerialGet: ["vdbeaux.c", "void sqlite3VdbeSerialGet(void *pSrc, Row *pDest)", `L'inverse : ${ROW_SIZE} octets de la page vers un Row.`, "sqlite3VdbeSerialGet (vdbeaux.c), même nom"],
  sqlite3_open: ["main.c", "sqlite3 *sqlite3_open(const char *zFilename)", `Ouvre le pager et déduit nRow de la taille du fichier.`, "sqlite3_open → openDatabase (main.c)"],
  sqlite3_close: ["main.c", "void sqlite3_close(sqlite3 *db)", "Écrit les pages en cache sur disque (pleines, puis la partielle), ferme le fichier, libère tout.", "sqlite3_close (main.c) ; l'écriture se fait au commit dans SQLite"],
  sqlite3PagerOpen: ["pager.c", "Pager *sqlite3PagerOpen(const char *zFilename)", "open(O_RDWR | O_CREAT), mesure la taille avec lseek(SEEK_END), cache vide (100 × NULL).", "sqlite3PagerOpen (pager.c), même nom"],
  sqlite3PagerGet: ["pager.c", "void *sqlite3PagerGet(Pager *pPager, Pgno pgno)", `Renvoie la page pgno. Absente du cache : calloc(${PAGE_SIZE}) et, si elle existe dans le fichier, read.`, "sqlite3PagerGet (pager.c), même nom"],
  sqlite3PagerFlushPage: ["pager.c", "void sqlite3PagerFlushPage(Pager *pPager, Pgno pgno, u32 nByte)", "lseek à pgno × 4096 puis write de nByte octets.", "pager_write_pagelist (pager.c), au commit"],
  sqlite3BtreeCursor: ["btree.c", "void sqlite3BtreeCursor(sqlite3 *db, BtCursor *pCur)", "Initialise un curseur fourni par l'appelant : iRow 0, CURSOR_INVALID.", "sqlite3BtreeCursor (btree.c)"],
  sqlite3BtreeFirst: ["btree.c", "void sqlite3BtreeFirst(BtCursor *pCur)", "Se place sur la ligne 0 ; CURSOR_VALID si la table n'est pas vide.", "sqlite3BtreeFirst, appelée par OP_Rewind"],
  sqlite3BtreeNext: ["btree.c", "void sqlite3BtreeNext(BtCursor *pCur)", "iRow += 1 ; au-delà de nRow, CURSOR_INVALID.", "sqlite3BtreeNext, appelée par OP_Next"],
  sqlite3BtreeEof: ["btree.c", "int sqlite3BtreeEof(BtCursor *pCur)", "eState != CURSOR_VALID.", "sqlite3BtreeEof"],
  sqlite3BtreePayloadFetch: ["btree.c", "void *sqlite3BtreePayloadFetch(BtCursor *pCur, u32 *pAmt)", `Pointeur vers la ligne courante, *pAmt = ${ROW_SIZE}.`, "sqlite3BtreePayloadFetch, appelée par OP_Column"],
  sqlite3BtreeInsert: ["btree.c", "void sqlite3BtreeInsert(BtCursor *pCur, const void *pData, u32 nData)", "Copie l'enregistrement à la fin, nRow += 1, curseur sur la nouvelle ligne.", "sqlite3BtreeInsert, appelée par OP_Insert"],
};

const LANES = {
  plain: [
    ["shell.c", ["main", "print_prompt", "one_input_line", "do_meta_command", "new_input_buffer", "close_input_buffer"]],
    ["prepare.c", ["sqlite3_prepare", "prepareInsert"]],
    ["vdbe.c", ["sqlite3VdbeExec", "vdbeExecInsert", "vdbeExecSelect", "rowSlot", "print_row"]],
    ["vdbeaux.c", ["sqlite3VdbeSerialPut", "sqlite3VdbeSerialGet"]],
    ["main.c", ["sqlite3_open", "sqlite3_close"]],
    ["pager.c", ["sqlite3PagerOpen", "sqlite3PagerGet", "sqlite3PagerFlushPage"]],
  ],
  cursor: [
    ["shell.c", ["main", "print_prompt", "one_input_line", "do_meta_command", "new_input_buffer", "close_input_buffer"]],
    ["prepare.c", ["sqlite3_prepare", "prepareInsert"]],
    ["vdbe.c", ["sqlite3VdbeExec", "vdbeExecInsert", "vdbeExecSelect", "print_row"]],
    ["vdbeaux.c", ["sqlite3VdbeSerialPut", "sqlite3VdbeSerialGet"]],
    ["btree.c", ["sqlite3BtreeCursor", "sqlite3BtreeInsert", "sqlite3BtreeFirst", "sqlite3BtreeEof", "sqlite3BtreePayloadFetch", "sqlite3BtreeNext", "rowSlot"]],
    ["main.c", ["sqlite3_open", "sqlite3_close"]],
    ["pager.c", ["sqlite3PagerOpen", "sqlite3PagerGet", "sqlite3PagerFlushPage"]],
  ],
};
const SHELL_CALLS = [["main", "new_input_buffer"], ["main", "sqlite3_open"], ["main", "print_prompt"], ["main", "one_input_line"], ["main", "do_meta_command"], ["main", "sqlite3_prepare"], ["main", "sqlite3VdbeExec"], ["main", "close_input_buffer"], ["main", "sqlite3_close"], ["do_meta_command", "close_input_buffer"], ["do_meta_command", "sqlite3_close"], ["sqlite3_prepare", "prepareInsert"], ["sqlite3VdbeExec", "vdbeExecInsert"], ["sqlite3VdbeExec", "vdbeExecSelect"], ["sqlite3_open", "sqlite3PagerOpen"], ["sqlite3_close", "sqlite3PagerFlushPage"], ["rowSlot", "sqlite3PagerGet"]];
const EDGES = {
  plain: [...SHELL_CALLS, ["vdbeExecInsert", "rowSlot"], ["vdbeExecInsert", "sqlite3VdbeSerialPut"], ["vdbeExecSelect", "rowSlot"], ["vdbeExecSelect", "sqlite3VdbeSerialGet"], ["vdbeExecSelect", "print_row"]],
  cursor: [...SHELL_CALLS, ["vdbeExecInsert", "sqlite3BtreeCursor"], ["vdbeExecInsert", "sqlite3VdbeSerialPut"], ["vdbeExecInsert", "sqlite3BtreeInsert"], ["vdbeExecSelect", "sqlite3BtreeCursor"], ["vdbeExecSelect", "sqlite3BtreeFirst"], ["vdbeExecSelect", "sqlite3BtreeEof"], ["vdbeExecSelect", "sqlite3BtreePayloadFetch"], ["vdbeExecSelect", "sqlite3BtreeNext"], ["vdbeExecSelect", "sqlite3VdbeSerialGet"], ["vdbeExecSelect", "print_row"], ["sqlite3BtreeInsert", "rowSlot"], ["sqlite3BtreePayloadFetch", "rowSlot"]],
};

export function checkAgainstSource(src) {
  const missing = [];
  for (const [name, [file]] of Object.entries(FN)) {
    if (file === "btree.c") continue;
    const text = readFileSync(join(src, file), "utf8");
    if (!new RegExp(`\\b${name}\\s*\\(`).test(text)) missing.push(`${name} in ${file}`);
  }
  for (const [a, b] of EDGES.plain) {
    const body = readFileSync(join(src, FN[a][0]), "utf8");
    if (!body.includes(`${b}(`)) missing.push(`call ${a} → ${b}`);
  }
  if (missing.length) throw new Error("anatomy out of date with src/: " + missing.join(", "));
}

function graphSvg(variant) {
  const W = 720, LABEL = 84, GAP = 8, ROWH = 30, PAD = 14, CH = 6.1;
  const pills = {}, lanes = [];
  let y = PAD;
  for (const [file, names] of LANES[variant]) {
    let x = LABEL, rows = 1;
    const top = y;
    for (const name of names) {
      const w = name.length * CH + 18;
      if (x + w > W - 8) { x = LABEL; y += ROWH; rows++; }
      pills[name] = { x, y: y + 5, w, h: 20, file };
      x += w + GAP;
    }
    y += ROWH + 22;
    lanes.push({ file, top, h: rows * ROWH + 6 });
  }
  const H = y - 8;
  const edge = ([a, b]) => {
    const p = pills[a], q = pills[b];
    const x1 = p.x + p.w / 2, x2 = q.x + q.w / 2;
    if (Math.abs(p.y - q.y) < 1) {
      const y0 = p.y + p.h, dip = 14 + Math.abs(x2 - x1) * 0.06;
      return `M${x1} ${y0}C${x1} ${y0 + dip} ${x2} ${y0 + dip} ${x2} ${y0}`;
    }
    const down = q.y > p.y;
    const y1 = down ? p.y + p.h : p.y, y2 = down ? q.y : q.y + q.h;
    const m = (y2 - y1) * 0.5;
    return `M${x1} ${y1}C${x1} ${y1 + m} ${x2} ${y2 - m} ${x2} ${y2}`;
  };
  const out = [`<svg class="cg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Graphe des appels entre fonctions, une bande par fichier">`];
  out.push(`<defs><marker id="cg-arrow-${variant}" viewBox="0 0 6 6" refX="5" refY="3" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0L6 3L0 6z" class="cg-tip"/></marker></defs>`);
  for (const l of lanes) {
    out.push(`<rect class="cg-lane${l.file === "btree.c" ? " cg-planned" : ""}" x="2" y="${l.top}" width="${W - 4}" height="${l.h}" rx="3"/>`);
    out.push(`<text class="cg-file" x="12" y="${l.top + 20}">${l.file}</text>`);
  }
  for (const e of EDGES[variant]) out.push(`<path class="cg-edge" data-from="${e[0]}" data-to="${e[1]}" d="${edge(e)}" marker-end="url(#cg-arrow-${variant})"/>`);
  for (const [name, p] of Object.entries(pills)) {
    const isStatic = FN[name][1].startsWith("static");
    out.push(`<g class="cg-fn" data-fn="${name}" tabindex="0"${isStatic ? " data-static" : ""}><rect x="${p.x}" y="${p.y}" width="${p.w}" height="${p.h}" rx="10"/><text x="${p.x + p.w / 2}" y="${p.y + 14}">${name}</text></g>`);
  }
  out.push("</svg>");
  return out.join("");
}

export function callGraph() {
  const info = Object.fromEntries(Object.entries(FN).map(([n, [file, sig, what, sqlite]]) => [n, { file, sig, what, sqlite }]));
  const html = `<div id="cg">
<div class="ctl"><button type="button" data-variant="plain" aria-pressed="true">aujourd'hui</button><button type="button" data-variant="cursor" aria-pressed="false">avec le curseur (prévu)</button></div>
<div class="cg-wrap" data-show="plain">${graphSvg("plain")}</div>
<div class="cg-wrap" data-show="cursor" hidden>${graphSvg("cursor")}</div>
<div class="cg-info" aria-live="polite"><p>Survolez ou touchez une fonction : ses appels s'allument, et sa fiche s'affiche ici.</p></div>
<div class="swatches"><span><i class="sw-pub"></i>fonction publique (dans un .h)</span><span><i class="sw-static"></i>static (visible seulement dans son fichier)</span><span><i class="sw-plan"></i>bande prévue (docs/cursor.md)</span></div>
</div>`;
  const live = `
(() => {
  const root = document.getElementById("cg"), INFO = ${JSON.stringify(info)}, EDGES = ${JSON.stringify(EDGES)};
  const box = root.querySelector(".cg-info");
  let variant = "plain";
  const esc = (t) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;");
  const focus = (name) => {
    const wrap = root.querySelector('[data-show="' + variant + '"]');
    wrap.classList.toggle("cg-focus", !!name);
    wrap.querySelectorAll(".cg-edge").forEach((e) => e.toggleAttribute("data-on", e.dataset.from === name || e.dataset.to === name));
    wrap.querySelectorAll(".cg-fn").forEach((g) => {
      const n = g.dataset.fn, near = n === name || EDGES[variant].some(([a, b]) => (a === name && b === n) || (b === name && a === n));
      g.toggleAttribute("data-on", n === name); g.toggleAttribute("data-near", near && n !== name);
    });
    if (!name) return;
    const f = INFO[name];
    const calls = EDGES[variant].filter(([a]) => a === name).map(([, b]) => b);
    const by = EDGES[variant].filter(([, b]) => b === name).map(([a]) => a);
    box.innerHTML = '<p class="cg-sig"><code>' + esc(f.sig) + '</code></p><p>' + esc(f.what) + '</p>' +
      '<dl><dt>Fichier</dt><dd><code>' + (name === "rowSlot" && variant === "cursor" ? "btree.c" : f.file) + '</code></dd>' +
      '<dt>Appelle</dt><dd>' + (calls.length ? calls.map((c) => "<code>" + c + "</code>").join(", ") : "—") + '</dd>' +
      '<dt>Appelée par</dt><dd>' + (by.length ? by.map((c) => "<code>" + c + "</code>").join(", ") : "le système (point d'entrée)") + '</dd>' +
      '<dt>Dans SQLite</dt><dd>' + esc(f.sqlite) + '</dd></dl>';
  };
  root.addEventListener("pointerover", (e) => { const g = e.target.closest(".cg-fn"); if (g) focus(g.dataset.fn); });
  root.addEventListener("focusin", (e) => { const g = e.target.closest(".cg-fn"); if (g) focus(g.dataset.fn); });
  root.querySelectorAll("[data-variant]").forEach((b) => b.addEventListener("click", () => {
    variant = b.dataset.variant;
    root.querySelectorAll("[data-variant]").forEach((x) => x.setAttribute("aria-pressed", x === b));
    root.querySelectorAll("[data-show]").forEach((w) => w.hidden = w.dataset.show !== variant);
    focus(null);
  }));
  focus("main");
})();
`;
  return { html, live };
}

// One card per file: what it is for, what it owns, and its SQLite twin.
const CARDS = [
  { file: "shell.c", role: "Le REPL. Lit une ligne, l'envoie à prepare puis à exec, affiche le résultat.", owns: "InputBuffer, MetaCommandResult", sqlite: "src/shell.c.in" },
  { file: "prepare.c", role: "Transforme le texte en requête préparée (Vdbe) : mot-clé, découpage, vérifications.", owns: "—", sqlite: "src/prepare.c + parse.y + insert.c / select.c" },
  { file: "vdbe.c", role: "Exécute la requête préparée. Aujourd'hui il sait aussi où sont les lignes (rowSlot).", owns: "—", sqlite: "src/vdbe.c" },
  { file: "vdbeaux.c", role: "Le format d'une ligne sur la page : sérialiser, désérialiser.", owns: "—", sqlite: "src/vdbeaux.c" },
  { file: "btree.c", role: "Le curseur : la seule partie qui sait comment la table est rangée. rowSlot y déménage depuis vdbe.c.", owns: "BtCursor, CURSOR_VALID / CURSOR_INVALID", sqlite: "src/btree.c", planned: true, statics: ["rowSlot"] },
  { file: "pager.c", role: "Le cache de pages et l'accès au fichier : open, lseek, read, write.", owns: "Pager, Pgno", sqlite: "src/pager.c" },
  { file: "main.c", role: "L'API publique : ouvrir et fermer une connexion, écrire les pages à la fermeture.", owns: "sqlite3 (la connexion)", sqlite: "src/main.c" },
  { file: "sqliteInt.h", role: "Le header interne : types, constantes de taille, Row, Vdbe, struct sqlite3. Inclus par tous les .c.", owns: "u32, Row, Vdbe, ROW_SIZE…", sqlite: "src/sqliteInt.h" },
  { file: "sqlite3.h", role: "Le header public : ce qu'un programme qui utilise la base a le droit de voir.", owns: "PrepareResult, ExecuteResult, sqlite3_open/close", sqlite: "src/sqlite.h.in" },
];

export function fileCards(src) {
  const fns = (file) => Object.entries(FN).filter(([, v]) => v[0] === file).map(([n, v]) => ({ n, isStatic: v[1].startsWith("static") }));
  return `<div class="cards">${CARDS.map((c) => {
    const path = join(src, c.file);
    const lines = existsSync(path) ? readFileSync(path, "utf8").split("\n").length - 1 : null;
    const list = fns(c.file);
    const pub = list.filter((f) => !f.isStatic).map((f) => `<code>${f.n}</code>`).join(" ");
    const priv = [...list.filter((f) => f.isStatic).map((f) => f.n), ...(c.statics || [])].map((n) => `<code>${n}</code>`).join(" ");
    const meter = lines ? `<span class="meter"><i style="width:${Math.min(100, lines / 1.2)}%"></i></span>` : "";
    return `<section class="card${c.planned ? " planned" : ""}">
<h3><code>${c.file}</code><span>${lines ? `${lines} lignes` : "prévu"}</span></h3>${meter}
<p>${c.role}</p>
<dl>${pub ? `<dt>Public</dt><dd>${pub}</dd>` : ""}${priv ? `<dt>static</dt><dd>${priv}</dd>` : ""}<dt>Possède</dt><dd>${c.owns}</dd><dt>SQLite</dt><dd><code>${c.sqlite}</code></dd></dl>
</section>`;
  }).join("")}</div>`;
}

// Struct layouts as byte strips. Widths are proportional, with a floor so 1-byte fields stay visible.
const STRUCTS = [
  { name: "Row", file: "sqliteInt.h", fields: [["id", "u32", 4, "id"], ["username", "char[33]", 33, "username"], ["email", "char[256]", 256, "email"], ["padding", "", 3, "pad"]] },
  { name: "Vdbe", file: "sqliteInt.h", fields: [["type", "StatementType", 4, "id"], ["row_to_insert", "Row", 296, "username"]] },
  { name: "sqlite3", file: "sqliteInt.h", fields: [["pPager", "Pager *", 8, "blue"], ["nRow", "u32", 4, "id"], ["padding", "", 4, "pad"]] },
  { name: "Pager", file: "pager.h", fields: [["fd", "int", 4, "id"], ["szFile", "u32", 4, "username"], ["apPage", "void *[100]", 800, "email"]] },
  { name: "InputBuffer", file: "shell.c", fields: [["buffer", "char *", 8, "id"], ["buffer_length", "size_t", 8, "username"], ["input_length", "ssize_t", 8, "email"]] },
  { name: "BtCursor", file: "btree.h · prévu", planned: true, fields: [["db", "sqlite3 *", 8, "blue"], ["iRow", "u32", 4, "id"], ["eState", "u8", 1, "username"], ["padding", "", 3, "pad"]] },
];

export function structStrips() {
  return STRUCTS.map((st) => {
    const total = st.fields.reduce((a, f) => a + f[2], 0);
    if (total !== SIZEOF[st.name]) throw new Error(`sizeof(${st.name}) is ${SIZEOF[st.name]}, fields add up to ${total}`);
    let off = 0;
    const cells = st.fields.map(([n, t, size, tint]) => {
      const cell = `<div data-f="${tint}" style="flex:${Math.max(size, total * 0.13)} 1 0" title="${n} · ${t || "padding"} · ${size} octets @${off}"><b>${n}</b><small>${size} o @${off}</small></div>`;
      off += size;
      return cell;
    }).join("");
    return `<div class="strip${st.planned ? " planned" : ""}"><div class="strip-h"><code>${st.name}</code><span>${st.file} · sizeof = ${total}</span></div><div class="bar tall">${cells}</div></div>`;
  }).join("");
}

export function persistence() {
  const html = `<div id="disk" class="disk">
<div class="ctl"><label>nRow <input type="range" min="0" max="${TABLE_MAX_ROWS}" value="15" data-n></label><output data-nout>15</output>${[0, 1, 13, 14, 27, 100, TABLE_MAX_ROWS].map((n) => `<button type="button" data-set="${n}">${nf(n)}</button>`).join("")}</div>
<div class="file" data-file aria-label="Le fichier sur disque, page par page"></div>
<div class="bar-legend"><span>octet 0</span><span data-size></span></div>
<div class="calc"><div><h4>sqlite3_close écrit</h4><pre data-close></pre></div><div><h4>sqlite3_open relit</h4><pre data-open></pre></div></div>
</div>`;
  const live = `
(() => {
  const root = document.getElementById("disk"), N = ${ROWS_PER_PAGE}, ROW = ${ROW_SIZE}, PAGE = ${PAGE_SIZE}, USED = ${PAGE_USED};
  const fmt = (n) => n.toLocaleString("fr-FR").replace(/\\u202f/g, " ");
  const input = root.querySelector("[data-n]"), out = root.querySelector("[data-nout]"), file = root.querySelector("[data-file]");
  const set = (n) => {
    n = Math.max(0, Math.min(+input.max, n)); input.value = n; out.textContent = fmt(n);
    const full = Math.floor(n / N), rest = n % N, size = full * PAGE + rest * ROW;
    const blocks = [];
    for (let p = 0; p < full; p++) blocks.push('<div class="pg" style="flex:' + PAGE + ' 1 0" title="page ' + p + ' · ' + PAGE + ' octets écrits, dont ' + (PAGE - USED) + ' de remplissage à zéro"><i style="width:' + (USED / PAGE * 100) + '%"></i></div>');
    if (rest) blocks.push('<div class="pg part" style="flex:' + rest * ROW + ' 1 0" title="page ' + full + ' · ' + rest + ' lignes · ' + rest * ROW + ' octets"><i style="width:100%"></i></div>');
    // grey tail: the rest of the last page, which the file does not contain
    if (rest) blocks.push('<div class="pg ghost" style="flex:' + (PAGE - rest * ROW) + ' 1 0" title="reste de la page ' + full + ' : absent du fichier"></div>');
    if (!n) blocks.push('<div class="pg ghost" style="flex:' + PAGE + ' 1 0" title="fichier vide"></div>');
    file.innerHTML = blocks.join("");
    file.style.setProperty("--rows", N);
    root.querySelector("[data-size]").textContent = "szFile = " + fmt(size) + " octets";
    root.querySelector("[data-close]").textContent =
      "pages pleines  " + n + " / " + N + " = " + full + "  → " + full + " × " + PAGE + " = " + fmt(full * PAGE) + "\\n" +
      "page partielle " + n + " % " + N + " = " + rest + "  → " + rest + " × " + ROW + " = " + fmt(rest * ROW) + "\\n" +
      "taille du fichier            = " + fmt(size) + " octets";
    const back = Math.floor(size / PAGE) * N + Math.floor((size % PAGE) / ROW);
    root.querySelector("[data-open]").textContent =
      "szFile / " + PAGE + "        = " + Math.floor(size / PAGE) + " pages pleines → × " + N + " = " + Math.floor(size / PAGE) * N + "\\n" +
      "(szFile % " + PAGE + ") / " + ROW + " = " + (size % PAGE) + " / " + ROW + " = " + Math.floor((size % PAGE) / ROW) + "\\n" +
      "nRow = " + back + (back === n ? "   ✓ même nRow qu'avant" : "   ✗");
  };
  input.addEventListener("input", () => set(+input.value));
  root.querySelectorAll("[data-set]").forEach((b) => b.addEventListener("click", () => set(+b.dataset.set)));
  set(15);
})();
`;
  return { html, live };
}
