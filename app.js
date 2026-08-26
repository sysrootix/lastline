const KEY = "lastline.deleted";
const BASE = 2;
const FILES = ["index.html", "styles.css", "app.js"];

const live = document.getElementById("live");
const sourceEl = document.getElementById("source");
const countEl = document.getElementById("count");
const priceEl = document.getElementById("price");
const voidEl = document.getElementById("void");
const overlay = document.getElementById("overlay");
const payBtn = document.getElementById("pay-btn");
const payMeta = document.getElementById("pay-meta");
const payPreview = document.getElementById("pay-preview");

const params = new URLSearchParams(location.search);
if (params.get("reset") === "1") {
  localStorage.removeItem(KEY);
  history.replaceState({}, "", location.pathname);
}

const deleted = loadDeleted();
const files = [];
let pending = null;
let busy = false;

init();

async function init() {
  const base = new URL("./", location.href);
  for (const name of FILES) {
    try {
      const res = await fetch(new URL(name, base), { cache: "no-store" });
      const text = res.ok ? await res.text() : `/* missing ${name} */`;
      files.push({ name, lines: text.split("\n") });
    } catch {
      files.push({ name, lines: [`/* could not load ${name} */`] });
    }
  }
  draw();
}

function loadDeleted() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || "[]");
    return new Set(Array.isArray(raw) ? raw : []);
  } catch {
    return new Set();
  }
}

function save() {
  localStorage.setItem(KEY, JSON.stringify([...deleted]));
}

function remaining() {
  let n = 0;
  for (const file of files) {
    file.lines.forEach((_, i) => {
      if (!deleted.has(file.name + ":" + (i + 1))) n += 1;
    });
  }
  return n;
}

function price() {
  return BASE + deleted.size;
}

function draw() {
  sourceEl.replaceChildren();
  const left = remaining();
  if (left <= 0) {
    die();
    return;
  }

  for (const file of files) {
    const block = document.createElement("section");
    const rows = [];

    file.lines.forEach((text, i) => {
      const id = file.name + ":" + (i + 1);
      if (deleted.has(id)) return;

      const row = document.createElement("button");
      row.type = "button";
      row.className = "line";
      row.dataset.id = id;
      row.innerHTML = '<span class="n"></span><span class="t"></span>';
      row.querySelector(".n").textContent = String(i + 1);
      row.querySelector(".t").textContent = text.length ? text : " ";
      row.addEventListener("click", () => openSheet(row, file.name, i + 1, text));
      rows.push(row);
    });

    if (!rows.length) continue;

    const label = document.createElement("p");
    label.className = "file";
    label.textContent = file.name;
    block.append(label, ...rows);
    sourceEl.append(block);
  }

  syncStatus();
}

function syncStatus() {
  const n = remaining();
  countEl.textContent = n + (n === 1 ? " line left" : " lines left");
  priceEl.textContent = "$" + price();
}

function openSheet(row, name, n, text) {
  if (busy || deleted.has(row.dataset.id)) return;
  pending = { row, id: row.dataset.id };
  payMeta.textContent = name + " · line " + n;
  payPreview.textContent = text.length ? text : "(empty line)";
  payBtn.textContent = "PAY $" + price();
  overlay.hidden = false;
  payBtn.focus();
}

function closeSheet() {
  overlay.hidden = true;
  const row = pending && pending.row;
  pending = null;
  if (row) row.focus();
}

function die() {
  closeSheet();
  live.hidden = true;
  overlay.hidden = true;
  voidEl.hidden = false;
  document.body.classList.add("is-dead");
}

async function pay() {
  if (!pending || busy) return;
  const { row, id } = pending;
  busy = true;
  overlay.hidden = true;
  pending = null;

  deleted.add(id);
  save();
  row.classList.add("is-struck");
  row.disabled = true;

  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (!reduce) {
    row.style.height = row.getBoundingClientRect().height + "px";
    row.offsetHeight;
    row.classList.add("is-gone");
    await wait(250);
  }

  const section = row.parentElement;
  row.remove();
  if (section && !section.querySelector(".line")) section.remove();

  busy = false;
  syncStatus();
  if (remaining() <= 0) die();
}

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

payBtn.addEventListener("click", pay);
overlay.addEventListener("click", (e) => {
  if (e.target === overlay) closeSheet();
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && !overlay.hidden) closeSheet();
});
