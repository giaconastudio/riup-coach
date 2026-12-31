/* The RIUP Exercise Finder page. Searching and showing exercises is shared, in js/exercises.js. Saving favorites is in js/data.js. */
(() => {
  "use strict";

  const { getExercise } = RIUP.api;
  const { make, findExercises, listFields, makeImage, makeThumb, makeDetails } = RIUP.exercises;
  const { getFavoriteExercises, toggleFavoriteExercise } = RIUP.data;

  // The parts of the page we work with
  const form = document.getElementById("finderForm");
  const input = document.getElementById("finderInput");
  const button = document.getElementById("finderButton");
  const message = document.getElementById("finderMessage");
  const results = document.getElementById("finderResults");
  const favorites = document.getElementById("finderFavorites");
  const noFavorites = document.getElementById("noFavorites");
  const dialog = document.getElementById("finderDialog");
  const detailName = document.getElementById("detailName");
  const detailBody = document.getElementById("detailBody");

  /* ----- Searching ----- */

  const DEFAULT_SEARCH = "squat"; // shown when the page opens

  const search = async (term, onRaw) => {
    results.replaceChildren(); // clear the old results

    if (!term) {
      message.textContent = "Type an exercise to search.";
      input.focus();
      return;
    }

    message.textContent = "Searching...";
    button.disabled = true;
    const answer = await findExercises(term, onRaw); // never throws: a failure comes back as a message
    button.disabled = false;
    message.textContent = answer.message;

    const exercises = listFields(answer.exercises);

    // Rows and favorites know an exercise by its wgerId, because a saved favorite has an id of its own.
    results.append(...exercises.map((exercise) => makeRow({ ...exercise, wgerId: exercise.id })));
    showStars();
  };

  form.addEventListener("submit", (event) => {
    event.preventDefault(); // don't reload the page
    search(input.value.trim());
  });

  /* ----- Rows ----- */

  function makeRow(exercise) {
    const row = make("li", "finder-row");

    // The main part of the row is a button, so it works with the keyboard too.
    const open = make("button", "finder-open");
    open.type = "button";
    open.setAttribute("aria-haspopup", "dialog");
    const words = make("span", "finder-words");
    words.append(make("strong", "", exercise.name), make("span", "info-tag", exercise.category));
    open.append(makeThumb(exercise), words);
    open.addEventListener("click", () => showDetails(exercise));

    const star = make("button", "icon-btn finder-star");
    star.type = "button";
    star.dataset.wgerId = exercise.wgerId;
    star.setAttribute("aria-label", `Favorite ${exercise.name}`);
    star.innerHTML = '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4l2.500 5.200 5.700.7-4.200 3.900 1.100 5.700-5.100-2.800-5.100 2.800 1.100-5.700-4.200-3.900 5.700-.7z"/></svg>';
    star.addEventListener("click", () => {
      const wasFavorite = favorites.contains(row);
      if (!toggleFavoriteExercise(exercise)) return; // it couldn't be saved, and a message already says so
      drawFavorites();
      if (wasFavorite) favorites.focus(); // the row with the pressed star is gone
    });

    row.append(open, star);
    return row;
  }

  /* ----- Details ----- */

  // Rows don't hold a description, so the details need a second request.
  const showDetails = async (exercise) => {
    const box = make("div", "finder-details"); // a new box each time, so a late answer can't end up under another exercise
    detailName.textContent = exercise.name;
    detailBody.replaceChildren(box);
    if (exercise.image) box.before(makeImage(exercise, "exercise-image"));
    box.append(make("p", "hint", "Loading details..."));
    dialog.showModal();
    detailBody.scrollTop = 0;
    try {
      const full = await getExercise(exercise.wgerId);
      box.replaceChildren(make("span", "info-tag", full.category), ...makeDetails(full));
    } catch (error) {
      console.error("Loading exercise details failed:", error);
      box.replaceChildren(make("p", "hint", "We couldn't load the details. Close this and open it to try again."));
    }
  };
  // A click on the dimmed page around the dialog closes it. The Close button and Escape already do.
  dialog.addEventListener("click", (event) => { if (event.target === dialog) dialog.close(); });

  /* ----- Favorites ----- */

  // Fills in the stars of exercises that are favorites.
  function showStars() {
    const saved = getFavoriteExercises().map((favorite) => String(favorite.wgerId));
    document.querySelectorAll(".finder-star").forEach((star) => star.setAttribute("aria-pressed", String(saved.includes(star.dataset.wgerId))));
  }
  function drawFavorites() {
    const saved = getFavoriteExercises();
    noFavorites.hidden = saved.length > 0;
    favorites.replaceChildren(...saved.map(makeRow));
    showStars();
  }

  drawFavorites();
  window.addEventListener("storage", drawFavorites); // a favorite changed in another tab
  search(DEFAULT_SEARCH);
})();
