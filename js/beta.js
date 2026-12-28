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
  if (!built) {
    hidePeek();
    hideFact();
  }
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
  const photos = object.dataset.photos?.split(" ") ?? [];
  $$(".peek-photos i", peek).forEach((photo, i) => (photo.style.backgroundImage = photos[i] ? `url("${photos[i]}")` : ""));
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

// ---------- Fun facts: a speech bubble above the lilies and the comic ----------
const bubble = $(".bubble");
let factOwner = null;
function hideFact() {
  factOwner = null;
  bubble.classList.remove("is-on");
}
function toggleFact(owner) {
  if (factOwner === owner) return hideFact();
  factOwner = owner;
  bubble.textContent = `Fun fact: ${owner.dataset.fact}`;
  const box = owner.getBoundingClientRect();
  const frame = stage.getBoundingClientRect();
  const middle = box.left - frame.left + box.width / 2;
  const left = clamp(middle - bubble.offsetWidth / 2, 8, frame.width - bubble.offsetWidth - 8);
  bubble.style.left = `${left}px`;
  const above = box.top - frame.top - bubble.offsetHeight - 12;
  const below = above < $(".bar").offsetHeight + 4;
  bubble.classList.toggle("is-below", below);
  bubble.style.top = `${below ? box.bottom - frame.top + 12 : above}px`;
  bubble.style.setProperty("--tail", `${middle - left}px`);
  bubble.classList.add("is-on");
}
for (const owner of $$(".fact")) {
  owner.addEventListener("mousedown", (event) => event.preventDefault()); // no focus ring for mouse and touch
  owner.addEventListener("click", () => toggleFact(owner));
  owner.addEventListener("keydown", (event) => {
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    toggleFact(owner);
  });
  owner.addEventListener("blur", hideFact);
}
document.addEventListener("pointerdown", (event) => {
  if (!event.target.closest(".fact")) hideFact();
});
window.addEventListener("resize", hideFact);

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
  hideFact();
  pauseVideos();
  pages.forEach((page) => page.classList.toggle("is-open", page === next || (page === previous && !next)));
  behind.forEach((element) => (element.inert = Boolean(next)));
  document.documentElement.classList.toggle("has-page", Boolean(next));
  if (next?.id === "chalkbag") startClimb(zoom && !previous ? ZOOM_IN * 1.05 : 0);
  else stopClimb();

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
  if (event.key !== "Escape") return;
  hideFact();
  if (openPage) closePage();
});
window.addEventListener("popstate", () => sync());

// ---------- Tabs: editor files, film strip and folders ----------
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

// ---------- Climber: a stick figure that climbs the burgundy boulder ----------
// The moves follow Tomoa Narasaki on Final boulder 1, World Championships, Paris 2016.
const climb = $(".climb");
const gym = $(".gym");
const climbNotes = $(".climb .notes");
const routeHolds = $$(".route-hold");
const TOP = routeHolds.length - 1;
const MAT = 728; // height of the crash mat in the drawing
const noteBelow = window.matchMedia("(max-width: 60rem), (max-aspect-ratio: 5/4)"); // must match beta.css

// A pose is where the chest, hips, hands and feet are in the drawing. Elbows and knees are
// worked out from those, so a hand or foot on a hold stays exactly on it.
// Order: chest, hips, left hand, right hand, left foot, right foot.
const STOPS = [
  [606, 556, 582, 626, 534, 514, 554, 514, 496, 632, 624, 694], // hands on the start, foot on the volume
  [331, 432, 331, 506, 281, 366, 379, 360, 312, 590, 350, 588], // hanging from the two bowls
  [340, 420, 268, 440, 279, 366, 297, 366, 188, 430, 208, 470], // horizontal, feet in the low bowl
  [326, 270, 314, 343, 262, 304, 368, 330, 262, 338, 300, 428], // heel up, pressing out on the right hand
  [314, 214, 294, 285, 282, 158, 302, 156, 244, 336, 274, 342], // standing in the bowl, matched on top
];
// How to get from each stop to the next: [milliseconds since the last pose, pose].
const MOVES = [
  [
    [260, [605, 557, 572, 623, 534, 514, 554, 514, 492, 628, 572, 652]], // sink back
    [240, [580, 540, 528, 594, 534, 514, 554, 514, 452, 622, 506, 640]], // both feet on the volume
    [160, [530, 508, 492, 572, 470, 470, 548, 516, 420, 616, 490, 626]], // run left across it
    [130, [478, 474, 466, 547, 408, 430, 520, 440, 420, 616, 490, 624]], // stand up into the jump
    [110, [437, 447, 442, 521, 364, 408, 470, 384, 428, 610, 498, 594]], // left hand taps the pinch
    [110, [412, 440, 432, 511, 360, 408, 381, 362, 416, 594, 510, 548]], // right hand hits the bowl
    [130, [376, 436, 408, 502, 318, 384, 379, 360, 440, 584, 494, 520]], // left hand follows
    [120, [335, 428, 382, 486, 281, 366, 379, 360, 440, 566, 480, 500]], // legs fly out to the right
    [190, [331, 432, 340, 505, 281, 366, 379, 360, 352, 584, 392, 566]],
    [230, [331, 432, 312, 503, 281, 366, 379, 360, 262, 572, 288, 588]], // and swing back
    [260, STOPS[1]],
  ],
  [
    [260, [334, 432, 360, 501, 281, 366, 379, 360, 392, 584, 430, 556]], // swing right for momentum
    [250, [331, 430, 322, 503, 281, 366, 379, 360, 286, 584, 316, 592]],
    [210, [330, 420, 282, 474, 281, 366, 379, 360, 200, 494, 236, 538]], // throw the feet left
    [190, [332, 414, 262, 440, 281, 366, 372, 372, 188, 430, 212, 496]], // toes in the low bowl
    [230, [338, 420, 266, 438, 281, 366, 362, 484, 188, 430, 208, 470]], // right hand cuts loose
    [330, [340, 422, 268, 440, 281, 366, 326, 440, 188, 430, 208, 470]],
    [260, STOPS[2]],
  ],
  [
    [340, [358, 420, 288, 442, 288, 368, 381, 362, 204, 428, 212, 468]], // right hand back to the right bowl
    [340, [366, 406, 300, 440, 318, 350, 381, 362, 246, 372, 218, 464]],
    [320, [372, 390, 306, 424, 330, 336, 381, 360, 262, 338, 224, 460]], // left heel up into the middle bowl
    [420, [376, 340, 318, 386, 326, 318, 378, 352, 262, 338, 238, 440]], // rock over it
    [420, [350, 294, 316, 360, 290, 304, 372, 336, 262, 338, 270, 430]], // press upright
    [300, STOPS[3]],
  ],
  [
    [260, [326, 262, 314, 335, 272, 236, 368, 328, 262, 338, 302, 420]],
    [260, [322, 230, 314, 303, 286, 156, 366, 298, 262, 338, 306, 392]], // left hand to the top
    [420, [318, 224, 306, 297, 284, 158, 360, 290, 258, 338, 300, 372]],
    [340, [314, 220, 296, 291, 282, 158, 340, 220, 248, 336, 276, 344]], // feet together in the bowl
    [300, STOPS[4]],
  ],
];
const CHEER = [312, 212, 294, 284, 282, 158, 366, 150, 244, 336, 274, 342];
const SIZE = { torso: 74, arm: 42, leg: 47, neck: 29 };
const FEET_TO_CHEST = 162;
const standing = (x, y = MAT) => [x, y - FEET_TO_CHEST, x, y - 88, x - 24, y - 90, x + 24, y - 90, x - 11, y, x + 11, y];
const mix = (a, b, t) => a.map((value, index) => value + (b[index] - value) * t);
const smooth = (t) => t * t * (3 - 2 * t);

// The end and the bend of an arm or leg reaching from `a` towards `b`. `side` picks which way it bends.
function limb(a, b, part, side) {
  const gap = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  const reach = Math.min(gap, part * 1.995);
  const dx = (b[0] - a[0]) / gap;
  const dy = (b[1] - a[1]) / gap;
  const out = Math.sqrt(part ** 2 - (reach / 2) ** 2) * side;
  return [
    [a[0] + (dx * reach) / 2 + dy * out, a[1] + (dy * reach) / 2 - dx * out],
    [a[0] + dx * reach, a[1] + dy * reach],
  ];
}

function drawClimber(pose) {
  const point = (index) => [pose[index * 2], pose[index * 2 + 1]];
  const chest = point(0);
  const lean = [point(1)[0] - chest[0], point(1)[1] - chest[1]];
  const length = Math.hypot(...lean);
  const hips = [chest[0] + (lean[0] / length) * SIZE.torso, chest[1] + (lean[1] / length) * SIZE.torso];
  // The head carries on from the spine, tipped a little towards upright.
  const look = [-lean[0] / length, -lean[1] / length - 0.35];
  const tilt = Math.hypot(...look);
  const head = [chest[0] + (look[0] / tilt) * SIZE.neck, chest[1] + (look[1] / tilt) * SIZE.neck];
  const [elbowL, handL] = limb(chest, point(2), SIZE.arm, 1);
  const [elbowR, handR] = limb(chest, point(3), SIZE.arm, -1);
  const [kneeL, footL] = limb(hips, point(4), SIZE.leg, -1);
  const [kneeR, footR] = limb(hips, point(5), SIZE.leg, 1);
  const line = (...points) => `M${points.map((p) => p.map((n) => n.toFixed(1)).join(" ")).join("L")}`;
  const limbs = line(handL, elbowL, chest, elbowR, handR) + line(chest, hips) + line(footL, kneeL, hips, kneeR, footR);
  $$(".limbs", climb).forEach((path) => path.setAttribute("d", limbs));
  $$(".head", climb).forEach((circle) => circle.setAttribute("transform", `translate(${head})`));
  $(".chalk", climb).setAttribute("transform", `translate(${hips})`);
}

// Turns a list of poses into one smooth motion. Anything that stays put between two poses,
// like a hand on a hold, does not drift.
function motion(first, steps) {
  const times = [0];
  const poses = [first];
  for (const [wait, pose] of steps) {
    times.push(times.at(-1) + wait);
    poses.push(pose);
  }
  const speed = poses.map((pose, k) => pose.map((value, i) => {
    if (k === 0 || k === poses.length - 1) return 0;
    const before = (value - poses[k - 1][i]) / (times[k] - times[k - 1]);
    const after = (poses[k + 1][i] - value) / (times[k + 1] - times[k]);
    return before * after <= 0 ? 0 : (2 * before * after) / (before + after);
  }));
  const at = (time) => {
    let k = 1;
    while (k < times.length - 1 && time > times[k]) k += 1;
    const span = times[k] - times[k - 1];
    const t = (time - times[k - 1]) / span;
    return poses[k].map((end, i) => {
      const start = poses[k - 1][i];
      return start * (2 * t ** 3 - 3 * t ** 2 + 1) + speed[k - 1][i] * span * (t ** 3 - 2 * t ** 2 + t)
        + end * (3 * t ** 2 - 2 * t ** 3) + speed[k][i] * span * (t ** 3 - t ** 2);
    });
  };
  return { length: times.at(-1), at };
}
const climbMotions = MOVES.map((steps, index) => motion(STOPS[index], steps));

const climber = { at: 0, goal: 0, busy: false, run: 0 };

// Calls draw(0 to 1) every frame. Resolves false if the climb was stopped meanwhile.
function play(duration, draw) {
  const run = climber.run;
  return new Promise((resolve) => {
    let start;
    requestAnimationFrame(function frame(now) {
      if (run !== climber.run) return resolve(false);
      start ??= now;
      const t = Math.min((now - start) / duration, 1);
      draw(t);
      if (t < 1) requestAnimationFrame(frame);
      else resolve(true);
    });
  });
}

function puff(x, y) {
  $(".puff", climb).animate(
    [{ transform: `translate(${x}px, ${y}px) scale(.5)`, opacity: 0.95 }, { transform: `translate(${x}px, ${y - 14}px) scale(2.2)`, opacity: 0 }],
    { duration: 700, easing: "ease-out" },
  );
}

// Climbs one move up, or the same move backwards.
function climbMove(from, up) {
  const { length, at } = climbMotions[up ? from : from - 1];
  let puffed = !(up && from === 0); // chalk flies when the dyno is caught
  return play(length, (t) => {
    drawClimber(at(length * (up ? t : 1 - t)));
    if (!puffed && t * length > 1010) {
      puffed = true;
      puff(379, 360);
    }
  });
}

// Lets go of the top, lands on the mat, walks back and picks up the start hold.
async function dropToStart() {
  const x = 300;
  const landed = standing(x);
  const squat = [x + 6, MAT - 118, x - 14, MAT - 50, x - 34, MAT - 62, x + 44, MAT - 66, x - 16, MAT, x + 18, MAT];
  if (!(await play(620, (t) => {
    const falling = mix(CHEER, landed, smooth(Math.min(t * 1.6, 1)));
    const rise = (landed[1] - CHEER[1]) * (t * t - smooth(Math.min(t * 1.6, 1)));
    drawClimber(falling.map((value, index) => (index % 2 ? value + rise : value)));
  }))) return false;
  if (!(await play(420, (t) => drawClimber(mix(landed, squat, Math.sin(t * Math.PI)))))) return false;
  climber.at = 0;
  markRoute();
  const walkTo = 604;
  if (!(await play(1100, (t) => {
    const pose = standing(x + (walkTo - x) * t);
    const stride = t * Math.PI * 5;
    const ease = Math.min(1, t * 8, (1 - t) * 8);
    pose[4] -= Math.sin(stride) * 14 * ease;
    pose[6] -= Math.sin(stride) * 14 * ease;
    pose[8] += (11 + Math.sin(stride) * 30) * ease;
    pose[10] -= (11 + Math.sin(stride) * 30) * ease;
    pose[9] -= Math.max(0, Math.cos(stride)) * 14 * ease;
    pose[11] -= Math.max(0, -Math.cos(stride)) * 14 * ease;
    drawClimber(pose);
  }))) return false;
  const pickUp = motion(standing(walkTo), [[380, [604, 558, 596, 632, 534, 514, 554, 514, 592, MAT, 616, MAT]], [380, STOPS[0]]]);
  return play(pickUp.length, (t) => drawClimber(pickUp.at(pickUp.length * t)));
}

const moveButtons = $$("[data-move]", climb);
function markRoute() {
  $$(".beta-line path", climb).forEach((path, index) => path.classList.toggle("is-done", index < climber.at));
  routeHolds.forEach((hold, index) => {
    if (index === climber.at) hold.setAttribute("aria-current", "step");
    else hold.removeAttribute("aria-current");
  });
}
function markButtons() {
  moveButtons[0].disabled = climber.goal === 0;
  moveButtons[1].textContent = climber.goal === TOP ? "Climb again" : "Next move";
}

function hideNote() {
  $$(".note", climb).forEach((note) => note.classList.remove("is-on"));
}
function placeNote() {
  const note = $(".note.is-on", climb);
  if (!note) return;
  const frame = climb.getBoundingClientRect();
  const matrix = gym.getScreenCTM();
  const onScreen = (x, y) => ({ x: x * matrix.a + matrix.e - frame.left, y: y * matrix.d + matrix.f - frame.top });
  const chest = onScreen(STOPS[climber.at][0], STOPS[climber.at][1]);
  if (noteBelow.matches) {
    climbNotes.style.left = climbNotes.style.top = "";
    note.style.setProperty("--from", `${clamp(chest.x - climbNotes.offsetLeft, 24, climbNotes.offsetWidth - 24)}px`);
    note.style.setProperty("--tip", "0%");
    return;
  }
  // The empty part of the climb, up and to the right, always has room for the bubble.
  const corner = onScreen(climber.at === 0 ? 492 : 424, 436); // further right at the start, clear of the beta line
  const top = clamp(chest.y - note.offsetHeight / 2, 8, Math.max(8, corner.y - note.offsetHeight));
  corner.x = Math.min(corner.x, frame.width - climbNotes.offsetWidth - 16);
  climbNotes.style.left = `${corner.x}px`;
  climbNotes.style.top = `${top}px`;
  const above = climber.at === 0; // at the start the climber is underneath the bubble
  note.style.setProperty("--from", above ? `${clamp(chest.x - corner.x, 28, note.offsetWidth - 28)}px` : "0%");
  note.style.setProperty("--tip", above ? "100%" : `${clamp(chest.y - top, 28, note.offsetHeight - 28)}px`);
}
function showNote() {
  hideNote();
  document.getElementById(`note-${climber.at + 1}`).classList.add("is-on");
  placeNote();
}

// Heads for a hold one move at a time. A new goal set in mid-move is picked up when it ends.
async function climbTo(goal, again = false) {
  climber.goal = goal;
  markButtons();
  if (climber.busy) return;
  if (goal === climber.at) return showNote();
  hideNote();
  if (reduced.matches) {
    climber.at = goal;
  } else {
    climber.busy = true;
    if (again && !(await dropToStart())) return;
    while (climber.at !== climber.goal) {
      const step = Math.sign(climber.goal - climber.at);
      if (!(await climbMove(climber.at, step > 0))) return;
      climber.at += step;
      markRoute();
    }
    if (climber.at === TOP && !(await play(260, (t) => drawClimber(mix(STOPS[TOP], CHEER, smooth(t)))))) return;
    climber.busy = false;
  }
  if (reduced.matches) drawClimber(climber.at === TOP ? CHEER : STOPS[climber.at]);
  markRoute();
  showNote();
}

let firstNote = 0;
function stopClimb() {
  clearTimeout(firstNote);
  climber.run += 1; // cancels any leap in progress
  climber.busy = false;
}
function startClimb(delay) {
  stopClimb();
  climber.at = climber.goal = 0;
  hideNote();
  drawClimber(STOPS[0]);
  markRoute();
  markButtons();
  firstNote = setTimeout(() => {
    if (!climber.busy && climber.at === climber.goal) showNote();
  }, delay);
}

routeHolds.forEach((hold, index) => {
  hold.addEventListener("click", () => climbTo(index));
  hold.addEventListener("keydown", (event) => {
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    climbTo(index);
  });
});
function move(step) {
  if (step > 0 && climber.goal === TOP) {
    if (!climber.busy) climbTo(0, true);
    return;
  }
  climbTo(clamp(climber.goal + step, 0, TOP));
}
moveButtons.forEach((button) => button.addEventListener("click", () => move(Number(button.dataset.move))));
climb.addEventListener("keydown", (event) => {
  const step = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 }[event.key];
  if (!step) return;
  event.preventDefault();
  if (step < 0 || climber.goal < TOP) move(step);
});
window.addEventListener("resize", placeNote);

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
startClimb(0);
sync(false);
