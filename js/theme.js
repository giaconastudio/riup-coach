/* Light or dark mode. Loads in the <head>, right after js/data.js, so a page never shows the wrong one first.
   The colors of both are at the top of css/styles.css. */
(() => {
  "use strict";

  const { getTheme, saveTheme } = RIUP.data;
  const root = document.documentElement;
  const computerIsLight = matchMedia("(prefers-color-scheme: light)");

  const show = (theme) => {
    root.dataset.theme = theme;
    // The browser's own bar around the page, on phones
    document.querySelector('meta[name="theme-color"]').content = getComputedStyle(root).getPropertyValue("--background").trim();
  };
  // What the coach picked, or else what the computer is set to.
  const showCurrent = () => show(getTheme() ?? (computerIsLight.matches ? "light" : "dark"));

  const toggle = () => {
    const theme = root.dataset.theme === "light" ? "dark" : "light";
    show(theme); // also when it can't be saved
    saveTheme(theme);
  };

  showCurrent();
  computerIsLight.addEventListener("change", showCurrent);
  window.addEventListener("storage", showCurrent); // picked in another tab
  window.addEventListener("pageshow", (e) => { if (e.persisted) showCurrent(); }); // the back button

  RIUP.theme = { toggle };
})();
