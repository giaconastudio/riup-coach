/* The RIUP Exercise Finder page. The search itself is in js/api.js, saving favorites is in js/data.js. */
(() => {
  "use strict";

  const { searchExercises, getExercise } = RIUP.api;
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

  // Makes an element with a class and text. textContent shows text as it is, so it can never run as code.
  const make = (tag, className, text = "") => {
    const element = document.createElement(tag);
    element.className = className;
    element.textContent = text;
    return element;
  };

  /* ----- Searching ----- */

  const search = async () => {
    const term = input.value.trim();
    results.replaceChildren(); // clear the old results

    if (!term) {
      message.textContent = "Type an exercise to search.";
      input.focus();
      return;
    }

    message.textContent = "Searching...";
    button.disabled = true;
    try {
      const { total, exercises } = await searchExercises(term); // wait for the answer
      if (exercises.length === 0) {
        message.textContent = `No exercises found for ${term}.`;
        return; // finally still runs
      }
      const many = total > exercises.length ? `Showing the first ${exercises.length} of ${total} exercises` : `${total} ${total === 1 ? "exercise" : "exercises"}`;
      message.textContent = `${many} for ${term}.`;
      results.append(...exercises.map(makeRow));
      showStars();
    } catch (error) {
      console.error("Exercise search failed:", error);
      message.textContent = "We couldn't reach the exercise library. Check your connection and try again.";
    } finally {
      button.disabled = false; // runs whether it worked or not
    }
  };

  form.addEventListener("submit", (event) => {
    event.preventDefault(); // don't reload the page
    search();
  });

  /* ----- Rows ----- */

  // The path is drawn by us, never text from wger, so innerHTML is safe here.
  const icon = (path) => `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg>`;
  const BARBELL = "M7 7v10M4 9v6M17 7v10M20 9v6M7 12h10";
  const STAR = "M12 4l2.500 5.200 5.700.7-4.200 3.900 1.100 5.700-5.100-2.800-5.100 2.800 1.100-5.700-4.200-3.900 5.700-.7z";

  const makeImage = (exercise, className) => {
    const image = make("img", className);
    image.src = exercise.image;
    image.alt = "";
    return image;
  };

  // The square on the left: the picture, or a barbell when there is none.
  const makeThumb = (exercise) => {
    const thumb = make("span", "finder-thumb");
    thumb.innerHTML = icon(BARBELL);
    if (exercise.image) {
      const image = makeImage(exercise, "");
      image.loading = "lazy"; // only load pictures that are scrolled to
      image.addEventListener("error", () => image.remove()); // the barbell behind it shows again
      thumb.append(image);
    }
    return thumb;
  };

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
    star.innerHTML = icon(STAR);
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

  // Search results already hold their details. A saved favorite doesn't, so it needs a second request.
  const showDetails = async (exercise) => {
    const box = make("div", "finder-details"); // a new box each time, so a late answer can't end up under another exercise
    detailName.textContent = exercise.name;
    detailBody.replaceChildren(box);
    if (exercise.image) {
      const image = makeImage(exercise, "finder-image");
      image.addEventListener("error", () => image.remove());
      box.before(image);
    }
    box.append(make("p", "hint", "Loading details..."));
    dialog.showModal();
    detailBody.scrollTop = 0;
    try {
      const full = exercise.description === undefined ? await getExercise(exercise.wgerId) : exercise;
      box.replaceChildren(
        make("span", "info-tag", full.category),
        make("h3", "", "Muscles worked"),
        make("p", "", full.muscles.join(", ") || "Not listed."),
        ...(full.otherMuscles.length ? [make("p", "hint", `Also: ${full.otherMuscles.join(", ")}`)] : []),
        make("h3", "", "Description"),
        make("p", "finder-text", full.description || "No description yet.")
      );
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
})();
