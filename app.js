const KEY = "lastline.killed";
const OLD_KEY = "lastline.deleted";
const BASE = 3;
const HEART_BASE = 88;
const HEART_STEP = 10;
const HEART_NEED = 8;

const organs = [
  { id: "name", label: "NAME", hint: "The title. Letters peel off.", ms: 820 },
  { id: "mark", label: "MARK", hint: "The eyebrow slips its tracking.", ms: 520 },
  { id: "lede", label: "LEDE", hint: "The sentence shears apart.", ms: 700 },
  { id: "pulse", label: "PULSE", hint: "The count rolls, then seizes.", ms: 640 },
  { id: "meter", label: "METER", hint: "The price readout stretches wrong.", ms: 480 },
  { id: "skin", label: "SKIN", hint: "The black bleeds to bone.", ms: 740 },
  { id: "blood", label: "BLOOD", hint: "The bone accent drains.", ms: 600 },
  { id: "ghost", label: "GHOST", hint: "Muted type vanishes into the page.", ms: 520 },
  { id: "voice", label: "VOICE", hint: "Serif jitters, then goes Times.", ms: 780 },
  { id: "mono", label: "MONO", hint: "The mono stack stutters into Courier.", ms: 560 },
  { id: "scale", label: "SCALE", hint: "Type sizes go feral.", ms: 800 },
  { id: "grid", label: "GRID", hint: "Spacing slams inward.", ms: 500 },
  { id: "edge", label: "EDGE", hint: "Rules flash, then vanish.", ms: 440 },
  { id: "frame", label: "FRAME", hint: "The page rips out of its width.", ms: 620 },
  { id: "hand", label: "HAND", hint: "The expensive cursor dies.", ms: 400 },
  { id: "heart", label: "HEART", hint: "Flatline. Then nothing.", ms: 900 }
];

const REDUCE = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const live = document.getElementById("live");
const countEl = document.getElementById("count");
const priceEl = document.getElementById("price");
const voidEl = document.getElementById("void");
const overlay = document.getElementById("overlay");
const sheet = overlay.querySelector(".sheet");
const payBtn = document.getElementById("pay-btn");
const payKicker = document.getElementById("pay-kicker");
const payMeta = document.getElementById("pay-meta");
const payPreview = document.getElementById("pay-preview");
const hud = document.getElementById("hud");
const hudName = document.getElementById("hud-name");
const hudPrice = document.getElementById("hud-price");
const autopsy = document.getElementById("autopsy");
const autopsyBody = document.getElementById("autopsy-body");
const wipe = document.getElementById("wipe");
const flatline = document.getElementById("flatline");
const html = document.documentElement;

const params = new URLSearchParams(location.search);
if (params.get("reset") === "1") {
  localStorage.removeItem(KEY);
  localStorage.removeItem(OLD_KEY);
  history.replaceState({}, "", location.pathname);
}

const killed = loadKilled();
let pending = null;
let busy = false;

prepName();
prepLede();
bindOrgans();
applySaved();
sync();

if (killed.includes("heart")) die(false);

function loadKilled() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || "[]");
    if (!Array.isArray(raw)) return [];
    const ids = new Set(organs.map((o) => o.id));
    return raw.filter((id) => ids.has(id));
  } catch {
    return [];
  }
}

function save() {
  localStorage.setItem(KEY, JSON.stringify(killed));
}

function byId(id) {
  return organs.find((o) => o.id === id);
}

function othersDead() {
  return killed.filter((id) => id !== "heart").length;
}

function heartOpen() {
  return othersDead() >= HEART_NEED;
}

function organPrice(id) {
  if (id === "heart") return HEART_BASE + HEART_STEP * othersDead();
  return Math.round(BASE * (1 + 0.4 * killed.length));
}

function cheapest() {
  const liveOnes = organs.filter((o) => {
    if (killed.includes(o.id)) return false;
    if (o.id === "heart" && !heartOpen()) return false;
    return true;
  });
  if (!liveOnes.length) return 0;
  return Math.min(...liveOnes.map((o) => organPrice(o.id)));
}

function remaining() {
  return organs.length - killed.length;
}

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function prepName() {
  const el = document.getElementById("name");
  const chars = [...el.textContent];
  el.textContent = "";
  chars.forEach((ch, i) => {
    const s = document.createElement("span");
    s.className = "glyph";
    s.textContent = ch;
    s.style.setProperty("--i", String(i));
    el.appendChild(s);
  });
}

function prepLede() {
  const el = document.getElementById("lede");
  const words = el.textContent.trim().split(/\s+/);
  el.textContent = "";
  words.forEach((word, i) => {
    const s = document.createElement("span");
    s.className = "word";
    s.textContent = word;
    el.append(s, i < words.length - 1 ? document.createTextNode(" ") : "");
  });
}

function bindOrgans() {
  document.querySelectorAll("[data-organ]").forEach((el) => {
    const id = el.dataset.organ;
    el.addEventListener("click", (e) => {
      e.stopPropagation();
      openSheet(id);
    });
    el.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        openSheet(id);
      }
    });
    el.addEventListener("pointerenter", (e) => showHud(id, e));
    el.addEventListener("pointermove", (e) => showHud(id, e));
    el.addEventListener("pointerleave", hideHud);
  });

  live.addEventListener("click", (e) => {
    if (e.target === live && !killed.includes("skin")) openSheet("skin");
  });
}

function showHud(id, e) {
  if (killed.includes(id) || busy) return;
  const organ = byId(id);
  const locked = id === "heart" && !heartOpen();
  hudName.textContent = organ.label;
  hudPrice.textContent = locked
    ? "locked · " + (HEART_NEED - othersDead()) + " more"
    : "$" + organPrice(id);
  hud.hidden = false;
  const x = Math.min(window.innerWidth - 160, e.clientX + 14);
  const y = Math.max(12, e.clientY - 36);
  hud.style.left = x + "px";
  hud.style.top = y + "px";
  html.classList.toggle("aim-skin", id === "skin");
}

function hideHud() {
  hud.hidden = true;
  html.classList.remove("aim-skin");
}

function markTarget(id) {
  const el = document.querySelector('[data-organ="' + id + '"]');
  if (el) {
    el.classList.add("is-killed");
    el.classList.remove("is-locked");
  }
}

function applySaved() {
  killed.forEach((id) => {
    markTarget(id);
    html.classList.add("is-" + id);
    if (id === "name") scatterName(false);
  });
}

async function playDeath(id) {
  const organ = byId(id);
  markTarget(id);
  if (id === "name") scatterName(!REDUCE);

  if (REDUCE) {
    html.classList.add("is-" + id);
    return;
  }

  html.classList.add("anim-" + id);

  if (id === "skin") {
    wipe.hidden = false;
    await wait(400);
    html.classList.add("is-skin");
    await wait(340);
    html.classList.remove("anim-skin");
    wipe.hidden = true;
    return;
  }

  if (id === "voice") {
    await wait(500);
    html.classList.add("is-voice");
    await wait(280);
    html.classList.remove("anim-voice");
    return;
  }

  if (id === "mono") {
    await wait(320);
    html.classList.add("is-mono");
    await wait(240);
    html.classList.remove("anim-mono");
    return;
  }

  if (id === "heart") {
    flatline.hidden = false;
    await wait(organ.ms);
    html.classList.remove("anim-heart");
    html.classList.add("is-heart");
    flatline.hidden = true;
    return;
  }

  if (id === "pulse") await rollPulse(organ.ms);
  else await wait(organ.ms);

  html.classList.remove("anim-" + id);
  html.classList.add("is-" + id);
}

function scatterName(animate) {
  const glyphs = document.querySelectorAll("#name .glyph");
  glyphs.forEach((s, i) => {
    const dx = (i - glyphs.length / 2) * 22 + (Math.random() * 36 - 18);
    const dy = 64 + Math.random() * 110;
    const rot = (i % 2 ? 1 : -1) * (10 + Math.random() * 22);
    s.style.setProperty("--dx", dx + "px");
    s.style.setProperty("--dy", dy + "px");
    s.style.setProperty("--rot", rot + "deg");
    if (!animate || REDUCE) {
      s.style.transform = "translate(" + dx + "px," + dy + "px) rotate(" + rot + "deg)";
      s.style.opacity = "0.18";
    }
  });
}

async function rollPulse(ms) {
  const start = performance.now();
  while (performance.now() - start < ms - 80) {
    countEl.textContent = String(Math.floor(Math.random() * 90)).padStart(2, "0") + " organs left";
    await wait(42);
  }
  syncStatus();
}

function openSheet(id) {
  if (busy || killed.includes(id)) return;
  const organ = byId(id);
  const locked = id === "heart" && !heartOpen();
  pending = { id, locked };
  payMeta.textContent = organ.label;
  payPreview.textContent = locked
    ? "Eight organs must die first. Then the heart can be bought."
    : organ.hint;
  payKicker.textContent = locked ? "Still beating" : "Still live until you pay";
  payBtn.disabled = locked;
  payBtn.textContent = locked ? "LOCKED" : "PAY $" + organPrice(id);
  hideHud();
  overlay.hidden = false;
  payBtn.focus();
}

function closeSheet() {
  overlay.hidden = true;
  sheet.classList.remove("is-press");
  payBtn.classList.remove("is-press");
  pending = null;
}

async function pay() {
  if (!pending || busy || pending.locked) return;
  const { id } = pending;
  busy = true;
  sheet.classList.add("is-press");
  payBtn.classList.add("is-press");
  await wait(REDUCE ? 0 : 170);
  overlay.hidden = true;
  sheet.classList.remove("is-press");
  payBtn.classList.remove("is-press");
  pending = null;

  killed.push(id);
  save();
  await playDeath(id);
  busy = false;
  sync();
  if (id === "heart") die(true);
}

function die(animate) {
  closeSheet();
  hideHud();
  live.hidden = true;
  overlay.hidden = true;
  voidEl.hidden = false;
  document.body.classList.add("is-dead");
  if (!animate || REDUCE) return;
}

function sync() {
  syncStatus();
  document.querySelector('[data-organ="heart"]').classList.toggle("is-locked", !heartOpen());
  autopsy.hidden = killed.length === 0;
  autopsyBody.textContent = killed.map((id) => byId(id).label).join(" · ") || "";
}

function syncStatus() {
  const n = remaining();
  countEl.textContent = n + (n === 1 ? " organ left" : " organs left");
  priceEl.textContent = "next $" + cheapest();
}

payBtn.addEventListener("click", pay);
overlay.addEventListener("click", (e) => {
  if (e.target === overlay) closeSheet();
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && !overlay.hidden) closeSheet();
});
