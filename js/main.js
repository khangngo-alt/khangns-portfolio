// Nothing in this file needs editing.

// Opens and closes the menu on phones and tablets.
const button = document.querySelector(".menu-button");
const nav = document.querySelector(".site-nav");

function setMenu(open) {
  nav.classList.toggle("is-open", open);
  button.setAttribute("aria-expanded", String(open));
}

document.documentElement.classList.add("js");

// The button is only useful on narrow screens, where the menu is collapsed.
const narrow = window.matchMedia("(max-width: 60rem)");
function updateButton() {
  button.hidden = !narrow.matches;
  setMenu(false);
}
narrow.addEventListener("change", updateButton);
updateButton();

button.addEventListener("click", () => setMenu(!nav.classList.contains("is-open")));
nav.addEventListener("click", (event) => {
  if (event.target.closest("a")) setMenu(false);
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && nav.classList.contains("is-open")) {
    setMenu(false);
    button.focus();
  }
});

// Lets Escape hide the Projects submenu until the pointer or keyboard focus leaves it.
document.querySelectorAll(".has-submenu").forEach((item) => {
  const reset = () => item.classList.remove("is-dismissed");
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !narrow.matches) item.classList.add("is-dismissed");
  });
  item.addEventListener("mouseenter", reset);
  item.addEventListener("focusin", (event) => {
    if (!item.contains(event.relatedTarget)) reset();
  });
});

// Gallery viewer: opens a photo full screen. Without JavaScript, the link opens the image itself.
const zoomLinks = document.querySelectorAll("a.zoom");
if (zoomLinks.length) {
  const viewer = document.createElement("dialog");
  viewer.className = "viewer";
  viewer.setAttribute("aria-label", "Photo viewer");
  viewer.innerHTML = `
    <div class="viewer-bar">
      <p></p>
      <button class="viewer-zoom" type="button" aria-pressed="false">Zoom in</button>
      <button class="viewer-close" type="button">Close</button>
    </div>
    <div class="viewer-stage"><img alt=""></div>`;
  document.body.append(viewer);

  const caption = viewer.querySelector("p");
  const zoomButton = viewer.querySelector(".viewer-zoom");
  const stage = viewer.querySelector(".viewer-stage");
  const photo = viewer.querySelector("img");

  // x and y say which part of the photo to centre on, from 0 to 1.
  function setZoom(on, x = 0.5, y = 0.5) {
    viewer.classList.toggle("is-zoomed", on);
    zoomButton.setAttribute("aria-pressed", String(on));
    zoomButton.textContent = on ? "Zoom out" : "Zoom in";
    if (on) {
      stage.scrollLeft = x * stage.scrollWidth - stage.clientWidth / 2;
      stage.scrollTop = y * stage.scrollHeight - stage.clientHeight / 2;
    }
  }

  zoomLinks.forEach((link) => {
    link.addEventListener("click", (event) => {
      // Leave "open in new tab" clicks alone.
      if (event.metaKey || event.ctrlKey || event.shiftKey) return;
      event.preventDefault();
      photo.src = link.href;
      photo.alt = link.querySelector("img").alt;
      caption.textContent = link.closest("figure")?.querySelector("figcaption")?.textContent ?? "";
      setZoom(false);
      viewer.showModal();
    });
  });

  zoomButton.addEventListener("click", () => setZoom(!viewer.classList.contains("is-zoomed")));
  viewer.querySelector(".viewer-close").addEventListener("click", () => viewer.close());
  stage.addEventListener("click", (event) => {
    if (event.target !== photo) return viewer.close();
    if (viewer.classList.contains("is-zoomed")) return setZoom(false);
    // The photo is centred inside a larger box, so work out where it really is.
    const box = photo.getBoundingClientRect();
    const scale = Math.min(box.width / photo.naturalWidth, box.height / photo.naturalHeight);
    const x = (event.clientX - box.left - box.width / 2) / (photo.naturalWidth * scale) + 0.5;
    const y = (event.clientY - box.top - box.height / 2) / (photo.naturalHeight * scale) + 0.5;
    if (x < 0 || x > 1 || y < 0 || y > 1) return viewer.close();
    setZoom(true, x, y);
  });
}
