/* The only file that talks to other services over the internet. Pages call RIUP.api and never use fetch directly.
   Each function returns plain data in the shapes of DATA_MODEL.md, and throws an error when the request fails.

   Keep secret keys out of this file: everyone who opens the app can read it. Calls that need one go through the backend. */
(() => {
  "use strict";

  // Asks for a web address and returns the JSON it answers with.
  const getJson = async (url) => {
    const response = await fetch(url, { signal: AbortSignal.timeout(20000) }); // give up after 20 seconds
    if (!response.ok) throw new Error(`Request failed with status ${response.status}: ${url}`); // fetch doesn't do this itself
    return response.json();
  };

  /* ----- wger: a free exercise database. All its addresses: https://wger.de/api/v2/schema/ui/ ----- */

  const WGER = "https://wger.de/api/v2";
  const ENGLISH = 2; // wger's number for English
  const MOST = 100;  // the most results to ask for at once

  // wger descriptions are HTML. This keeps only the text, so nothing in them can run on our page.
  const htmlToText = (html) => {
    const lines = html.replace(/<\/(p|li)>|<br\s*\/?>/gi, "$&\n");
    const text = new DOMParser().parseFromString(lines, "text/html").body.textContent;
    return text.replace(/\s*\n\s*/g, "\n").trim();
  };
  const muscleNames = (muscles) => muscles.map((muscle) => muscle.name_en || muscle.name);

  // Turns one wger exercise into the few fields we use.
  const asExercise = (info) => {
    const english = info.translations.find((t) => t.language === ENGLISH) ?? info.translations[0];
    const picture = info.images.find((image) => image.is_main) ?? info.images[0];
    return {
      wgerId: info.id,
      name: english?.name ?? "Unnamed exercise",
      category: info.category?.name ?? "",
      image: picture?.thumbnails?.medium ?? picture?.image ?? "",
      description: htmlToText(english?.description ?? ""),
      muscles: muscleNames(info.muscles),
      otherMuscles: muscleNames(info.muscles_secondary)
    };
  };

  // Exercises whose name matches the text. total can be more than the number of exercises returned.
  // The same search is only sent once per session: answers are kept, and a search that is still running is shared.
  // onRaw(data), optional: gets wger's answer exactly as it came in. Such a search is always sent, as kept answers aren't raw.
  const running = new Map();
  const searchExercises = async (text, onRaw) => {
    const term = text.trim().toLowerCase();
    if (onRaw) return askWger(term, onRaw);
    const kept = RIUP.data.getKeptSearch(term);
    if (kept) return kept;
    if (!running.has(term)) running.set(term, askWger(term).finally(() => running.delete(term)));
    return running.get(term);
  };
  const askWger = async (term, onRaw) => {
    const query = new URLSearchParams({ name__search: term, language__code: "en", limit: MOST });
    const data = await getJson(`${WGER}/exerciseinfo/?${query}`);
    onRaw?.(data);
    const answer = { total: data.count, exercises: data.results.map(asExercise) };
    RIUP.data.keepSearch(term, answer);
    return answer;
  };
  // One exercise, by its wger number.
  const getExercise = async (wgerId) => asExercise(await getJson(`${WGER}/exerciseinfo/${wgerId}/`));

  RIUP.api = { searchExercises, getExercise };
})();
