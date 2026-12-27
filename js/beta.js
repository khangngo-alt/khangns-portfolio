// Behaviour for beta.html only. Nothing in this file needs editing.

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const clamp = (value, min = 0, max = 1) => Math.min(max, Math.max(min, value));
const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
// Must match the last media queries in beta.css.
const alwaysBuilt = window.matchMedia("(prefers-reduced-motion: reduce), (max-height: 30rem)");

// ---------- Lanyard: a damped spring that follows the pointer while held ----------
const lanyard = $(".lanyard");
const sides = [$(".id-front"), $(".id-back")];
const swing = { angle: 0, speed: 0, target: 0, drop: 0, dropSpeed: 0, dropTarget: 0, frame: 0, last: 0 };

function stepSwing(now) {
  const dt = Math.min((now - swing.last) / 1000, 1 / 30);
  swing.last = now;
  const held = lanyard.classList.contains("is-held");
  swing.speed += ((swing.target - swing.angle) * (held ? 260 : 38) - swing.speed * (held ? 22 : 2.4)) * dt;
  swing.angle += swing.speed * dt;
  swing.dropSpeed += ((swing.dropTarget - swing.drop) * 240 - swing.dropSpeed * 14) * dt;
  swing.drop += swing.dropSpeed * dt;
  const settled = !held && Math.abs(swing.angle) + Math.abs(swing.speed) + Math.abs(swing.drop) + Math.abs(swing.dropSpeed) < 0.05;
  lanyard.style.transform = settled ? "" : `translateY(${swing.drop}px) rotate(${swing.angle}deg)`;
  swing.frame = settled ? 0 : requestAnimationFrame(stepSwing);
}
function startSwing() {
  if (reduced.matches || swing.frame) return;
  swing.last = performance.now();
  swing.frame = requestAnimationFrame(stepSwing);
}

function flip(moveFocus) {
  const flipped = lanyard.classList.toggle("is-flipped");
  sides[0].inert = flipped;
  sides[1].inert = !flipped;
  if (moveFocus) $("[data-flip]", sides[flipped ? 1 : 0]).focus({ preventScroll: true });
}
sides[1].inert = true;

let grab = null;
let dragged = false;
lanyard.addEventListener("pointerdown", (event) => {
  if (event.button !== 0) return;
  dragged = false;
  const box = lanyard.parentElement.getBoundingClientRect();
  grab = { x: event.clientX, y: event.clientY, pivotX: box.left + box.width / 2, pivotY: box.top - 56 };
  grab.start = Math.atan2(grab.pivotX - event.clientX, event.clientY - grab.pivotY);
});
window.addEventListener("pointermove", (event) => {
  if (!grab || reduced.matches) return;
  // A few pixels of movement still counts as a tap.
  if (!dragged && Math.hypot(event.clientX - grab.x, event.clientY - grab.y) < 6) return;
  dragged = true;
  lanyard.classList.add("is-held");
  const angle = Math.atan2(grab.pivotX - event.clientX, Math.max(event.clientY - grab.pivotY, 40));
  swing.target = clamp((angle - grab.start) * 57.3, -65, 65);
  swing.dropTarget = clamp((event.clientY - grab.y) * 0.4, -20, 50);
  startSwing();
});
function release() {
  grab = null;
  swing.target = swing.dropTarget = 0;
  lanyard.classList.remove("is-held");
}
window.addEventListener("pointerup", release);
window.addEventListener("pointercancel", release);
lanyard.addEventListener("dragstart", (event) => event.preventDefault());
lanyard.addEventListener("click", (event) => {
  if (dragged) {
    dragged = false;
    event.preventDefault();
    return;
  }
  if (event.target.closest("a")) return;
  // Keyboard clicks have no click count, so focus follows the card over.
  flip(event.detail === 0);
});
swing.speed = 55;
startSwing();

// ---------- Scrolling builds the desk ----------
const section = $(".desk-section");
const stage = $(".stage");
const desk = $(".desk");
const legend = $(".legend");
const profile = $(".profile");
const progressBar = $(".progress");
const markers = $$(".marker", desk);
const BUILT = 0.85; // share of the section's scroll used for building; the rest holds still
const parts = $$(".build", desk).map((element) => ({
  element,
  at: Number(element.dataset.at),
  x: Number(element.dataset.x),
  y: Number(element.dataset.y),
}));

const deskTop = () => section.getBoundingClientRect().top + window.scrollY;
const deskLength = () => section.offsetHeight - window.innerHeight;
function overshoot(t) {
  return 1 + 2.2 * (t - 1) ** 3 + 1.2 * (t - 1) ** 2;
}

let built = false;
function draw() {
  drawing = 0;
  const page = document.documentElement;
  progressBar.style.transform = `scaleX(${clamp(window.scrollY / (page.scrollHeight - window.innerHeight))})`;

  const top = section.getBoundingClientRect().top;
  const still = alwaysBuilt.matches;
  profile.style.opacity = still ? "" : clamp(top / (window.innerHeight * 0.55));

  const progress = still ? 1 : clamp(-top / deskLength() / BUILT);
  built = progress === 1;
  for (const part of parts) {
    const t = clamp((progress - part.at) / 0.13);
    const away = 1 - overshoot(t);
    part.element.style.transform = t === 1 ? "" : `translate(${part.x * away}px, ${part.y * away}px)`;
    part.element.style.opacity = clamp(t * 2.5);
    part.element.style.pointerEvents = t === 1 ? "" : "none";
  }
  const end = built ? 1 : clamp((progress - 0.92) / 0.08);
  for (const marker of markers) marker.style.opacity = end;
  legend.style.opacity = end;
  legend.style.pointerEvents = end === 1 ? "" : "none";
  if (!built) hidePeek();
}
let drawing = 0;
function queueDraw() {
  drawing ||= requestAnimationFrame(draw);
}
window.addEventListener("scroll", queueDraw, { passive: true });
window.addEventListener("resize", queueDraw);
alwaysBuilt.addEventListener("change", queueDraw);

function showBuiltDesk() {
  const top = alwaysBuilt.matches ? deskTop() : deskTop() + deskLength() * 0.9;
  window.scrollTo({ top, behavior: "instant" });
  draw();
}
// Tabbing onto an object that has not landed yet finishes the desk first.
stage.addEventListener("focusin", (event) => {
  if (!built && !returningFocus && event.target.matches(":focus-visible")) showBuiltDesk();
});

// ---------- Preview card ----------
const peek = $(".peek");
function showPeek(id) {
  const object = $(`.obj[data-open="${id}"]`);
  if (!built || document.documentElement.classList.contains("has-page")) return;
  object.classList.add("is-hot");
  $("b", peek).textContent = object.dataset.label;
  $("span", peek).textContent = `${object.dataset.count}, open to see`;
  const box = $(".marker", object).getBoundingClientRect();
  const frame = stage.getBoundingClientRect();
  const x = box.left - frame.left;
  const left = x > frame.width / 2 ? x - peek.offsetWidth - 8 : x + box.width + 8;
  peek.style.left = `${clamp(left, 8, frame.width - peek.offsetWidth - 8)}px`;
  peek.style.top = `${clamp(box.top - frame.top, 90, frame.height - peek.offsetHeight - 8)}px`;
  peek.classList.add("is-on");
}
function hidePeek() {
  peek.classList.remove("is-on");
  $$(".is-hot").forEach((object) => object.classList.remove("is-hot"));
}
const openers = $$("[data-open]");
for (const link of openers) {
  link.addEventListener("pointerenter", (event) => {
    if (event.pointerType === "mouse") showPeek(link.dataset.open);
  });
  link.addEventListener("pointerleave", hidePeek);
  link.addEventListener("focus", () => {
    if (link.matches(":focus-visible")) showPeek(link.dataset.open);
  });
  link.addEventListener("blur", hidePeek);
}

// ---------- Object pages: the address decides which one is open ----------
const pages = $$(".page");
const behind = [$(".bar"), $("main"), $(".skip-link")];
let openPage = null;
let opener = null;
let returningFocus = false;
let motions = [];
const ZOOM_IN = 1400; // milliseconds
const ZOOM_OUT = 1100;

function deskInView() {
  const box = stage.getBoundingClientRect();
  return box.top < window.innerHeight / 2 && box.bottom > window.innerHeight / 2;
}

function animate(element, frames, options) {
  const motion = element.animate(frames, { fill: "both", ...options });
  motions.push(motion);
  return motion.finished.catch(() => {});
}
function stopMotions() {
  motions.forEach((motion) => motion.cancel());
  motions = [];
}
// The transform that brings an object to the middle and makes it fill the screen.
function zoomInto(id) {
  const object = $(`.obj[data-open="${id}"]`);
  const target = ($("[data-focus]", object) ?? $(".lift", object)).getBoundingClientRect();
  const box = desk.getBoundingClientRect();
  const scale = clamp(Math.max(window.innerWidth / target.width, window.innerHeight / target.height), 1, 14);
  const x = window.innerWidth / 2 - box.left - (target.left + target.width / 2 - box.left) * scale;
  const y = window.innerHeight / 2 - box.top - (target.top + target.height / 2 - box.top) * scale;
  return `translate(${x}px, ${y}px) scale(${scale})`;
}

const pauseVideos = () => $$("video").forEach((video) => video.pause());

async function sync(withZoom = true) {
  const next = pages.find((page) => `#${page.id}` === location.hash) ?? null;
  if (next === openPage) return;
  const previous = openPage;
  openPage = next;
  const zoom = withZoom && !reduced.matches;
  stopMotions();
  hidePeek();
  pauseVideos();
  pages.forEach((page) => page.classList.toggle("is-open", page === next || (page === previous && !next)));
  behind.forEach((element) => (element.inert = Boolean(next)));
  document.documentElement.classList.toggle("has-page", Boolean(next));

  if (next) {
    next.scrollTop = 0;
    if (zoom && !previous) {
      if (!deskInView()) showBuiltDesk();
      const end = zoomInto(next.id);
      stage.classList.add("is-zooming");
      animate(desk, [{ transform: "none" }, { transform: end }], { duration: ZOOM_IN, easing: "cubic-bezier(.65,0,.25,1)" });
      // First the object melts into the page's background, then the content fades in on top.
      // Keeping the two apart avoids a muddle of drawing and photos halfway through.
      animate(next, [{ opacity: 0 }, { opacity: 1 }], { duration: ZOOM_IN * 0.4, delay: ZOOM_IN * 0.35, easing: "ease-in-out" });
      const arrive = { duration: ZOOM_IN * 0.4, delay: ZOOM_IN * 0.65 };
      for (const part of next.children) animate(part, [{ opacity: 0 }, { opacity: 1 }], { ...arrive, easing: "ease-in-out" });
      animate(next.lastElementChild, [{ transform: "scale(.94)" }, { transform: "none" }], { ...arrive, easing: "ease-out" });
    }
    next.focus({ preventScroll: true });
    return;
  }

  if (!deskInView()) showBuiltDesk();
  // Return focus without re-showing the preview card for mouse users.
  returningFocus = true;
  (opener ?? $(`.legend [data-open="${previous.id}"]`)).focus({ preventScroll: true });
  returningFocus = false;
  hidePeek();
  if (zoom) {
    const start = zoomInto(previous.id);
    stage.classList.add("is-zooming");
    for (const part of previous.children) animate(part, [{ opacity: 1 }, { opacity: 0 }], { duration: ZOOM_OUT * 0.25, easing: "ease-in-out" });
    animate(previous, [{ opacity: 1 }, { opacity: 0 }], { duration: ZOOM_OUT * 0.4, delay: ZOOM_OUT * 0.15, easing: "ease-in-out" });
    await animate(desk, [{ transform: start }, { transform: "none" }], { duration: ZOOM_OUT, easing: "cubic-bezier(.5,0,.2,1)" });
    if (openPage) return; // another page was opened meanwhile
  }
  previous.classList.remove("is-open");
  stage.classList.remove("is-zooming");
  stopMotions();
}

for (const link of openers) {
  link.addEventListener("click", (event) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    opener = link;
    history.pushState({ fromDesk: true }, "", `#${link.dataset.open}`);
    sync();
  });
}
function closePage() {
  if (history.state?.fromDesk) return history.back();
  history.replaceState(null, "", location.pathname + location.search);
  sync();
}
$$("[data-close]").forEach((link) => link.addEventListener("click", (event) => {
  event.preventDefault();
  closePage();
}));
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && openPage) closePage();
});
window.addEventListener("popstate", () => sync());

// ---------- Tabs: editor files, film strip, folders and climbing holds ----------
for (const group of $$("[data-tabs]")) {
  const list = $("[data-tablist]", group);
  const tabs = $$("[data-tab]", list);
  list.setAttribute("role", "tablist");
  const select = (tab) => tabs.forEach((other) => {
    if (other !== tab) $$("video", document.getElementById(other.dataset.tab)).forEach((video) => video.pause());
    const on = other === tab;
    other.setAttribute("aria-selected", String(on));
    other.tabIndex = on ? 0 : -1;
    document.getElementById(other.dataset.tab).classList.toggle("is-on", on);
  });
  tabs.forEach((tab, index) => {
    const panel = document.getElementById(tab.dataset.tab);
    tab.id = `tab-${tab.dataset.tab}`;
    tab.setAttribute("role", "tab");
    tab.setAttribute("aria-controls", panel.id);
    panel.setAttribute("role", "tabpanel");
    panel.setAttribute("aria-labelledby", tab.id);
    tab.addEventListener("click", () => select(tab));
    tab.addEventListener("keydown", (event) => {
      const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
      if (!step) return;
      event.preventDefault();
      const next = tabs[(index + step + tabs.length) % tabs.length];
      select(next);
      next.focus();
    });
  });
  select(tabs[0]);
}

// ---------- Computer: bring a window to the front ----------
const dock = $$("[data-window]");
function raise(id, scroll) {
  dock.forEach((button) => button.setAttribute("aria-pressed", String(button.dataset.window === id)));
  $$(".window").forEach((item) => item.classList.toggle("is-front", item.id === id));
  if (scroll) document.getElementById(id).scrollIntoView({ block: "nearest" });
}
dock.forEach((button) => button.addEventListener("click", () => raise(button.dataset.window, true)));
$$(".window").forEach((item) => item.addEventListener("click", () => raise(item.id)));
raise("window-1");

// ---------- The wall clock and calendar show the visitor's own time ----------
function tick() {
  const now = new Date();
  const minutes = now.getMinutes();
  $("#hour").setAttribute("transform", `rotate(${(now.getHours() % 12) * 30 + minutes / 2} 1032 258)`);
  $("#minute").setAttribute("transform", `rotate(${minutes * 6} 1032 258)`);
  $("#clock-text").textContent = now.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }).toLowerCase();
}
tick();
setInterval(tick, 10000);

const today = new Date();
$("#cal-title").textContent = today.toLocaleDateString("en-US", { month: "long", year: "numeric" });
const cells = $$("#cal-days text");
const firstDay = new Date(today.getFullYear(), today.getMonth(), 1).getDay();
const monthLength = new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate();
for (let day = 1; day <= monthLength; day += 1) cells[firstDay + day - 1].textContent = day;
const todayCell = cells[firstDay + today.getDate() - 1];
todayCell.style.fill = "#fff";
$("#cal-today").setAttribute("cx", todayCell.getAttribute("x"));
$("#cal-today").setAttribute("cy", todayCell.getAttribute("y") - 3.5);
$("#cal-today").setAttribute("visibility", "visible");

draw();
sync(false);
