// Opens and closes the menu on phones and tablets. Nothing here needs editing.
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
