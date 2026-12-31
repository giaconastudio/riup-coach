/* Exercises from the exercise database, for the Programming library, the day editor and the Exercise Finder:
   searching with a message for every outcome, thumbnails and details. The requests are in js/api.js. */
(() => {
  "use strict";

  // Makes an element with a class and text. textContent shows text as it is, so it can never run as code.
  const make = (tag, className, text = "") => {
    const element = document.createElement(tag);
    element.className = className;
    element.textContent = text;
    return element;
  };

  // Searches the database. Always answers with { exercises, message, failed }, also when something goes wrong.
  // onRaw: see searchExercises in js/api.js.
  const NOTHING_TYPED = "Type an exercise to search.";
  const findExercises = async (term, onRaw) => {
    if (!term) return { exercises: [], message: NOTHING_TYPED };
    try {
      const { total, exercises } = await RIUP.api.searchExercises(term, onRaw); // wait for the answer
      if (!exercises.length) return { exercises, message: `No exercises found for ${term}.` };
      const many = total > exercises.length ? `Showing the first ${exercises.length} of ${total} exercises` : `${total} ${total === 1 ? "exercise" : "exercises"}`;
      return { exercises, message: `${many} for ${term}.` };
    } catch (error) {
      console.error("Exercise search failed:", error);
      return { exercises: [], message: "We couldn't reach the exercise library. Check your connection and try again.", failed: true };
    }
  };

  // Only the fields a list needs. id is the exercise's number at wger.
  const listFields = (exercises) => exercises.map(({ wgerId, name, category, image, muscles }) => ({ id: wgerId, name, category, image, muscles }));

  // The picture of an exercise. One that can't be loaded takes itself away.
  const makeImage = (exercise, className) => {
    const image = make("img", className);
    image.src = exercise.image;
    image.alt = "";
    image.draggable = false; // so dragging a row doesn't drag just its picture
    image.addEventListener("error", () => image.remove());
    return image;
  };
  // A small square with the picture, or a barbell when there is none.
  const makeThumb = (exercise) => {
    const thumb = make("span", "exercise-thumb");
    thumb.innerHTML = '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7v10M4 9v6M17 7v10M20 9v6M7 12h10"/></svg>';
    if (exercise.image) {
      const image = makeImage(exercise, "");
      image.loading = "lazy"; // only load pictures that are scrolled to
      thumb.append(image);
    }
    return thumb;
  };
  // Muscles and description, as elements to put on the page.
  const makeDetails = (exercise) => [
    make("h3", "", "Muscles worked"),
    make("p", "", exercise.muscles.join(", ") || "Not listed."),
    ...(exercise.otherMuscles.length ? [make("p", "hint", `Also: ${exercise.otherMuscles.join(", ")}`)] : []),
    make("h3", "", "Description"),
    make("p", "exercise-text", exercise.description || "No description yet.")
  ];
  const makeCredit = () => {
    const credit = make("p", "hint exercise-credit", "Exercise data from ");
    const link = make("a", "", "wger.de");
    Object.assign(link, { href: "https://wger.de", target: "_blank", rel: "noopener" });
    credit.append(link);
    return credit;
  };

  RIUP.exercises = { make, findExercises, listFields, makeImage, makeThumb, makeDetails, makeCredit };
})();
