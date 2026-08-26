const KEY = "lastline.killed";
const OLD_KEY = "lastline.deleted";
const BASE = 3;
const HEART_BASE = 88;
const HEART_STEP = 10;
const HEART_NEED = 8;

const organs = [
  { id: "name", label: "NAME", see: "The title loses its letters. They peel and stay as wreckage.", ms: 820 },
  { id: "mark", label: "MARK", see: "The registration mark slips and never sits true again.", ms: 520 },
  { id: "lede", label: "LEDE", see: "The sentence splits. The words do not come back.", ms: 700 },
  { id: "pulse", label: "PULSE", see: "The count rolls like a dying meter, then seizes.", ms: 640 },
  { id: "meter", label: "METER", see: "The price stretches until it is hard to trust.", ms: 480 },
  { id: "skin", label: "SKIN", see: "The black field bleeds to bone. The room changes color.", ms: 740 },
  { id: "blood", label: "BLOOD", see: "The warm accent drains. Nothing is gold anymore.", ms: 600 },
  { id: "ghost", label: "GHOST", see: "The quiet word sinks into the page and does not return.", ms: 520 },
  { id: "voice", label: "VOICE", see: "The serif jitters, then collapses into Times.", ms: 780 },
  { id: "mono", label: "MONO", see: "The mono stack stutters into Courier.", ms: 560 },
  { id: "scale", label: "SCALE", see: "Type sizes go feral. Hierarchy panics.", ms: 800 },
  { id: "grid", label: "GRID", see: "Spacing slams inward. The air leaves.", ms: 500 },
  { id: "edge", label: "EDGE", see: "The hairline flashes, then vanishes.", ms: 440 },
  { id: "frame", label: "FRAME", see: "The page rips out of its width.", ms: 620 },
  { id: "hand", label: "HAND", see: "The expensive cursor dies. You get the system’s hand.", ms: 400 },
  { id: "heart", label: "HEART", see: "A flatline. Then the site is EMPTY.", ms: 900 }
];

const REDUCE = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const FINE = window.matchMedia("(hover: hover) and (pointer: fine)").matches;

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
const wipe = document.getElementById("wipe");
const flatline = document.getElementById("flatline");
const whisper = document.getElementById("whisper");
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
let aimed = null;
let armed = null;

prepName();
prepLede();
applySaved();
sync();
bind();

if (killed.includes("heart")) die(false);
if (killed.length || REDUCE) whisper.hidden = true;
else setTimeout(() => { whisper.hidden = true; }, 1500);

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
  words.forEach((word) => {
    const s = document.createElement("span");
    s.className = "word";
    s.textContent = word;
    el.append(s, " ");
  });
}

function organFromEvent(e) {
  const stack = document.elementsFromPoint(e.clientX, e.clientY);
  for (const node of stack) {
    if (!(node instanceof Element)) continue;
    if (node.closest("#overlay, #hud, #whisper, #keep")) continue;
    const hit = node.closest("[data-organ]");
    if (!hit) continue;
    const id = hit.dataset.organ;
    if (killed.includes(id)) continue;
    return id;
  }
  return null;
}

function nodeFor(id) {
  return document.querySelector('[data-organ="' + id + '"]');
}

function bind() {
  document.addEventListener("pointermove", (e) => {
    if (!FINE || busy || !overlay.hidden) return;
    const id = organFromEvent(e);
    if (id) aim(id, e);
    else clearAim();
  });

  document.addEventListener("pointerdown", (e) => {
    if (e.target.closest("#overlay")) return;
    const id = organFromEvent(e);
    if (!id) return;
    if (!FINE) {
      hud.classList.add("dock");
      aim(id, e);
      if (armed === id) openSheet(id);
      else {
        armed = id;
        openSheet(id);
      }
      return;
    }
    openSheet(id);
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !overlay.hidden) {
      closeSheet();
      return;
    }
    const el = document.activeElement;
    if (!el || !el.closest) return;
    const hit = el.closest("[data-organ]");
    if (!hit) return;
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      openSheet(hit.dataset.organ);
    }
  });

  document.querySelectorAll("[data-organ]").forEach((el) => {
    el.addEventListener("focus", () => {
      const id = el.dataset.organ;
      if (killed.includes(id)) return;
      aim(id, dummyEvent(el));
      if (!FINE) hud.classList.add("dock");
    });
  });
}

function dummyEvent(el) {
  const r = el.getBoundingClientRect();
  return { clientX: r.left + r.width / 2, clientY: r.top };
}

function aim(id, e) {
  if (aimed !== id) {
    document.querySelectorAll(".is-aim").forEach((n) => n.classList.remove("is-aim"));
    aimed = id;
    const el = nodeFor(id);
    if (el && !killed.includes(id)) el.classList.add("is-aim");
    html.dataset.aim = id;
  }
  showHud(id, e);
}

function clearAim() {
  aimed = null;
  html.removeAttribute("data-aim");
  document.querySelectorAll(".is-aim").forEach((n) => n.classList.remove("is-aim"));
  if (FINE) hideHud();
}

function showHud(id, e) {
  const organ = byId(id);
  const locked = id === "heart" && !heartOpen();
  hudName.textContent = organ.label;
  hudPrice.textContent = locked ? "not yet" : "$" + organPrice(id);
  hud.hidden = false;
  if (hud.classList.contains("dock")) return;
  const x = Math.min(window.innerWidth - 170, (e && e.clientX || 0) + 16);
  const y = Math.max(10, (e && e.clientY || 0) - 38);
  hud.style.left = x + "px";
  hud.style.top = y + "px";
}

function hideHud() {
  hud.hidden = true;
  hud.classList.remove("dock");
}

function markTarget(id) {
  const el = nodeFor(id);
  if (el) {
    el.classList.remove("is-aim");
    el.setAttribute("aria-disabled", "true");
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
    const dy = 70 + Math.random() * 110;
    const rot = (i % 2 ? 1 : -1) * (10 + Math.random() * 22);
    s.style.setProperty("--dx", dx + "px");
    s.style.setProperty("--dy", dy + "px");
    s.style.setProperty("--rot", rot + "deg");
    if (!animate || REDUCE) {
      s.style.transform = "translate(" + dx + "px," + dy + "px) rotate(" + rot + "deg)";
      s.style.opacity = "0.2";
    }
  });
}

async function rollPulse(ms) {
  const start = performance.now();
  while (performance.now() - start < ms - 80) {
    countEl.textContent = String(Math.floor(Math.random() * 90));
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
    ? "It will not sell until eight other pieces are gone. It is still beating."
    : organ.see;
  payKicker.textContent = locked ? "Still beating" : "Still live until you pay";
  payBtn.classList.toggle("is-wait", locked);
  payBtn.setAttribute("aria-disabled", locked ? "true" : "false");
  payBtn.textContent = locked ? "NOT YET" : "PAY $" + organPrice(id);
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
  armed = null;
  clearAim();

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
  document.querySelector(".status").hidden = true;
  overlay.hidden = true;
  voidEl.hidden = false;
  document.body.classList.add("is-dead");
  if (animate && !REDUCE) voidEl.classList.add("is-in");
}

function sync() {
  syncStatus();
  html.classList.toggle("heart-open", heartOpen());
}

function syncStatus() {
  const n = remaining();
  countEl.textContent = String(n);
  priceEl.textContent = "$" + cheapest();
}

payBtn.addEventListener("click", pay);
overlay.addEventListener("click", (e) => {
  if (e.target === overlay) closeSheet();
});
