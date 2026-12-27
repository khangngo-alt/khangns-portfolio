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
  if (event.key === "Escape" && openPage) closePage();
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

// ---------- Climber: a stick figure that dynos up the burgundy climb ----------
const climb = $(".climb");
const gym = $(".gym");
const climbNotes = $(".climb .notes");
const routeHolds = $$(".route-hold");
const grips = routeHolds.map((hold) => {
  const { e, f } = hold.transform.baseVal.consolidate().matrix;
  return { x: e, y: f };
});
const TOP = grips.length - 1;
const MAT = 728; // height of the crash mat in the drawing
const noteBelow = window.matchMedia("(max-width: 60rem), (max-aspect-ratio: 5/4)"); // must match beta.css

// Each pose lists joints measured from the point being gripped, for a climber facing right:
// head, shoulders, hips, then elbow and hand twice, then knee and foot twice.
const POSES = {
  hang: [0, 34, 0, 52, 0, 98, -15, 27, -8, 2, 15, 27, 8, 2, -11, 126, -9, 156, 12, 124, 8, 153],
  load: [-25, 41, -30, 59, -44, 97, -21, 30, -8, 2, -10, 34, 8, 2, -13, 101, -28, 131, -20, 113, -40, 143],
  fly: [-8, 36, -18, 53, -38, 94, -9, 27, 0, 2, -44, 50, -50, 24, -60, 116, -84, 134, -29, 124, -54, 146],
  cheer: [2, 34, 0, 52, 0, 98, -15, 27, -8, 2, 28, 40, 38, 10, -14, 124, -20, 152, 14, 124, 16, 154],
  stand: [0, 34, 0, 52, 0, 98, -14, 74, -18, 96, 14, 74, 18, 96, -7, 126, -10, 156, 7, 126, 10, 156],
  squat: [4, 66, 0, 84, -10, 120, -22, 98, -4, 114, 20, 98, 26, 116, 12, 128, -8, 156, 18, 130, 6, 156],
};
const mix = (a, b, t) => a.map((value, index) => value + (b[index] - value) * t);
const smooth = (t) => t * t * (3 - 2 * t);

// Draws a pose hanging from (x, y). `turn` swings the body around the hands, in radians.
function drawClimber(pose, { x, y }, facing = 1, turn = 0) {
  const joint = [];
  for (let index = 0; index < pose.length; index += 2) {
    const px = pose[index] * facing;
    const py = pose[index + 1];
    joint.push([x + px * Math.cos(turn) - py * Math.sin(turn), y + px * Math.sin(turn) + py * Math.cos(turn)]);
  }
  const [head, chest, hips, elbowA, handA, elbowB, handB, kneeA, footA, kneeB, footB] = joint;
  const line = (...points) => `M${points.map((point) => point.map((n) => n.toFixed(1)).join(" ")).join("L")}`;
  const limbs = line(handA, elbowA, chest, elbowB, handB) + line(chest, hips) + line(footA, kneeA, hips, kneeB, footB);
  $$(".limbs", climb).forEach((path) => path.setAttribute("d", limbs));
  $$(".head", climb).forEach((circle) => circle.setAttribute("transform", `translate(${head})`));
  $(".chalk", climb).setAttribute("transform", `translate(${hips})`);
}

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

// One dyno: coil, leap along an arc, catch, swing to a stop.
async function leap(from, to, startPose = POSES.hang) {
  const facing = Math.sign(to.x - from.x) || 1;
  const lift = to.y < from.y ? 34 : 60;
  const coil = startPose === POSES.hang ? POSES.load : POSES.squat;
  if (!(await play(300, (t) => drawClimber(mix(startPose, coil, smooth(t)), from, facing)))) return false;
  const flew = await play(430, (t) => {
    const spot = { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t - lift * 4 * t * (1 - t) };
    drawClimber(mix(coil, POSES.fly, smooth(Math.min(t * 2.5, 1))), spot, facing);
  });
  if (!flew) return false;
  $(".puff", climb).animate(
    [{ transform: `translate(${to.x}px, ${to.y}px) scale(.4)`, opacity: 0.95 }, { transform: `translate(${to.x}px, ${to.y - 12}px) scale(1.9)`, opacity: 0 }],
    { duration: 650, easing: "ease-out" },
  );
  return play(620, (t) => {
    const swing = -facing * 0.5 * Math.sin(t * Math.PI * 2.5) * (1 - t) ** 1.5;
    drawClimber(mix(POSES.fly, POSES.hang, smooth(Math.min(t * 3, 1))), to, facing, swing);
  });
}

// Lets go of the top, lands on the mat, then jumps back onto the first hold.
async function dropToStart() {
  const from = grips[climber.at];
  const ground = { x: from.x, y: MAT - 156 };
  const fall = await play(620, (t) => drawClimber(mix(POSES.cheer, POSES.stand, smooth(t)), { x: from.x, y: from.y + (ground.y - from.y) * t * t }));
  if (!fall) return false;
  if (!(await play(160, (t) => drawClimber(mix(POSES.stand, POSES.squat, smooth(t)), ground)))) return false;
  if (!(await play(260, (t) => drawClimber(mix(POSES.squat, POSES.stand, smooth(t)), ground)))) return false;
  climber.at = 0;
  markRoute();
  return leap(ground, grips[0], POSES.stand);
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
  const spot = { x: grips[climber.at].x * matrix.a + matrix.e - frame.left, y: grips[climber.at].y * matrix.d + matrix.f - frame.top };
  if (noteBelow.matches) {
    climbNotes.style.left = climbNotes.style.top = "";
    note.style.setProperty("--from", `${clamp(spot.x - climbNotes.offsetLeft, 24, climbNotes.offsetWidth - 24)}px`);
    note.style.setProperty("--tip", "0%");
    return;
  }
  // The bubble opens towards the outside of the wall, so it never covers the climb.
  const right = grips[climber.at].x > 320;
  const gap = (climber.at === TOP ? 148 : 78) * matrix.a; // the top bubble also clears the holds below it
  const middle = spot.y + 60 * matrix.d; // level with the climber's chest
  const top = clamp(middle - note.offsetHeight / 2, 8, frame.height - note.offsetHeight - 16);
  climbNotes.style.left = `${right ? spot.x + gap : spot.x - gap - climbNotes.offsetWidth}px`;
  climbNotes.style.top = `${top}px`;
  note.style.setProperty("--from", right ? "0%" : "100%");
  note.style.setProperty("--tip", `${clamp(middle - top, 28, note.offsetHeight - 28)}px`);
}
function showNote() {
  hideNote();
  document.getElementById(`note-${climber.at + 1}`).classList.add("is-on");
  placeNote();
}

// Heads for a hold one dyno at a time. A new goal set in mid-air is picked up after the catch.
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
      const from = grips[climber.at];
      const step = Math.sign(climber.goal - climber.at);
      if (!(await leap(from, grips[climber.at + step]))) return;
      climber.at += step;
      markRoute();
    }
    if (climber.at === TOP && !(await play(260, (t) => drawClimber(mix(POSES.hang, POSES.cheer, smooth(t)), grips[TOP])))) return;
    climber.busy = false;
  }
  if (reduced.matches) drawClimber(climber.at === TOP ? POSES.cheer : POSES.hang, grips[climber.at]);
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
  drawClimber(POSES.hang, grips[0]);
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
startClimb(0);
sync(false);
