/* Small helpers shared by every other script: ids, dates, and the shape of a program.
   Nothing here reads or saves anything. */
window.RIUP = {};
(() => {
  "use strict";

  const clone = (value) => (value == null ? null : JSON.parse(JSON.stringify(value)));
  const newId = () => `i${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
  const find = (list, id) => list.find((item) => item.id === id) ?? null;
  const sameName = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();
  const sameEmail = (a, b) => a.toLowerCase() === b.toLowerCase();

  // Runs go once nobody has asked for it again for a moment, such as after typing.
  const afterPause = (go, wait = 450) => {
    let timer;
    return () => { clearTimeout(timer); timer = setTimeout(go, wait); };
  };

  /* ----- Dates ----- */

  // Days are local "YYYY-MM-DD" strings, so they roll over at the user's midnight.
  const toKey = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const toDate = (key) => { const [y, m, d] = key.split("-").map(Number); return new Date(y, m - 1, d); };
  const today = () => toKey(new Date());
  const addDays = (key, n) => { const d = toDate(key); d.setDate(d.getDate() + n); return toKey(d); };
  const daysBetween = (a, b) => Math.round((toDate(b) - toDate(a)) / 864e5);
  const mondayOf = (key) => addDays(key, -((toDate(key).getDay() + 6) % 7));
  const monday = () => mondayOf(today());

  // A repeatable 0 to 1 number for a piece of text, so sample history looks the same on every visit.
  const rand = (text) => {
    let n = 2166136261;
    for (const c of text) n = Math.imul(n ^ c.charCodeAt(0), 16777619);
    n = Math.imul(n ^ (n >>> 15), 2246822507);
    n = Math.imul(n ^ (n >>> 13), 3266489909);
    return ((n ^ (n >>> 16)) >>> 0) / 2 ** 32;
  };

  /* ----- What a day is made of ----- */

  const SLOTS = [["breakfast", "Breakfast"], ["lunch", "Lunch"], ["snack", "Snack"], ["dinner", "Dinner"]];
  const DAY_TAGS = SLOTS.map(([, label]) => label);
  // "8-10", "45 sec" and "400 m" typed as plain reps are understood as what they are.
  const readReps = (value) => {
    const said = String(value).trim();
    const range = said.match(/^(\d+)\s*(?:-|\u2013|to)\s*(\d+)$/i);
    if (range) return { reps: `${range[1]}-${range[2]}`, unit: "range" };
    const measured = said.match(/^(\d+(?:\.\d+)?)\s*(s|secs?|seconds?|mins?|minutes?|mi|miles?|m|meters?)$/i);
    if (!measured) return { reps: said, unit: "reps" };
    const word = measured[2].toLowerCase();
    return { reps: measured[1], unit: word[0] === "s" ? "sec" : word.startsWith("min") ? "min" : word.startsWith("mi") ? "mi" : "m" };
  };
  // Workouts saved before blocks, groups and units existed are read as one main block, with weights in lb.
  const asExercise = (x) => (x.unit ? x : { id: x.id, exercise: x.exercise, sets: x.sets, ...readReps(x.reps), load: x.weight ?? null, loadUnit: "lb", rest: null, note: "", block: "main", group: null });
  const asWorkout = (w) => ({ ...w, exercises: w.exercises.map(asExercise), groups: w.groups ?? [] });
  const exercisesOf = (day) => (day?.sessions ?? []).flatMap((w) => w.exercises);
  const isBlank = (day) => !day || !(day.rest || day.sessions.length || day.meals || day.tasks);
  // Repeats a block of days to fill the requested number of weeks.
  function fitDays(days, weeks) {
    return Array.from({ length: weeks * 7 }, (_, i) => clone(days[i % days.length]));
  }

  // The records directly inside a day, session, meal plan, task list or library item, and all of them at any depth.
  const childrenOf = (r) => [r.sessions, r.exercises, r.groups, r.items, r.meals, r.tasks].flat().filter(Boolean);
  const allIn = (r) => childrenOf(r).flatMap((child) => [child, ...allIn(child)]);
  // What a record was first copied from. A copy has its own id, and keeps the original's in sourceId.
  const originOf = (r) => r.sourceId ?? r.id;
  // Everything a client can check off on a day, per pillar. A check-in lists them as "x:", "m:" or "t:" and the id.
  const checkables = (day) => ({
    training: exercisesOf(day).map((x) => ["x", x]),
    nutrition: (day?.meals?.items ?? []).map((m) => ["m", m]),
    tasks: (day?.tasks?.tasks ?? []).map((t) => ["t", t])
  });

  // The plan itself as text, without ids and dates, to tell whether two days or programs say the same thing.
  const BOOKKEEPING = new Set(["id", "sourceId", "weekId", "weekList", "createdAt", "updatedAt"]);
  const planOf = (v) => {
    if (Array.isArray(v)) return v.map(planOf);
    if (!v || typeof v !== "object") return v;
    const plain = Object.fromEntries(Object.keys(v).filter((key) => !BOOKKEEPING.has(key)).sort().map((key) => [key, planOf(v[key])]));
    // An exercise points to its group by id. Its place in the list says the same.
    if (v.groups) plain.exercises.forEach((x, i) => { if (x.group) x.group = v.groups.findIndex((g) => g.id === v.exercises[i].group) + 1; });
    return plain;
  };
  const planText = (value) => JSON.stringify(planOf(value));

  /* ----- When a program runs ----- */

  // Weeks run Monday to Sunday. A program that begins mid-week keeps its real first day in "first".
  const dayOne = (p) => p.first ?? p.start;
  const fullEnd = (p) => addDays(p.start, p.weeks * 7 - 1);
  // A program that made way for another one keeps all its days, and the last one that counts in "end".
  const endOf = (p) => (p.end && p.end < fullEnd(p) ? p.end : fullEnd(p));

  RIUP.utils = {
    clone, newId, find, afterPause, sameName, sameEmail, toKey, toDate, today, addDays, daysBetween, mondayOf, monday, rand,
    SLOTS, DAY_TAGS, readReps, asExercise, asWorkout, exercisesOf, isBlank, fitDays, childrenOf, allIn, originOf, checkables, planText,
    dayOne, fullEnd, endOf
  };
})();
