const KEY = "lastline.deleted";
const BASE = 2;
const FILES = ["index.html", "styles.css", "app.js"];
const PROTECTED_IDS = new Set([
  "live", "source", "overlay", "pay-btn", "pay-kicker", "pay-meta",
  "pay-preview", "keep", "live-css", "base-css", "void", "count", "price"
]);
const PROTECTED_TAGS = new Set(["html", "head", "body", "script", "style", "meta", "main"]);

const live = document.getElementById("live");
const sourceEl = document.getElementById("source");
const countEl = document.getElementById("count");
const priceEl = document.getElementById("price");
const voidEl = document.getElementById("void");
const overlay = document.getElementById("overlay");
const payBtn = document.getElementById("pay-btn");
const payMeta = document.getElementById("pay-meta");
const payPreview = document.getElementById("pay-preview");
const liveCss = document.getElementById("live-css");
const baseCss = document.getElementById("base-css");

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
  mutateLive();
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

function remainingText(name) {
  const file = files.find((f) => f.name === name);
  if (!file) return "";
  return file.lines
    .filter((_, i) => !deleted.has(name + ":" + (i + 1)))
    .join("\n");
}

function mutateLive() {
  applyLiveCss();
  applyLiveHtml();
}

function applyLiveCss() {
  liveCss.textContent = remainingText("styles.css");
  if (baseCss) baseCss.disabled = true;
}

function applyLiveHtml() {
  restoreEaten();
  const file = files.find((f) => f.name === "index.html");
  if (!file) return;
  let wounds = 0;
  file.lines.forEach((text, i) => {
    if (!deleted.has("index.html:" + (i + 1))) return;
    wounds += 1;
    eatHtmlLine(text);
  });
  const hero = document.querySelector(".hero");
  if (hero && wounds) hero.classList.add("is-glitched");
}

function restoreEaten() {
  document.querySelectorAll("[data-eaten]").forEach((el) => {
    if (el.dataset.orig != null) el.innerHTML = el.dataset.orig;
    el.hidden = false;
    el.removeAttribute("data-eaten");
    el.removeAttribute("data-orig");
  });
  document.querySelector(".hero")?.classList.remove("is-glitched");
}

function eatHtmlLine(text) {
  const trimmed = text.trim();
  if (!trimmed || trimmed.startsWith("<!") || trimmed.startsWith("</")) {
    return;
  }

  const m = trimmed.match(/^<([a-zA-Z][\w:-]*)\b([^>]*)/);
  if (!m) return;

  const tag = m[1].toLowerCase();
  const attrs = m[2];
  const idm = attrs.match(/\bid=["']([^"']+)["']/);
  const clm = attrs.match(/\bclass=["']([^"']+)["']/);
  const hrefm = attrs.match(/\bhref=["']([^"']+)["']/);

  if (tag === "link") {
    eatLink(attrs, hrefm && hrefm[1]);
    return;
  }
  if (tag === "title") {
    document.title = "";
    return;
  }
  if (PROTECTED_TAGS.has(tag)) return;
  if (idm && PROTECTED_IDS.has(idm[1])) return;

  let sel = tag;
  if (idm) sel = "#" + cssEscape(idm[1]);
  else if (clm) {
    const cls = clm[1].trim().split(/\s+/).map(cssEscape).join(".");
    sel = tag + "." + cls;
  }

  const el = document.querySelector(sel);
  if (!el || isProtectedNode(el)) return;

  el.dataset.eaten = "1";
  if (!el.children.length || tag === "p" || tag === "h1" || tag === "span") {
    el.dataset.orig = el.innerHTML;
    el.innerHTML = "";
  }
  el.hidden = true;
}

function eatLink(attrs, href) {
  if (!href) return;
  if (/styles\.css/.test(href) && baseCss) baseCss.disabled = true;
  if (/fonts\.(googleapis|gstatic)/.test(href) || /rel=["']preconnect/.test(attrs)) {
    document.querySelectorAll(
      'link[href*="fonts.googleapis"], link[href*="fonts.gstatic"], link[rel="preconnect"]'
    ).forEach((node) => node.remove());
  }
  if (/\brel=["']icon/.test(attrs)) {
    document.querySelectorAll('link[rel="icon"]').forEach((node) => node.remove());
  }
}

function isProtectedNode(el) {
  if (PROTECTED_IDS.has(el.id)) return true;
  if (el.closest("#source, #overlay, #keep, #live-css, .status, .sheet")) return true;
  if (el.classList.contains("status") || el.classList.contains("source")) return true;
  return false;
}

function cssEscape(value) {
  if (window.CSS && CSS.escape) return CSS.escape(value);
  return value.replace(/[^\w-]/g, "\\$&");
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
  mutateLive();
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
