/* RIUP Coach. One script for every page; <body data-page> picks which one runs.
   Everything is saved in localStorage under "riup." keys. */
(() => {
  "use strict";

  /* ================= Helpers ================= */

  const $ = (id) => document.getElementById(id);
  const esc = (value) => String(value).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  const clone = (value) => (value == null ? null : JSON.parse(JSON.stringify(value)));
  const newId = () => `i${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
  const firstName = (client) => client.name.split(" ")[0];
  // Only clients with a photo get a picture. Without one, nothing takes its place.
  const avatar = (client) => (client.photo ? `<img class="avatar" src="${esc(client.photo)}" alt="">` : "");
  // A photo that can't be loaded is removed, so it doesn't leave a broken image behind.
  document.addEventListener("error", (e) => { if (e.target.matches?.("img.avatar")) e.target.remove(); }, true);
  const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

  // Days are local "YYYY-MM-DD" strings, so they roll over at the user's midnight.
  const toKey = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const toDate = (key) => { const [y, m, d] = key.split("-").map(Number); return new Date(y, m - 1, d); };
  const today = () => toKey(new Date());
  const addDays = (key, n) => { const d = toDate(key); d.setDate(d.getDate() + n); return toKey(d); };
  const daysBetween = (a, b) => Math.round((toDate(b) - toDate(a)) / 864e5);
  const mondayOf = (key) => addDays(key, -((toDate(key).getDay() + 6) % 7));
  const monday = () => mondayOf(today());
  const fmt = (key, options) => toDate(key).toLocaleDateString("en-US", options);
  const shortDate = (key) => fmt(key, { month: "short", day: "numeric" });
  const dayDate = (key) => fmt(key, { weekday: "short", month: "short", day: "numeric" });

  const ago = (time) => {
    const minutes = Math.round((Date.now() - time) / 6e4);
    if (minutes < 1) return "Just now";
    if (minutes < 60) return `${minutes} min ago`;
    const days = daysBetween(toKey(new Date(time)), today());
    if (days === 0) return `${Math.floor(minutes / 60)} h ago`;
    return days === 1 ? "Yesterday" : `${days} days ago`;
  };

  // A repeatable 0 to 1 number for a piece of text, so sample history looks the same on every visit.
  const rand = (text) => {
    let n = 2166136261;
    for (const c of text) n = Math.imul(n ^ c.charCodeAt(0), 16777619);
    n = Math.imul(n ^ (n >>> 15), 2246822507);
    n = Math.imul(n ^ (n >>> 13), 3266489909);
    return ((n ^ (n >>> 16)) >>> 0) / 2 ** 32;
  };

  const PATHS = {
    close: "M6 6l12 12M18 6L6 18",
    gear: "M12 5.5a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zM12 10a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M18.7 5.3l-2.1 2.1M7.4 16.6l-2.1 2.1",
    copy: "M8 11a3 3 0 0 1 3-3h6a3 3 0 0 1 3 3v6a3 3 0 0 1-3 3h-6a3 3 0 0 1-3-3zM16 5a2 2 0 0 0-2-2H6a3 3 0 0 0-3 3v8a2 2 0 0 0 2 2",
    train: "M7 7v10M4 9v6M17 7v10M20 9v6M7 12h10",
    eat: "M7 3v7a2 2 0 0 1-4 0V3M5 12v9M5 3v5M17 3c-2 1-3 4-3 7 0 2 1 3 3 3v8",
    tasks: "M4 6l1.5 1.5L8 5M4 12l1.5 1.5L8 11M4 18l1.5 1.5L8 17M12 6h8M12 12h8M12 18h8",
    edit: "M4 20l1-4L16 5l3 3L8 19z",
    check: "M5 12.5l4.5 4.5L19 7.5",
    trash: "M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13",
    grip: "M5 8h14M5 12h14M5 16h14",
    back: "M14 6l-6 6 6 6",
    chevron: "M6 9l6 6 6-6",
    search: "M17 11a6 6 0 1 1-12 0 6 6 0 0 1 12 0zM16 16l4.500 4.500",
    star: "M12 4l2.500 5.200 5.700.7-4.200 3.900 1.100 5.700-5.100-2.800-5.100 2.800 1.100-5.700-4.200-3.900 5.700-.7z",
    more: "M5 12h.1M12 12h.1M19 12h.1",
    flag: "M6 21V4M6 5c4-2 7 2 12 0v9c-5 2-8-2-12 0",
    plus: "M12 5v14M5 12h14"
  };
  const icon = (name) => `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="${PATHS[name]}"/></svg>`;

  /* ================= Sample library ================= */

  const SLOTS = [["breakfast", "Breakfast"], ["lunch", "Lunch"], ["snack", "Snack"], ["dinner", "Dinner"]];
  const MACROS = [["protein", "Protein"], ["carbs", "Carbs"], ["fat", "Fat"]];

  // A session, like a library workout, is { id, name, exercises, groups }. exercises is one list in order. Each one
  // knows its block and, inside a superset or circuit, its group. A day can hold several sessions.
  const BLOCKS = [["warmup", "Warm-up"], ["main", "Main"], ["cooldown", "Cool-down"]];
  // What the number of reps means: [id, name in the menu, example]
  const REP_UNITS = [["reps", "Reps", "10"], ["range", "Range", "8-10"], ["sec", "sec", "45"], ["min", "min", "5"], ["m", "m", "400"], ["mi", "mi", "1"]];
  // How hard: [id, name in the menu, example, least, most, whole numbers only, what to say when it's wrong]
  const LOAD_UNITS = [
    ["lb", "lb", "lb", 0, 2000, false, "Weight must be from 0 to 2,000 lb, or blank."],
    ["kg", "kg", "kg", 0, 1000, false, "Weight must be from 0 to 1,000 kg, or blank."],
    ["rpe", "RPE", "1-10", 1, 10, false, "RPE must be from 1 to 10, or blank."],
    ["rir", "RIR", "0-5", 0, 5, true, "RIR must be a whole number from 0 to 5, or blank."],
    ["pct", "%1RM", "75", 1, 100, false, "%1RM must be from 1 to 100, or blank."],
    ["body", "Bodyweight", "", 0, 0, false, ""]
  ];
  const isMeasured = (unit) => !["reps", "range"].includes(unit); // time or distance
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
  // Rest is kept in seconds. "90", "90 sec", "2 min" and "1:30" all work. Blank is null, a mistake is NaN.
  const readRest = (value) => {
    const said = value.trim().toLowerCase();
    if (!said) return null;
    const clock = said.match(/^(\d+):([0-5]\d)$/);
    const plain = said.match(/^(\d+(?:\.\d+)?)\s*(s|secs?|seconds?|m|mins?|minutes?)?$/);
    const seconds = clock ? clock[1] * 60 + Number(clock[2]) : plain ? Math.round(plain[1] * (plain[2]?.[0] === "m" ? 60 : 1)) : NaN;
    return seconds > 3600 ? NaN : seconds === 0 ? null : seconds;
  };
  const restText = (seconds) => (seconds >= 120 && seconds % 30 === 0 ? `${seconds / 60} min` : `${seconds} sec`);

  // Workouts saved before blocks, groups and units existed are read as one main block, with weights in lb.
  const asExercise = (x) => (x.unit ? x : { id: x.id, exercise: x.exercise, sets: x.sets, ...readReps(x.reps), load: x.weight ?? null, loadUnit: "lb", rest: null, note: "", block: "main", group: null });
  const asWorkout = (w) => ({ ...w, exercises: w.exercises.map(asExercise), groups: w.groups ?? [] });

  // Samples that show off supersets, circuits, RPE, warm-ups and cool-downs. x: the exercises, to change in place.
  const DRESS = {
    "w-upper-push": (w, x) => {
      Object.assign(x[0], { load: 8, loadUnit: "rpe", rest: 120, note: "3 sec lowering, pause at bottom" });
      Object.assign(x[1], { load: 7, loadUnit: "rpe", rest: 90 });
      Object.assign(x[2], { loadUnit: "body" });
      Object.assign(x[3], { reps: "12-15", unit: "range", load: 9, loadUnit: "rpe" });
    },
    "w-upper-pull": (w, x) => {
      x[0].rest = 90;
      w.groups = [{ id: "g1", type: "superset", rounds: null, rest: 60 }];
      x[2].group = x[3].group = "g1";
    },
    "w-intervals": (w, x) => {
      x[0].block = "warmup";
      x[1].rest = 90;
      x[2].block = "cooldown";
    },
    "w-kettlebell": (w, x) => {
      w.groups = [{ id: "g1", type: "circuit", rounds: 5, rest: 60 }];
      x.forEach((e) => { e.group = "g1"; });
    },
    "w-heavy-lower": (w, x) => {
      const extra = (id, exercise, sets, reps, block, note = "") => ({ ...asExercise({ id: `${w.id}-${id}`, exercise, sets, reps }), block, note });
      Object.assign(x[0], { load: 85, loadUnit: "pct", rest: 180, note: "Brace before every rep" });
      Object.assign(x[1], { load: 2, loadUnit: "rir", rest: 120 });
      w.exercises = [extra("w1", "Easy bike", 1, "5 min", "warmup"), extra("w2", "Hip opener", 2, 8, "warmup", "Slow, each side"), ...x, extra("c1", "Couch stretch", 2, "60 sec", "cooldown")];
    }
  };
  const PLAIN = {}; // the same samples as they first shipped, to recognize ones a coach never edited

  // [exercise, sets, reps, weight in lb or null]
  const workout = (id, name, tags, rows) => {
    const made = asWorkout({ id, name, tags, exercises: rows.map(([exercise, sets, reps, weight], i) => ({ id: `${id}-${i}`, exercise, sets, reps, weight })) });
    if (DRESS[id]) {
      PLAIN[id] = JSON.stringify(made.exercises);
      DRESS[id](made, made.exercises);
    }
    return made;
  };
  // One [food, protein, carbs, fat] row each for breakfast, lunch, snack and dinner
  const DAY_TAGS = SLOTS.map(([, label]) => label);
  const mealPlan = (id, name, tags, rows) => ({ id, name, tags: [...DAY_TAGS, ...tags], items: rows.map(([food, protein, carbs, fat], i) => ({ id: `${id}:${SLOTS[i][0]}`, label: SLOTS[i][1], food, protein, carbs, fat })) });
  const oneMeal = (id, name, tags, [food, protein, carbs, fat]) => ({ id, name, tags, items: [{ id: `${id}:0`, label: tags[0], food, protein, carbs, fat }] });
  const taskList = (id, name, tags, rows) => ({ id, name, tags, tasks: rows.map((text, i) => ({ id: `${id}-${i}`, text })) });

  const SEED_LIBRARY = {
    workouts: [
      workout("w-lower-a", "Lower Body A", ["Strength", "Lower"], [["Back squat", 4, 6, 155], ["Romanian deadlift", 3, 8, 135], ["Walking lunge", 3, 12, 25], ["Plank", 3, "45 sec", null]]),
      workout("w-lower-b", "Lower Body B", ["Strength", "Lower"], [["Deadlift", 4, 5, 205], ["Leg press", 3, 10, 230], ["Hamstring curl", 3, 12, 70], ["Calf raise", 3, 15, 90]]),
      workout("w-upper-push", "Upper Push", ["Strength", "Upper"], [["Bench press", 4, 8, 95], ["Dumbbell shoulder press", 3, 10, 30], ["Incline push-up", 3, 12, null], ["Triceps pushdown", 3, 12, 40]]),
      workout("w-upper-pull", "Upper Pull", ["Hypertrophy", "Upper"], [["Lat pulldown", 4, 10, 100], ["Seated row", 3, 10, 90], ["Face pull", 3, 15, 30], ["Biceps curl", 3, 12, 20]]),
      workout("w-full-a", "Full Body A", ["Strength", "Full body"], [["Goblet squat", 3, 10, 40], ["Push-up", 3, 8, null], ["One-arm row", 3, 10, 35]]),
      workout("w-full-b", "Full Body B", ["Strength", "Full body"], [["Trap bar deadlift", 3, 8, 135], ["Overhead press", 3, 8, 55], ["Split squat", 3, 10, 20]]),
      workout("w-easy-run", "Easy Run", ["Cardio", "Lower"], [["Easy pace run", 1, "25 min", null], ["Walk to cool down", 1, "5 min", null]]),
      workout("w-intervals", "Run Intervals", ["Cardio", "Lower"], [["Warm-up jog", 1, "8 min", null], ["Fast run, walk back", 6, "400 m", null], ["Cool-down walk", 1, "5 min", null]])
    ],
    meals: [
      mealPlan("m-training", "Training meals", ["High protein"], [["Oats, whey, banana", 38, 72, 11], ["Chicken burrito bowl", 48, 78, 18], ["Greek yogurt and berries", 20, 24, 4], ["Salmon, rice, broccoli", 44, 62, 21]]),
      mealPlan("m-lean", "Lean meals", ["High protein"], [["Egg white omelet, toast", 34, 28, 9], ["Turkey salad wrap", 40, 38, 14], ["Cottage cheese, apple", 22, 26, 4], ["Chicken stir-fry", 46, 48, 14]]),
      mealPlan("m-runner", "Runner meals", [], [["Bagel, peanut butter, honey", 18, 78, 16], ["Tuna pasta salad", 38, 74, 14], ["Banana and pretzels", 5, 52, 2], ["Lean beef, potatoes, greens", 42, 64, 18]])
    ],
    tasks: [
      taskList("t-basics", "Daily basics", ["Habits"], ["Walk 8,000 steps", "Drink 3 liters of water", "In bed by 10:30 pm"]),
      taskList("t-recovery", "Recovery", ["Recovery"], ["20 minute easy walk", "15 minutes of mobility"]),
      taskList("t-start", "Fresh start", ["Habits"], ["Walk 5,000 steps", "Eat protein at breakfast"])
    ]
  };

  // More samples, enough to try search, filters and sorting on a full library.
  const MORE_LIBRARY = {
    workouts: [
      workout("w-heavy-lower", "Heavy Squat Day", ["Strength", "Lower"], [["Back squat", 5, 3, 185], ["Front squat", 3, 5, 115], ["Hip thrust", 3, 8, 185], ["Back extension", 3, 12, null]]),
      workout("w-heavy-press", "Heavy Press Day", ["Strength", "Upper"], [["Overhead press", 5, 5, 75], ["Close-grip bench press", 4, 6, 95], ["Pull-up", 4, 5, null], ["Farmer carry", 3, "40 m", 50]]),
      workout("w-chest-tri", "Chest and Triceps", ["Hypertrophy", "Upper"], [["Incline dumbbell press", 4, 10, 40], ["Cable fly", 3, 15, 25], ["Dip", 3, 10, null], ["Overhead triceps extension", 3, 12, 35]]),
      workout("w-back-bi", "Back and Biceps", ["Hypertrophy", "Upper"], [["Chest-supported row", 4, 10, 45], ["Straight-arm pulldown", 3, 15, 40], ["Hammer curl", 3, 12, 25], ["Cable curl", 3, 15, 30]]),
      workout("w-shoulders", "Shoulder Builder", ["Hypertrophy", "Upper"], [["Arnold press", 4, 10, 30], ["Lateral raise", 4, 15, 12], ["Rear delt fly", 3, 15, 12], ["Shrug", 3, 12, 60]]),
      workout("w-glutes", "Glute Focus", ["Hypertrophy", "Lower"], [["Hip thrust", 4, 10, 155], ["Bulgarian split squat", 3, 10, 25], ["Cable kickback", 3, 15, 20], ["Banded side walk", 3, 20, null]]),
      workout("w-dumbbell-full", "Dumbbell Only", ["Hypertrophy", "Full body"], [["Dumbbell squat", 3, 12, 40], ["Dumbbell floor press", 3, 12, 35], ["Dumbbell row", 3, 12, 40], ["Dead bug", 3, 10, null]]),
      workout("w-kettlebell", "Kettlebell Circuit", ["Cardio", "Full body"], [["Kettlebell swing", 5, 15, 35], ["Goblet squat", 5, 10, 35], ["Mountain climber", 5, "30 sec", null]]),
      workout("w-bike", "Bike Intervals", ["Cardio", "Lower"], [["Easy spin", 1, "8 min", null], ["Hard bike sprint", 8, "30 sec", null], ["Easy spin to cool down", 1, "6 min", null]]),
      workout("w-row-erg", "Rowing Steady State", ["Cardio", "Full body"], [["Row at easy pace", 3, "8 min", null], ["Plank", 3, "40 sec", null]]),
      workout("w-hips", "Hip and Ankle Reset", ["Mobility", "Lower"], [["90/90 hip switch", 2, 10, null], ["Couch stretch", 2, "60 sec", null], ["Ankle rock", 2, 12, null]]),
      workout("w-tspine", "Shoulder Mobility", ["Mobility", "Upper"], [["Thoracic rotation", 2, 10, null], ["Wall slide", 2, 12, null], ["Band pull-apart", 3, 15, null]]),
      workout("w-flow", "Morning Flow", ["Mobility", "Full body"], [["Cat-cow", 2, 10, null], ["World's greatest stretch", 2, 6, null], ["Downward dog to lunge", 2, 8, null]])
    ],
    meals: [
      oneMeal("m-oats", "Protein Overnight Oats", ["Breakfast", "High protein"], ["Oats, whey, chia, blueberries", 36, 58, 12]),
      oneMeal("m-eggs", "Egg and Avocado Toast", ["Breakfast"], ["Two eggs, avocado, sourdough", 21, 34, 22]),
      oneMeal("m-smoothie", "Green Smoothie", ["Breakfast"], ["Spinach, banana, mango, almond milk", 6, 48, 5]),
      oneMeal("m-chicken-bowl", "Chicken Rice Bowl", ["Lunch", "High protein"], ["Chicken breast, jasmine rice, peppers", 46, 62, 12]),
      oneMeal("m-lentil", "Lentil Soup and Bread", ["Lunch"], ["Lentil soup, whole grain bread", 22, 60, 9]),
      oneMeal("m-tuna", "Tuna and White Bean Salad", ["Lunch", "High protein"], ["Tuna, white beans, arugula, olive oil", 39, 32, 15]),
      oneMeal("m-steak", "Steak and Sweet Potato", ["Dinner", "High protein"], ["Sirloin, sweet potato, asparagus", 45, 46, 19]),
      oneMeal("m-tofu", "Tofu Noodle Stir-fry", ["Dinner"], ["Tofu, rice noodles, bok choy, peanut sauce", 27, 64, 20]),
      oneMeal("m-shrimp", "Shrimp Tacos", ["Dinner", "High protein"], ["Shrimp, corn tortillas, slaw, lime crema", 36, 44, 14]),
      oneMeal("m-yogurt", "Yogurt and Granola", ["Snack"], ["Greek yogurt, granola, honey", 18, 36, 7]),
      oneMeal("m-shake", "Post-workout Shake", ["Snack", "High protein"], ["Whey, milk, banana", 34, 40, 6]),
      oneMeal("m-hummus", "Hummus and Veggies", ["Snack"], ["Hummus, carrots, cucumber, pita", 9, 32, 12])
    ],
    tasks: [
      taskList("t-steps", "10K Steps", ["Habits"], ["Walk 10,000 steps"]),
      taskList("t-water", "Hydration", ["Habits"], ["Drink a glass of water on waking", "Refill the bottle at lunch", "Drink 3 liters in total"]),
      taskList("t-food", "Food Log", ["Habits"], ["Log every meal", "Take a photo of dinner"]),
      taskList("t-sleep", "Better Sleep", ["Recovery", "Habits"], ["No caffeine after 2 pm", "Screens off 30 minutes before bed", "Sleep 8 hours"]),
      taskList("t-foam", "Foam Roll", ["Recovery"], ["Foam roll quads and glutes, 5 minutes", "Foam roll upper back, 5 minutes"]),
      taskList("t-breath", "Breathing Reset", ["Recovery"], ["Box breathing, 5 minutes", "Write down one good thing from today"]),
      taskList("t-weigh", "Morning Weigh-in", ["Check-in"], ["Weigh in before breakfast"]),
      taskList("t-photos", "Progress Photos", ["Check-in"], ["Take front, side and back photos", "Measure waist and hips"]),
      taskList("t-review", "Weekly Review", ["Check-in"], ["Rate energy, sleep and stress from 1 to 10", "Send your coach one win and one struggle"])
    ]
  };
  // How often and how many days ago each sample was used, until a coach's own use is recorded.
  const SAMPLE_USE = {
    "w-lower-a": [24, 1], "w-upper-push": [22, 2], "w-upper-pull": [19, 3], "w-lower-b": [17, 4], "w-full-a": [15, 6], "w-full-b": [12, 7], "w-easy-run": [14, 0], "w-intervals": [8, 5], "w-glutes": [6, 2], "w-kettlebell": [5, 9], "w-flow": [9, 1], "w-chest-tri": [3, 14],
    "m-training": [26, 1], "m-lean": [31, 0], "m-runner": [11, 5], "m-oats": [9, 2], "m-chicken-bowl": [7, 1], "m-shake": [12, 3], "m-steak": [4, 8],
    "t-basics": [34, 0], "t-recovery": [18, 2], "t-start": [6, 12], "t-weigh": [13, 1], "t-sleep": [7, 4], "t-review": [10, 3]
  };

  const find = (list, id) => list.find((item) => item.id === id) ?? null;

  // A day on a program holds copies of its templates, so later library edits never rewrite a client's plan.
  const buildDay = (library, day) => ({
    rest: day.workout === "rest",
    sessions: day.workout === "rest" ? [] : [clone(find(library.workouts, day.workout))],
    meals: clone(find(library.meals, day.meals)),
    tasks: clone(find(library.tasks, day.tasks))
  });

  // Starter programs repeat a weekly pattern, Monday to Sunday: [workout, meals, tasks]
  const REST = ["rest", "m-lean", "t-recovery"];
  const starter = (id, name, weeks, pattern) => {
    const week = pattern.map(([w, m, t]) => buildDay(SEED_LIBRARY, { workout: w, meals: m, tasks: t }));
    return { id, name, weeks, days: fitDays(week, weeks) };
  };
  // Repeats a block of days to fill the requested number of weeks.
  function fitDays(days, weeks) {
    return Array.from({ length: weeks * 7 }, (_, i) => clone(days[i % days.length]));
  }
  const lift = (id) => [id, "m-training", "t-basics"];
  const lean = (id) => [id, "m-lean", "t-basics"];
  const run = (id) => [id, "m-runner", "t-basics"];
  const SEED_STARTERS = [
    starter("p-strength", "Strength Base", 8, [lift("w-upper-push"), lift("w-lower-a"), REST, lift("w-upper-pull"), lift("w-lower-b"), REST, REST]),
    starter("p-lean", "Lean Out", 12, [lean("w-full-a"), REST, lean("w-full-b"), REST, lean("w-full-a"), run("w-easy-run"), REST]),
    starter("p-muscle", "Muscle Builder", 12, [lift("w-upper-push"), lift("w-lower-a"), lift("w-upper-pull"), REST, lift("w-upper-push"), lift("w-lower-b"), REST]),
    starter("p-5k", "First 5K", 8, [REST, run("w-intervals"), REST, run("w-easy-run"), REST, run("w-easy-run"), REST]),
    starter("p-back", "Back on Track", 4, [["rest", "m-lean", "t-start"], ["w-full-a", "m-lean", "t-start"], ["rest", "m-lean", "t-start"], ["w-full-b", "m-lean", "t-start"], ["rest", "m-lean", "t-start"], ["w-full-a", "m-lean", "t-start"], ["rest", "m-lean", "t-start"]])
  ];

  // Maya's earlier program, so there is some history to look at. Not a template.
  const FOUNDATIONS = starter("p-foundations", "Foundations", 4, [lift("w-full-a"), REST, lift("w-full-b"), REST, lift("w-full-a"), REST, REST]);

  /* ================= Sample clients ================= */

  // past: completion % for the previous six days. share: how much of today is done before anyone checks anything.
  // photo: optional, the address of a profile picture; leave it empty to show just the name.
  // seen: hours since they last checked something off. weak: the pillar this client misses most. weights: one per week, latest last. chat: [from, hours ago, text].
  const CLIENTS = [
    { id: "maya-torres", name: "Maya Torres", photo: "", seen: 1, their: "her", email: "maya@example.com", program: "p-strength", week: 3, before: FOUNDATIONS, mood: "fired-up", past: [92, 100, 85, 90, 100, 88], share: 0.8, weak: "tasks",
      weights: [148.2, 147.9, 148.4, 148.8, 149.1, 149, 149.6, 150.1],
      chat: [["coach", 78, "New block starts Monday. Heavier squats, fewer reps."], ["client", 76, "Yes! I've been waiting for this."], ["client", 30, "155 moved so well today."], ["coach", 28, "Saw it. We go to 160 next week."]] },
    { id: "devon-brooks", name: "Devon Brooks", photo: "", seen: 5, email: "devon@example.com", program: "p-back", week: 2, mood: "low", past: [60, 45, 30, 50, 20, 35], share: 0.25, weak: "training",
      weights: [212.4, 212.8, 213.1, 212.6, 213.5, 214, 214.2, 214.6],
      chat: [["client", 170, "First workout done. Sore already."], ["coach", 168, "That's normal. Walk tomorrow, it helps."], ["coach", 52, "How did the week go?"], ["client", 20, "Work has been brutal and I missed both workouts. Not sure how to get back into it."]] },
    { id: "priya-nair", name: "Priya Nair", photo: "", seen: 2, email: "priya@example.com", program: "p-lean", week: 5, mood: "good", past: [80, 75, 90, 70, 85, 80], share: 0.6, weak: "nutrition",
      weights: [161.8, 161, 160.2, 159.9, 158.8, 158.1, 157.6, 156.9],
      chat: [["coach", 98, "Protein was a little low this week. Try the cottage cheese snack."], ["client", 96, "Will do. The apple with it is so good."], ["client", 3, "Down another pound! Can I swap the wrap at lunch for leftovers?"]] },
    { id: "marcus-hill", name: "Marcus Hill", photo: "", seen: 4, email: "marcus@example.com", program: "p-muscle", week: 9, mood: "okay", past: [70, 82, 64, 75, 90, 72], share: 0.55, weak: "tasks",
      weights: [184.5, 185.1, 185.4, 186, 186.2, 186.9, 187.3, 187.8],
      chat: [["coach", 122, "How's the shoulder after bench?"], ["client", 75, "Shoulder feels fine again."], ["coach", 74, "Good. Keep the warm-up sets slow."]] },
    { id: "elena-rossi", name: "Elena Rossi", photo: "", seen: 1, email: "elena@example.com", program: "p-5k", week: 6, mood: "good", past: [100, 95, 88, 100, 92, 100], share: 1, weak: "nutrition",
      weights: [134.2, 134, 133.6, 133.9, 133.4, 133.1, 133.2, 132.8],
      chat: [["coach", 100, "Tomorrow is the long one. Slow enough to talk."], ["client", 50, "Ran 25 minutes without stopping!"], ["coach", 49, "That's a huge milestone. Proud of you."]] },
    { id: "sam-whitaker", name: "Sam Whitaker", photo: "", seen: 9, email: "sam@example.com", program: "p-lean", week: 2, mood: "rough", past: [55, 62, 40, 48, 30, 25], share: 0.1, weak: "nutrition",
      weights: [198.6, 198.9, 198.2, 198.8, 199.4, 199.1, 199.8, 200.3],
      chat: [["coach", 190, "Welcome to the new block. Start easy."], ["client", 188, "Thanks coach, I'll try."], ["coach", 70, "Haven't heard from you in a few days. Everything OK?"]] },
    { id: "jordan-blake", name: "Jordan Blake", photo: "", seen: 3, email: "jordan@example.com", program: "p-strength", week: 8, mood: "fired-up", past: [88, 94, 80, 100, 90, 86], share: 0.7, weak: "tasks",
      weights: [176, 176.4, 176.3, 177, 177.2, 177.6, 177.5, 178.1],
      chat: [["client", 54, "Deadlift felt light. What's after this block?"], ["coach", 53, "Something fun. I'll send it this week."], ["coach", 26, "Last week of this block. Finish strong."]] },
    { id: "nina-alvarez", name: "Nina Alvarez", photo: "", seen: 2, email: "nina@example.com", program: "p-5k", week: 1, mood: "good", past: [70, 78, 85, 74, 80, 88], share: 0.5, weak: "tasks",
      weights: [142.6, 142.9, 142.3, 142, 142.1, 141.8, 141.5, 141.4],
      chat: [["coach", 56, "Welcome to RIUP! Your first run is Tuesday."], ["client", 55, "Nervous but ready."], ["client", 6, "First intervals done. My calves are toast, is that normal?"]] }
  ];
  // Sample notes for past days, matched to how the day went: [score at least, notes]
  const NOTES = [
    [80, ["Felt strong today.", "Everything clicked. Slept 8 hours.", "Good energy all day.", ""]],
    [50, ["Busy day but got most of it in.", "Ran out of time for the rest.", "Legs were heavy. Still showed up.", ""]],
    [0, ["Long day at work. Couldn't make it happen.", "Slept badly and skipped most of it.", "Traveling, ate whatever was around.", ""]]
  ];
  // Clients a coach deleted are gone for every page. Archived ones keep their data but leave the lists.
  const SAMPLE_INFO = CLIENTS.map(({ name, email }) => ({ name, email, goal: "" }));
  const allClients = () => {
    const [gone, info] = [load(KEYS.deleted, []), load(KEYS.info, {})];
    CLIENTS.forEach((c, i) => Object.assign(c, SAMPLE_INFO[i], info[c.id])); // what a coach changed under "Edit client info"
    return CLIENTS.filter((c) => !gone.includes(c.id));
  };
  const isArchived = (client) => load(KEYS.archived, []).includes(client.id);
  const activeClients = () => { const away = load(KEYS.archived, []); return allClients().filter((c) => !away.includes(c.id)); };
  // For a menu or list: active clients, plus an archived one while it is open.
  const listedClients = (open) => allClients().filter((c) => c === open || !isArchived(c));
  const findClient = (id) => find(allClients(), id);

  const MOODS = [
    { id: "rough", label: "Rough", mouth: "M10 23q6-7 12 0" },
    { id: "low", label: "Low", mouth: "M11 22q5-3 10 0" },
    { id: "okay", label: "Okay", mouth: "M11 21h10" },
    { id: "good", label: "Good", mouth: "M10 19q6 6 12 0" },
    { id: "fired-up", label: "Fired up", mouth: "M9 18h14q-1 7-7 7t-7-7z" }
  ];
  const face = (mood) => `<svg class="face" viewBox="0 0 32 32" aria-hidden="true"><path d="M16 3C8 3 3 9 3 16s6 13 13 13 13-6 13-13S24 3 14 4"/><path d="M12 12v1.500M20 12v1.500"/><path d="${mood.mouth}"/></svg>`;

  /* ================= Storage ================= */

  const KEYS = { programs: "riup.programs", info: "riup.clientInfo", library: "riup.library", starters: "riup.starters", log: "riup.log", moods: "riup.moods", messages: "riup.messages", invites: "riup.invites", history: "riup.inviteHistory", read: "riup.read", frozen: "riup.scores", archived: "riup.archived", deleted: "riup.deleted", favorites: "riup.favorites", use: "riup.use", tags: "riup.tags", past: "riup.pastPrograms" };

  const load = (key, fallback) => {
    try {
      return JSON.parse(localStorage.getItem(key)) ?? fallback;
    } catch {
      return fallback;
    }
  };
  const save = (key, value) => {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch {
      toast("Couldn't save. This browser's storage is full or blocked.");
      return false;
    }
  };
  const saveIn = (key, id, value) => save(key, { ...load(key, {}), [id]: value });
  const dayKey = (clientId, date = today()) => `${date}|${clientId}`;

  // Meals used to be four fixed slots; turn any saved ones into a list that can be reordered.
  const asMealList = (plan) => (!plan || plan.items ? plan : {
    id: plan.id, name: plan.name,
    items: SLOTS.filter(([slot]) => plan[slot]?.food || plan[slot]?.protein || plan[slot]?.carbs || plan[slot]?.fat)
      .map(([slot, label]) => ({ id: `${plan.id}:${slot}`, label, ...plan[slot] }))
  });
  // Days used to hold a single workout.
  const asDay = (d) => d && { rest: !!d.rest, sessions: d.sessions ?? (d.workout ? [asWorkout(d.workout)] : []), meals: asMealList(d.meals) ?? null, tasks: d.tasks ?? null };
  const updateDays = (program) => ({ ...program, days: program.days.map(asDay) });

  const ALL_SAMPLES = Object.fromEntries(Object.keys(SEED_LIBRARY).map((kind) => [kind, [...SEED_LIBRARY[kind], ...MORE_LIBRARY[kind]]]));
  // Items saved before tags existed get them from their sample or, for meals, from what they contain.
  const withTags = (kind, item) => (item.tags ? item : { ...item, tags: find(ALL_SAMPLES[kind], item.id)?.tags ?? (kind === "meals" ? DAY_TAGS.filter((label) => item.items.some((m) => m.label === label)) : []) });
  // Tags a coach made, kept per tab: { workouts: ["Travel"], ... }. An item only ever shows tags that still exist.
  const customTags = (kind) => load(KEYS.tags, {})[kind] ?? [];
  const tagGroups = (kind) => [...find(KINDS, kind).filters, customTags(kind)];
  const tagsOf = (kind) => tagGroups(kind).flat();
  const cleanTag = (text) => text.trim().replace(/\s+/g, " ");
  const getLibrary = () => {
    const saved = load(KEYS.library, null);
    if (!saved) return { version: 3, ...clone(ALL_SAMPLES) };
    // A library saved before the extra samples were added gets them once; after that, deleted ones stay deleted.
    const items = (kind) => [...saved[kind], ...(saved.version ? [] : clone(MORE_LIBRARY[kind]))];
    const tagged = (kind, list) => {
      const known = tagsOf(kind);
      return list.map((t) => withTags(kind, t)).map((t) => ({ ...t, tags: t.tags.filter((tag) => known.includes(tag)) }));
    };
    // Samples that gained supersets, circuits and the rest are swapped in once, unless the coach had edited them.
    const dressed = (t) => (!(saved.version >= 3) && PLAIN[t.id] === JSON.stringify(t.exercises) ? { ...clone(find(ALL_SAMPLES.workouts, t.id)), name: t.name, tags: t.tags } : t);
    return { version: 3, workouts: tagged("workouts", items("workouts").map(asWorkout).map(dressed)), meals: tagged("meals", items("meals").map(asMealList)), tasks: tagged("tasks", items("tasks")) };
  };
  const getFavorites = () => load(KEYS.favorites, []);
  // [times used, when it was last used]
  const getUse = () => ({ ...Object.fromEntries(Object.entries(SAMPLE_USE).map(([id, [times, days]]) => [id, [times, Date.now() - (days + .2) * 864e5]])), ...load(KEYS.use, {}) });
  const countUse = (id) => saveIn(KEYS.use, id, [(getUse()[id]?.[0] ?? 0) + 1, Date.now()]);
  // Program templates: the built-in ones, unless a coach edited or deleted them, then the coach's own.
  // Sample clients are always built from SEED_STARTERS, so editing a template never touches them.
  const getStarters = () => {
    const saved = load(KEYS.starters, []);
    return [...SEED_STARTERS.map((t) => find(saved, t.id) ?? t), ...saved.filter((t) => !find(SEED_STARTERS, t.id))].filter((t) => !t.deleted).map(updateDays);
  };
  const putTemplate = (template) => {
    const saved = load(KEYS.starters, []);
    const i = saved.findIndex((t) => t.id === template.id);
    if (i < 0) saved.push(template);
    else saved[i] = template;
    return save(KEYS.starters, saved);
  };
  const dropTemplate = (id) => (find(SEED_STARTERS, id) ? putTemplate({ id, deleted: true }) : save(KEYS.starters, load(KEYS.starters, []).filter((t) => t.id !== id)));
  const sameName = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();
  const templateNameTaken = (name) => getStarters().some((t) => sameName(t.name, name));

  // Weeks run Monday to Sunday. A program that begins mid-week keeps its real first day in "first".
  const dayOne = (p) => p.first ?? p.start;
  const fullEnd = (p) => addDays(p.start, p.weeks * 7 - 1);
  // A program that made way for another one keeps all its days, and the last one that counts in "end".
  const endOf = (p) => (p.end && p.end < fullEnd(p) ? p.end : fullEnd(p));
  const weeksIn = (p) => (p.start ? Math.floor(daysBetween(p.start, endOf(p)) / 7) + 1 : p.weeks);
  const statusOf = (p) => (dayOne(p) > today() ? "Upcoming" : endOf(p) < today() ? "Past" : "Current");

  // Every program a client has had or will have, by start date. They never overlap.
  const getPrograms = (client) => {
    const saved = load(KEYS.programs, {})[client.id];
    if (Array.isArray(saved)) return saved.map(updateDays);
    // Until a coach edits it, a sample client's program is placed relative to today so the demo never goes stale.
    const { name, weeks, days } = find(SEED_STARTERS, client.program);
    const start = addDays(monday(), -7 * (client.week - 1));
    const sample = client.before && { id: "before", name: client.before.name, weeks: client.before.weeks, start: addDays(start, -56), days: clone(client.before.days) };
    if (!saved) return [sample, { id: "now", name, weeks, start, days: clone(days) }].filter(Boolean);
    // Before there was a list, a client had one program, with the ones it replaced kept apart.
    const old = (load(KEYS.past, {})[client.id] ?? []).map(({ until, ...p }, i) => ({ ...p, id: `old-${i}`, end: addDays(until, -1) }));
    const now = { ...saved, id: "now" };
    if (old.length && now.since > dayOne(now)) now.first = now.since;
    if (!old.length && sample && endOf(sample) < dayOne(now)) old.push(sample);
    return [...old, now].map(updateDays);
  };
  const savePrograms = (client, list) => saveIn(KEYS.programs, client.id, [...list].sort((a, b) => (dayOne(a) < dayOne(b) ? -1 : 1)));
  const programOn = (client, date) => getPrograms(client).find((p) => dayOne(p) <= date && endOf(p) >= date);
  // The one that is running. Between programs that is the last one that ran.
  const getProgram = (client) => {
    const list = getPrograms(client);
    return list.find((p) => statusOf(p) === "Current") ?? list.findLast((p) => statusOf(p) === "Past") ?? list[0];
  };
  const comingUp = (client) => getPrograms(client).find((p) => statusOf(p) === "Upcoming");
  // The one a coach is working on: the running one, or else the next.
  const programToEdit = (client) => { const p = getProgram(client); return statusOf(p) === "Past" ? comingUp(client) ?? p : p; };

  // Marks check-offs that came from sample data rather than from someone clicking.
  const SAMPLE = "sample";
  const saveProgram = (client, next) => {
    // Record what was already done on any day this edit touches, so changing a plan can't change the past.
    const list = getPrograms(client);
    const before = find(list, next.id);
    const log = load(KEYS.log, {});
    const pin = (date) => { log[dayKey(client.id, date)] ??= [...getChecks(client, date), SAMPLE]; };
    pin(today());
    if (before.start === next.start) {
      const past = Math.min(daysBetween(before.start, today()), before.days.length);
      for (let i = 0; i < past; i++) if (JSON.stringify(before.days[i]) !== JSON.stringify(next.days[i])) pin(addDays(before.start, i));
    }
    return save(KEYS.log, log) && savePrograms(client, list.map((p) => (p.id === next.id ? next : p)));
  };

  const setArchived = (client, away) => save(KEYS.archived, [...load(KEYS.archived, []).filter((id) => id !== client.id), ...(away ? [client.id] : [])]);
  // Removes the client and everything saved about them.
  const deleteClient = (client) => {
    if (!save(KEYS.deleted, [...load(KEYS.deleted, []), client.id])) return false;
    setArchived(client, false);
    [KEYS.programs, KEYS.info, KEYS.messages, KEYS.read, KEYS.log, KEYS.moods, KEYS.frozen, KEYS.past].forEach((key) => {
      const data = load(key, null);
      if (data) save(key, Object.fromEntries(Object.entries(data).filter(([id]) => id !== client.id && !id.endsWith(`|${client.id}`))));
    });
    return true;
  };

  const getMood = (client) => find(MOODS, load(KEYS.moods, {})[dayKey(client.id)] ?? client.mood) ?? MOODS[2];
  const getMessages = (client) => load(KEYS.messages, {})[client.id]
    ?? client.chat.map(([from, hours, text]) => ({ from, text, at: Date.now() - hours * 36e5 }));

  // A conversation is waiting when the client spoke last, and unread until the coach opens it.
  const waitingOn = (client) => { const last = getMessages(client).at(-1); return last?.from === "client" ? last : null; };
  const isUnread = (client) => { const last = waitingOn(client); return !!last && last.at > (load(KEYS.read, {})[client.id] ?? 0); };
  const sendMessage = (client, text) => saveIn(KEYS.messages, client.id, [...getMessages(client), { from: "coach", text, at: Date.now() }]);

  /* ================= Plan maths ================= */

  const PILLARS = [["training", "Training", "train"], ["nutrition", "Nutrition", "eat"], ["tasks", "Tasks", "tasks"]];

  const calories = (m) => m.protein * 4 + m.carbs * 4 + m.fat * 9;
  const mealTotals = (items) => Object.fromEntries(MACROS.map(([key]) => [key, items.reduce((sum, m) => sum + m[key], 0)]));
  const macroText = (m) => `${m.protein} g protein, ${m.carbs} g carbs, ${m.fat} g fat`;
  const mealTitle = (m) => [m.label, m.food].filter(Boolean).join(": ");
  const mealsLine = (items) => `${plural(items.length, "meal")}, ${mealTotals(items).protein} g protein`;
  const repsText = (x) => (isMeasured(x.unit) ? `${x.reps} ${x.unit}` : x.reps);
  const loadText = (x) => {
    if (x.loadUnit === "body") return "bodyweight";
    if (x.load === null) return "";
    return { rpe: `RPE ${x.load}`, rir: `${x.load} RIR`, pct: `${x.load}% 1RM` }[x.loadUnit] ?? `${x.load} ${x.loadUnit}`;
  };
  // For example "4 × 8 @ RPE 8, rest 2 min". A circuit counts rounds, so its exercises leave out the sets.
  const exerciseText = (x, group) => {
    const work = group?.type === "circuit" ? `${repsText(x)}${!isMeasured(x.unit) && /\d$/.test(x.reps) ? " reps" : ""}` : x.sets === 1 && isMeasured(x.unit) ? repsText(x) : `${x.sets} × ${repsText(x)}`;
    return `${work}${loadText(x) && ` @ ${loadText(x)}`}${x.rest && !group ? `, rest ${restText(x.rest)}` : ""}`;
  };
  const groupText = (g) => [g.type === "circuit" ? "Circuit" : "Superset", g.type === "circuit" && plural(g.rounds, "round"), g.rest && `rest ${restText(g.rest)} between rounds`].filter(Boolean).join(" · ");
  // A session as blocks of entries. An entry is a single exercise { x }, or a group { group, items: [{ x, tag: "A1" }] }.
  const layoutOf = (w) => {
    let letters = 0;
    return BLOCKS.map(([id, label]) => {
      const entries = [];
      w.exercises.filter((x) => x.block === id).forEach((x) => {
        const group = x.group && find(w.groups, x.group);
        if (!group) return entries.push({ x });
        let entry = entries.find((e) => e.group === group);
        if (!entry) entries.push(entry = { group, letter: String.fromCharCode(65 + letters++ % 26), items: [] });
        entry.items.push({ x, tag: `${entry.letter}${entry.items.length + 1}` });
      });
      return { id, label, entries };
    }).filter((block) => block.entries.length);
  };
  const hasBlocks = (blocks) => blocks.some((b) => b.id !== "main");
  const exercisesOf = (day) => (day?.sessions ?? []).flatMap((w) => w.exercises);
  // Sessions written out to read, not edit: in the library, on hover over a day and on a client's profile.
  const planHtml = (sessions) => sessions.map((w) => {
    const blocks = layoutOf(w);
    const item = ({ x, tag }, group) => `<li><span>${tag ? `<b class="ex-tag">${tag}</b> ` : ""}${esc(x.exercise)}</span><span>${esc(exerciseText(x, group))}</span>${x.note ? `<small>${esc(x.note)}</small>` : ""}</li>`;
    return `<div class="plan">${sessions.length > 1 ? `<h4>${esc(w.name)}</h4>` : ""}${blocks.map((b) => `<div>${hasBlocks(blocks) ? `<h5>${b.label}</h5>` : ""}<ul>${b.entries.map((e) => (e.group ? `<li class="bracket"><b>${groupText(e.group)}</b><ul>${e.items.map((i) => item(i, e.group)).join("")}</ul></li>` : item(e))).join("")}</ul></div>`).join("")}</div>`;
  }).join("");
  const sessionsName = (sessions) => (sessions.length > 1 ? `${sessions.length} sessions` : sessions[0]?.name);

  const isBlank = (day) => !day || !(day.rest || day.sessions.length || day.meals || day.tasks);

  const dayOn = (client, date) => {
    const program = programOn(client, date);
    return program?.days[daysBetween(program.start, date)] ?? null;
  };

  // The ids a client can check off, grouped by pillar.
  const idsBy = (day) => ({
    training: exercisesOf(day).map((x) => `x:${x.id}`),
    nutrition: (day?.meals?.items ?? []).map((m) => `m:${m.id}`),
    tasks: (day?.tasks?.tasks ?? []).map((t) => `t:${t.id}`)
  });
  const idsOf = (day) => Object.values(idsBy(day)).flat();

  // Sample check-offs. Today fills in the order a day happens; past days land on the client's sample score.
  const sampleChecks = (client, date, day) => {
    const ids = idsOf(day);
    const back = daysBetween(date, today());
    if (back < 0) return [];
    if (back === 0) {
      const rank = (id) => id.endsWith(":breakfast") ? 0 : id.endsWith(":lunch") ? 2 : id.startsWith("x:") ? 3 : id.endsWith(":snack") ? 5 : id.endsWith(":dinner") ? 6 : id.endsWith("-0") ? 1 : 4;
      return [...ids].sort((a, b) => rank(a) - rank(b)).slice(0, Math.round(ids.length * client.share));
    }
    const seed = `${client.id}|${date}`;
    const share = back <= 6 ? client.past[6 - back] / 100 : client.past[back % 6] / 100 + (rand(seed) - 0.5) * 0.2;
    const weak = idsBy(day)[client.weak];
    const order = (id) => rand(`${seed}|${id}`) + (weak.includes(id) ? 0.4 : 0);
    return [...ids].sort((a, b) => order(a) - order(b)).slice(0, Math.round(ids.length * Math.min(Math.max(share, 0), 1)));
  };
  function getChecks(client, date = today(), day = dayOn(client, date)) {
    return load(KEYS.log, {})[dayKey(client.id, date)] ?? sampleChecks(client, date, day);
  }

  const percentOf = (ids, checks) => ids.length ? Math.round((ids.filter((id) => checks.includes(id)).length / ids.length) * 100) : null;

  // Percent done per pillar plus overall, or null when there is nothing to score.
  const scoreDay = (client, date, program = programOn(client, date)) => {
    const day = program && date <= endOf(program) ? program.days[daysBetween(program.start, date)] : null;
    if (isBlank(day) || (program.since && date < program.since)) return null; // the program didn't exist yet on that date
    const checks = getChecks(client, date, day);
    const ids = idsBy(day);
    return { training: percentOf(ids.training, checks), nutrition: percentOf(ids.nutrition, checks), tasks: percentOf(ids.tasks, checks), overall: percentOf(idsOf(day), checks) };
  };

  // Seven values, oldest first, ending today. A null is a day with nothing planned.
  const lastWeek = (client) => {
    const frozen = load(KEYS.frozen, {});
    return Array.from({ length: 7 }, (_, i) => {
      const date = addDays(today(), i - 6);
      return scoreDay(client, date)?.overall ?? frozen[dayKey(client.id, date)] ?? (i < 6 && !load(KEYS.programs, {})[client.id] ? client.past[i] : null);
    });
  };
  // Keeps the recent trend when a program is moved.
  const freezeWeek = (client) => {
    const frozen = load(KEYS.frozen, {});
    lastWeek(client).slice(0, 6).forEach((v, i) => { if (v !== null) frozen[dayKey(client.id, addDays(today(), i - 6))] = v; });
    save(KEYS.frozen, frozen);
  };
  const average = (values) => {
    const real = values.filter((v) => v !== null && v !== undefined);
    return real.length ? Math.round(real.reduce((a, b) => a + b, 0) / real.length) : null;
  };
  const averageScores = (scores) => Object.fromEntries(["overall", ...PILLARS.map(([key]) => key)].map((key) => [key, average(scores.map((s) => s?.[key]))]));

  /* ----- A client's history ----- */

  const firstResult = (p) => (p.since > dayOne(p) ? p.since : dayOne(p));
  const checkIns = (client) => {
    const list = [];
    getPrograms(client).reverse().forEach((program) => {
      for (let date = endOf(program) < today() ? endOf(program) : today(); date >= firstResult(program); date = addDays(date, -1)) {
        const score = scoreDay(client, date, program);
        if (!score) continue;
        const i = daysBetween(program.start, date);
        list.push({ date, program, score, day: program.days[i], week: Math.floor(i / 7) + 1, mood: moodOn(client, date, score), weight: weightOn(client, date), note: noteOn(client, date, score) });
      }
    });
    return list; // newest first
  };

  const moodOn = (client, date, score) => (date === today() ? getMood(client) : find(MOODS, load(KEYS.moods, {})[dayKey(client.id, date)])
    ?? find(MOODS, score.overall >= 90 ? "fired-up" : score.overall >= 75 ? "good" : score.overall >= 55 ? "okay" : score.overall >= 35 ? "low" : "rough"));
  const noteOn = (client, date, score) => {
    if (date === today() || rand(`${client.id}|${date}|writes`) > 0.25) return ""; // most days come without one
    const notes = NOTES.find(([least]) => score.overall >= least)[1];
    return notes[Math.floor(rand(`${client.id}|${date}|note`) * notes.length)];
  };

  // Sample weigh-ins: the weekly numbers, counted back from today, with small daily swings in between.
  const weightOn = (client, date) => {
    const back = daysBetween(date, today());
    if (back < 0 || back > client.week * 7 + 56) return null;
    const last = client.weights.length - 1;
    const weekly = (k) => (k <= last ? client.weights[last - k] : client.weights[0] - ((client.weights[last] - client.weights[0]) / last) * 0.4 * (k - last) + (rand(`${client.id}|${k}|weight`) - 0.5) * 0.8);
    const k = Math.floor(back / 7);
    const part = (back % 7) / 7;
    const swing = part ? (rand(`${client.id}|${back}|swing`) - 0.5) * 0.7 : 0;
    return Math.round((weekly(k) * (1 - part) + weekly(k + 1) * part + swing) * 10) / 10;
  };
  // Oldest first, from a date or from the first one there is.
  const weighIns = (client, from = "") => {
    const list = [];
    for (let date = today(), value = weightOn(client, date); value !== null && date >= from; date = addDays(date, -1), value = weightOn(client, date)) list.unshift({ date, value });
    return list;
  };

  // Why a day needs the coach's attention, if it does. A day that isn't over can't be behind yet.
  const didSession = (w, checks) => w.exercises.some((x) => checks.includes(`x:${x.id}`));
  const missedWorkout = (client, d) => {
    if (d.date >= today()) return false;
    const checks = getChecks(client, d.date, d.day);
    return d.day.sessions.some((w) => w.exercises.length && !didSession(w, checks));
  };
  const LOW_SCORE = 60;
  const flagsOf = (client, d) => [
    d.date < today() && d.score.overall !== null && d.score.overall < LOW_SCORE && `Score under ${LOW_SCORE}%`,
    missedWorkout(client, d) && "Missed workout",
    ["rough", "low"].includes(d.mood.id) && `Mood ${d.mood.label}`,
    d.note && "Note from the client"
  ].filter(Boolean);

  // The last sign of life: a check-off or a message.
  const lastCheckIn = (client) => Math.max(Date.now() - client.seen * 36e5, getMessages(client).findLast((m) => m.from === "client")?.at ?? 0);
  // The next workout that isn't finished yet, also when it is in the next program: [name, when, sessions]
  const nextUp = (client) => {
    const done = scoreDay(client, today())?.training === 100;
    for (const p of getPrograms(client)) {
      const i = p.days.findIndex((d, n) => {
        const date = addDays(p.start, n);
        return d?.sessions.length && date <= endOf(p) && (date > today() || (date === today() && !done));
      });
      if (i < 0) continue;
      const date = addDays(p.start, i);
      const wait = daysBetween(today(), date);
      return [p.days[i].sessions.map((w) => w.name).join(" + "), wait === 0 ? "today" : wait === 1 ? "tomorrow" : wait < 7 ? fmt(date, { weekday: "long" }) : shortDate(date), p.days[i].sessions];
    }
    return null;
  };

  const rangeOf = (p) => `${shortDate(dayOne(p))} to ${shortDate(endOf(p))}`;
  // Puts a week-by-week plan on the calendar from a date on. Days of week 1 before that date are left out.
  const onCalendar = ({ weeks, days }, from) => {
    const start = mondayOf(from);
    const skip = daysBetween(start, from);
    return { weeks, start, first: skip ? from : undefined, days: days.map((d, i) => (i < skip ? null : clone(d))) };
  };
  // Whether a new program fits: { error }, or { ends } when a running or planned one would have to end early for it.
  const fitProgram = (client, weeks, from) => {
    const list = getPrograms(client);
    const until = addDays(mondayOf(from), weeks * 7 - 1);
    const now = programOn(client, today());
    if (now && from <= today()) return { error: `${now.name} is running today. Pick tomorrow or later, so today's check-ins stay with it.` };
    const later = list.find((p) => dayOne(p) >= from && dayOne(p) <= until);
    if (later) return { error: `That overlaps ${later.name}, ${rangeOf(later)}. Pick another start date or length.` };
    const ends = list.find((p) => dayOne(p) < from && endOf(p) >= from);
    return ends && from <= today() ? { error: `That overlaps ${ends.name}, ${rangeOf(ends)}. Pick a later start date.` } : { ends };
  };
  // Lets a program run its full length again, or up to the day before another one starts.
  const endBefore = (p, date) => {
    const { end, ...whole } = p;
    return date && fullEnd(p) >= date ? { ...whole, end: addDays(date, -1) } : whole;
  };
  // Adds a copy of a program to a client's list, next to the ones already there. Returns its id, or null if it couldn't be saved.
  const addProgram = (client, program, from) => {
    const { ends } = fitProgram(client, program.weeks, from);
    const added = { id: newId(), name: program.name, ...onCalendar(program, from), since: today() };
    return savePrograms(client, [...getPrograms(client).map((p) => (p.id === ends?.id ? endBefore(p, from) : p)), added]) ? added.id : null;
  };
  // Checks the dates in a form, asks before another program has to end early, then runs go. go returns a problem, or nothing.
  const askToFit = (client, name, weeks, input, go) => {
    const from = input.value;
    const { error, ends } = fitProgram(client, weeks, from);
    if (error) return invalid(input, error);
    if (!ends) return go();
    openSheet({
      title: `End ${ends.name} on ${shortDate(addDays(from, -1))} and start ${name} on ${shortDate(from)}?`, submit: "End and start", cancel: "Go back", small: true,
      body: `<p>${esc(ends.name)} was planned until ${shortDate(endOf(ends))}. All its days and check-ins are kept, and it moves to ${esc(firstName(client))}'s past programs.</p>`,
      onSubmit: () => {
        const problem = go();
        if (!problem) input.closest("dialog").close();
        return problem;
      }
    });
    return true; // the form stays open under the question
  };

  const nextHtml = (client) => {
    const next = nextUp(client);
    return next ? `${esc(next[0])}, <span class="when">${next[1]}</span>` : '<span class="hint">Nothing planned</span>';
  };

  // Where a program is in its run, for example "Week 2 of 4".
  const placeOf = (p) => {
    const i = daysBetween(p.start, today());
    return dayOne(p) > today() ? "Not started yet" : endOf(p) < today() ? (endOf(p) < fullEnd(p) ? `Ended in week ${weeksIn(p)} of ${p.weeks}` : "Finished") : `Week ${Math.floor(i / 7) + 1} of ${p.weeks}`;
  };
  // The scores of the days that are over, for one week or the whole program.
  const pastScores = (client, p, from = 0, to = p.days.length) => p.days.slice(from, to).map((_, i) => addDays(p.start, from + i)).filter((date) => date < today()).map((date) => scoreDay(client, date, p));

  const AT_RISK_BELOW = 60;
  const summarize = (client) => {
    const week = lastWeek(client);
    const avg = average(week);
    return { client, week, avg, percent: week[6], status: avg !== null && avg < AT_RISK_BELOW ? "at-risk" : "on-track", waiting: waitingOn(client) };
  };

  const programText = (client) => {
    const p = getProgram(client);
    const place = placeOf(p);
    if (statusOf(p) === "Past") return `${p.name}, finished ${shortDate(endOf(p))}`;
    return dayOne(p) > today() ? `${p.name}, starts ${shortDate(dayOne(p))}` : `${p.name}, ${place.toLowerCase()}`;
  };

  /* ================= Shared interface ================= */

  let toastBox, toastTimer;
  function toast(message, undo) {
    if (!toastBox) {
      toastBox = document.createElement("div");
      toastBox.className = "toast";
      toastBox.popover = "manual"; // top layer, so it also shows over an open dialog
      toastBox.setAttribute("role", "status");
      document.body.append(toastBox);
    }
    const hide = () => { if (toastBox.matches(":popover-open")) toastBox.hidePopover(); };
    clearTimeout(toastTimer);
    hide();
    toastBox.showPopover();
    toastBox.innerHTML = `<span>${esc(message)}</span>${undo ? '<button type="button">Undo</button>' : ""}`;
    toastBox.querySelector("button")?.addEventListener("click", () => { hide(); undo(); });
    toastTimer = setTimeout(hide, undo ? 8000 : 4000);
  }

  const STATUS = { "on-track": ["On track", "M3 11l5 5L17 4"], "at-risk": ["At risk", "M10 3v8M10 16.500v.1"] };
  const statusTag = (status) => `<span class="status ${status}"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="${STATUS[status][1]}"/></svg>${STATUS[status][0]}</span>`;

  const pressOnly = (group, active) => group.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", b === active));

  // One reusable form dialog. onSubmit returns an error message to stay open, or nothing to close.
  function openSheet({ title, body, submit, cancel = "Cancel", small, danger, onSubmit, setup }) {
    const dialog = document.createElement("dialog");
    dialog.className = small ? "sheet small" : "sheet";
    const titleId = `sheetTitle${document.querySelectorAll("dialog.sheet").length}`; // one sheet can open over another
    dialog.setAttribute("aria-labelledby", titleId);
    dialog.innerHTML = `<form novalidate>
      <header><h2 id="${titleId}">${esc(title)}</h2><button class="icon-btn" type="button" data-close aria-label="Close">${icon("close")}</button></header>
      <div class="sheet-body">${body}</div>
      <footer><p class="error" role="alert"></p><div class="actions"><button class="btn quiet" type="button" data-close>${esc(cancel)}</button><button class="btn${danger ? " final" : ""}${danger === "red" ? " red" : ""}" type="submit">${esc(submit)}</button></div></footer>
    </form>`;
    document.body.append(dialog);
    const form = dialog.querySelector("form");
    dialog.addEventListener("click", (e) => { if (e.target.closest("[data-close]")) dialog.close(); });
    dialog.addEventListener("close", () => dialog.remove());
    form.addEventListener("input", (e) => {
      if (!e.target.hasAttribute("aria-invalid")) return;
      e.target.removeAttribute("aria-invalid");
      form.querySelector("footer .error").textContent = "";
    });
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      form.querySelectorAll("[aria-invalid]").forEach((el) => el.removeAttribute("aria-invalid"));
      const error = onSubmit(form); // a message, nothing when all went well, or true to just stay open
      if (error === true) return;
      if (!error) return dialog.close();
      form.querySelector("footer .error").textContent = error;
      form.querySelector("[aria-invalid]")?.focus();
    });
    setup?.(form);
    dialog.showModal();
    ([...form.querySelectorAll("input, select, textarea")].find((el) => el.getClientRects().length) ?? form.querySelector("footer [data-close]")).focus();
  }
  const invalid = (input, message) => { input.setAttribute("aria-invalid", "true"); return message; };

  // A small bar for one pillar, in that pillar's color. The number is always beside it.
  const pillarBar = ([key, label, symbol], value, showLabel, empty = "None") => `<span class="pillar p-${key}" title="${label}">${icon(symbol)}<span class="${showLabel ? "pillar-name" : "visually-hidden"}">${label}</span><span class="pillar-bar" aria-hidden="true"><i style="width:${value ?? 0}%"></i></span><span class="pillar-value">${value === null ? empty : `${value}%`}</span></span>`;

  // The same score as a dot that fills up from the bottom. The number is in the tooltip and read out by screen readers.
  const pillarDot = ([key, label], value) => {
    const said = `${label} ${value === null ? "none" : `${value}%`}`;
    return `<span class="dot p-${key}" style="--fill:${value ?? 0}%" title="${said}"><span class="visually-hidden">${said}</span></span>`;
  };

  const bubbles = (client, messages) => messages.map((m) => `<li${m.from === "coach" ? ' class="coach-msg"' : ""}><span class="visually-hidden">${m.from === "coach" ? "You" : esc(firstName(client))}: </span>${esc(m.text)}<time>${ago(m.at)}</time></li>`).join("");
  const composer = (client) => `<form class="composer"><textarea id="messageText" rows="1" maxlength="600" aria-label="Message ${esc(firstName(client))}" placeholder="Message ${esc(firstName(client))}"></textarea><button class="btn" type="submit">Send</button></form>`;
  // Send button or Enter sends; Shift+Enter adds a line.
  const onSend = (root, getClient, sent) => {
    const send = () => {
      const box = $("messageText");
      const text = box.value.trim();
      if (text && !sendMessage(getClient(), text)) return;
      if (text) { box.value = ""; sent(); showUnread(); }
      $("messageText").focus();
    };
    root.addEventListener("submit", (e) => { e.preventDefault(); send(); });
    root.addEventListener("keydown", (e) => {
      if (e.target.id === "messageText" && e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); send(); }
    });
  };

  // A line over time. Pointing at it, or the arrow keys, shows the date and value of the nearest point.
  // ticks: [value, label] pairs for the left side. say: how a value reads.
  // What a tooltip holds: a title, then one line per value. rows: [label, value], or just [text].
  const tipHtml = (title, rows) => `<b>${esc(title)}</b>${rows.map(([label, value]) => `<span>${esc(label)}${value === undefined ? "" : `<strong>${esc(value)}</strong>`}</span>`).join("")}`;

  // average: a second, fainter line through the same dates.
  function trend(box, points, { name, say, ticks = [], height = 100, average = null, end = "Today" }) {
    const width = box.clientWidth;
    if (!width) return;
    if (!points.length) { box.innerHTML = '<p class="hint">Nothing to show for this period yet.</p>'; return; }
    const values = [...points.map((p) => p.value), ...ticks.map((t) => t[0])];
    const low = Math.min(...values);
    const span = Math.max(...values) - low || 1;
    const left = ticks.length ? 68 : 7;
    const right = width - 7;
    const base = height - 22;
    const last = points.length - 1;
    const total = daysBetween(points[0].date, points[last].date);
    const x = (i) => (total ? left + (daysBetween(points[0].date, points[i].date) / total) * (right - left) : (left + right) / 2);
    const y = (v) => base - 12 - ((v - low) / span) * (base - 24);
    box.innerHTML = `<svg viewBox="0 0 ${width} ${height}" style="height:${height}px" role="img" tabindex="0" aria-label="${name}, ${shortDate(points[0].date)}: ${say(points[0].value)}, ${shortDate(points[last].date)}: ${say(points[last].value)}. Use the arrow keys to read each day.">
      ${ticks.map(([v, label]) => `<line class="grid" x1="${left}" x2="${width}" y1="${y(v)}" y2="${y(v)}"/><text x="0" y="${y(v) + 5}">${label}</text>`).join("")}
      <line class="base" x1="${ticks.length ? left : 0}" x2="${width}" y1="${base}" y2="${base}"/>
      <line class="cross" y1="4" y2="${base}" visibility="hidden"/>
      ${average ? `<path class="average" d="${average.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join("")}"/>` : ""}
      <path class="line" d="${points.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(p.value).toFixed(1)}`).join("")}"/>
      ${points.map((p, i) => `<circle class="small-dot" cx="${x(i)}" cy="${y(p.value)}" r="${points.length > 35 ? 2 : 3}"/>`).join("")}
      <circle class="dot" cx="${x(last)}" cy="${y(points[last].value)}" r="5"/>
      ${total ? `<text x="${left}" y="${height - 5}">${shortDate(points[0].date)}</text>` : ""}<text x="${right}" y="${height - 5}" text-anchor="end">${points[last].date === today() ? end : shortDate(points[last].date)}</text>
    </svg><div class="tip" role="status" hidden></div>`;
    const svg = box.querySelector("svg");
    const [cross, dot, tip] = [".cross", ".dot", ".tip"].map((s) => box.querySelector(s));
    let at = last;
    const point = (i, on) => {
      at = i;
      dot.setAttribute("cx", x(i));
      dot.setAttribute("cy", y(points[i].value));
      cross.setAttribute("x1", x(i));
      cross.setAttribute("x2", x(i));
      cross.setAttribute("visibility", on ? "visible" : "hidden");
      tip.hidden = !on;
      if (!on) return;
      tip.innerHTML = tipHtml(dayDate(points[i].date), [[name, say(points[i].value)], ...(average ? [["7-day average", say(average[i])]] : [])]);
      const half = tip.offsetWidth / 2;
      tip.style.left = `${Math.min(Math.max(x(i), half), width - half)}px`;
      tip.style.top = `${y(points[i].value) - tip.offsetHeight - 14}px`;
    };
    const follow = (e) => {
      const px = e.clientX - svg.getBoundingClientRect().left;
      point(points.reduce((best, _, i) => (Math.abs(x(i) - px) < Math.abs(x(best) - px) ? i : best), 0), true);
    };
    svg.addEventListener("pointermove", follow);
    svg.addEventListener("pointerdown", follow);
    svg.addEventListener("pointerleave", () => point(last, false));
    svg.addEventListener("blur", () => point(last, false));
    svg.addEventListener("keydown", (e) => {
      const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
      if (!step) return;
      e.preventDefault();
      point(tip.hidden ? at : Math.min(Math.max(at + step, 0), last), true);
    });
  }
  const pounds = (v) => `${v.toFixed(1)} lb`;

  // The "Manage client" menu on a client's page.
  const menuHtml = (client) => `<button class="outline manage" type="button" popovertarget="clientMenu">${icon("gear")}Manage client${icon("chevron")}</button>
          <div class="menu" id="clientMenu" popover>
            <button type="button" data-menu="edit">Edit client info</button>
            <button type="button" data-menu="archive">${isArchived(client) ? "Restore client" : "Archive client"}</button>
            <hr>
            <button class="danger" type="button" data-menu="delete">Delete client</button>
          </div>`;
  // edited runs after new details are saved, archived after either change and again after Undo, deleted once the client is gone.
  function wireMenu(root, getClient, { edited, archived, deleted }) {
    const refocus = () => root.querySelector("[popovertarget]").focus({ preventScroll: true }); // the header was redrawn
    root.addEventListener("click", (e) => {
      const act = e.target.closest("[data-menu]")?.dataset.menu;
      if (!act) return;
      $("clientMenu").hidePopover();
      const target = getClient();
      if (act === "edit") {
        return openSheet({
          title: "Edit client info", submit: "Save", small: true,
          body: `${personFields(target)}<div class="field"><label for="personGoal">Goal (optional)</label><input id="personGoal" type="text" maxlength="120" autocomplete="off" placeholder="Run a first 5K" value="${esc(target.goal)}"></div>`,
          onSubmit: () => {
            const wrong = personError(target);
            if (wrong) return wrong;
            const { name, email } = readPerson();
            if (!saveIn(KEYS.info, target.id, { name, email, goal: $("personGoal").value.trim() })) return "Couldn't save. This browser's storage is full or blocked.";
            allClients(); // puts the new details on the client
            edited();
            queueMicrotask(refocus); // once the form has closed
            toast("Client info saved");
          }
        });
      }
      if (act === "archive") {
        const away = !isArchived(target);
        if (!setArchived(target, away)) return;
        archived(false);
        refocus();
        showUnread();
        return toast(`${target.name} ${away ? "archived" : "restored"}`, () => { setArchived(target, !away); archived(true); showUnread(); });
      }
      openSheet({
        title: `Delete ${target.name}?`, submit: "Delete", small: true, danger: "red",
        body: `<p>This removes ${target.their ?? "their"} program, history and messages. This can't be undone.</p>`,
        onSubmit: () => {
          if (!deleteClient(target)) return "Couldn't delete. This browser's storage is full or blocked.";
          deleted(target);
        }
      });
    });
    // The menu opens under its button.
    root.addEventListener("beforetoggle", (e) => {
      if (e.target.id !== "clientMenu" || e.newState !== "open") return;
      const box = root.querySelector("[popovertarget]").getBoundingClientRect();
      e.target.style.top = `${box.bottom + 2}px`;
      e.target.style.right = `${document.documentElement.clientWidth - box.right}px`;
    }, true);
  }

  function showUnread() {
    const link = document.querySelector('.nav a[href="messages.html"]');
    const count = activeClients().filter(isUnread).length;
    link.querySelector(".badge")?.remove();
    if (count) link.insertAdjacentHTML("beforeend", `<b class="badge">${count}<span class="visually-hidden"> unread</span></b>`);
  }

  // A page with unsaved work can set this to ask before leaving.
  let leaveGuard = (go) => go();

  function initShell() {
    showUnread();
    window.addEventListener("storage", showUnread);

    document.querySelectorAll("[data-reset]").forEach((button) => button.addEventListener("click", () => leaveGuard(() => {
      if (!confirm("Reset everything? This clears programs, templates, check-offs, messages and invites saved in this browser.")) return;
      Object.keys(localStorage).filter((key) => key.startsWith("riup.")).forEach((key) => localStorage.removeItem(key));
      location.href = location.pathname;
    })));
    document.addEventListener("click", (e) => {
      document.querySelectorAll("details.coach[open]").forEach((d) => { if (!d.contains(e.target)) d.open = false; });
    });
  }

  // Redraw when another tab saves something, or when the back button restores a cached page.
  function keepFresh(render) {
    window.addEventListener("storage", render);
    window.addEventListener("pageshow", (e) => { if (e.persisted) render(); });
  }

  /* ================= Clients ================= */

  function sparkline(values) {
    const x = (i) => 3 + i * (86 / 6);
    const y = (v) => 27 - v * 0.24;
    let d = "";
    values.forEach((v, i) => { if (v !== null) d += `${d && values[i - 1] !== null ? "L" : "M"}${x(i).toFixed(1)} ${y(v).toFixed(1)}`; });
    const end = values.findLastIndex((v) => v !== null);
    const label = `Last 7 days, oldest first: ${values.map((v) => (v === null ? "nothing planned" : `${v}%`)).join(", ")}`;
    return `<svg class="spark" viewBox="0 0 92 30" role="img" aria-label="${label}"><title>${label}</title><path d="${d}"/>${end < 0 ? "" : `<circle cx="${x(end)}" cy="${y(values[end])}" r="5"/>`}</svg>`;
  }

  /* ----- Invites, shared by the Invite page, Add client and Assign ----- */

  const SAMPLE_INVITES = [
    { name: "Theo Grant", email: "theo@example.com", program: "Strength Base", sentAt: Date.now() - 2 * 864e5 },
    { name: "Alicia Moreno", email: "alicia@example.com", program: "First 5K", sentAt: Date.now() - 5 * 864e5 }
  ];
  const getInvites = () => load(KEYS.invites, SAMPLE_INVITES);
  const addInvite = (person) => save(KEYS.invites, [person, ...getInvites()]);
  const sameEmail = (a, b) => a.toLowerCase() === b.toLowerCase();
  const validEmail = (value) =>
    /^[a-z0-9_%+'-]+(\.[a-z0-9_%+'-]+)*@([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/i.test(value);
  // self: the client whose own email it is, when editing one.
  const emailError = (value, self) => {
    if (!value) return "Enter an email address.";
    if (!validEmail(value)) return "Enter a full email address, like name@example.com.";
    if (getInvites().some((i) => sameEmail(i.email, value))) return "That email already has a pending invite.";
    const known = allClients().find((c) => c !== self && sameEmail(c.email, value));
    if (known) return isArchived(known) ? "That email belongs to an archived client. Restore them from the Archived filter on the dashboard." : "That email belongs to a client you already coach.";
    return "";
  };
  // Name and email in a form dialog.
  const personFields = ({ name = "", email = "" } = {}) => `<div class="field"><label for="personName">Name</label><input id="personName" type="text" maxlength="60" autocomplete="off" value="${esc(name)}"></div>
    <div class="field"><label for="personEmail">Email</label><input id="personEmail" type="email" maxlength="254" autocomplete="off" autocapitalize="none" spellcheck="false" value="${esc(email)}"></div>`;
  const personHtml = personFields();
  const NOT_SENT = '<p class="hint">Email isn\'t connected yet, so nothing is delivered.</p>';
  const personError = (self) => {
    if (!$("personName").value.trim()) return invalid($("personName"), "Enter a name.");
    const wrong = emailError($("personEmail").value.trim(), self);
    return wrong && invalid($("personEmail"), wrong);
  };
  const readPerson = () => ({ name: $("personName").value.trim(), email: $("personEmail").value.trim(), sentAt: Date.now() });

  // The client table on the dashboard. A row, like its button, opens the profile. redrawn: runs with every active client after each redraw.
  function initRoster(redrawn) {
    let filter = "all";

    const row = ({ client, week, avg, percent, status }) => {
      const mood = getMood(client);
      const link = `href="client.html?id=${client.id}"`;
      return `<li class="client-row ${isArchived(client) ? "archived" : status}">
        <div class="who">${avatar(client)}<div><a class="row-open" ${link}>${esc(client.name)}</a><small>${esc(programText(client))}</small></div></div>
        <div class="today-cell"><span class="cell-name">Today </span>${percent === null ? '<span class="hint">Nothing planned</span>' : `<b>${percent}%</b><span class="bar" aria-hidden="true"><i style="width:${percent}%"></i></span><span class="visually-hidden">done today</span>`}</div>
        <div class="week-cell"><span class="cell-name">Last 7 days </span>${sparkline(week)}<span>${avg === null ? "No data" : `${avg}%`}<span class="visually-hidden"> average</span></span></div>
        <div class="mood-cell" title="${mood.label}"><b class="cell-name">Mood </b>${face(mood)}<span>${mood.label}</span></div>
        ${isArchived(client) ? `<button class="outline" type="button" data-restore="${client.id}" aria-label="Restore ${esc(client.name)}">Restore</button>` : statusTag(status)}
        <div class="seen-cell"><span class="cell-name">Last check-in </span>${ago(lastCheckIn(client))}</div>
        <div class="next-cell"><span class="cell-name">Next up </span>${nextHtml(client)}</div>
        <a class="outline view" ${link} aria-label="View client ${esc(client.name)}">View client</a>
      </li>`;
    };

    const render = () => {
      const from = addDays(today(), -6);
      const sameMonth = from.slice(0, 7) === today().slice(0, 7);
      $("todayHead").innerHTML = `Today <span class="when">${shortDate(today())}</span>`;
      $("weekHead").innerHTML = `Last 7 days <span class="when">${shortDate(from)} to ${sameMonth ? toDate(today()).getDate() : shortDate(today())}</span>`;
      const all = activeClients().map(summarize);
      const query = $("rosterSearch").value.trim();
      const archived = filter === "archived";
      $("rosterTitle").textContent = archived ? "Archived clients" : "Active clients";
      const pool = archived ? allClients().filter(isArchived).map(summarize) : all;
      const shown = pool.filter((r) => (filter === "all" || archived || r.status === filter) && r.client.name.toLowerCase().includes(query.toLowerCase()));
      const group = { all: "", "on-track": " in On track", "at-risk": " in At risk", archived: " in Archived" }[filter];
      $("roster").innerHTML = shown.map(row).join("") || `<li class="none-row">${query ? `No client matches "${esc(query)}"${group}.` : archived ? "No archived clients. Archive someone from the menu in their profile." : "No clients in this group right now."}</li>`;
      redrawn(all);
    };

    $("rosterSearch").value = "";
    $("rosterSearch").addEventListener("input", render);
    const setFilter = (next) => {
      filter = next;
      pressOnly($("filters"), $("filters").querySelector(`[data-filter="${next}"]`));
      render();
    };
    $("filters").addEventListener("click", (e) => {
      const button = e.target.closest("button");
      if (button) setFilter(button.dataset.filter);
    });
    $("roster").addEventListener("click", (e) => {
      const restore = e.target.closest("[data-restore]");
      if (!restore) return;
      const client = findClient(restore.dataset.restore);
      if (client && !setArchived(client, false)) return;
      render();
      showUnread();
      if (client) toast(`${client.name} restored`);
      $("filters").querySelector('[aria-pressed="true"]').focus({ preventScroll: true });
    });
    render();
    keepFresh(render);
    // Shows one whole group, so a leftover search can't hide part of it.
    return { show: (group) => { $("rosterSearch").value = ""; setFilter(group); } };
  }

  function initDashboard() {
    const hour = new Date().getHours();
    $("greeting").textContent = `Good ${hour < 12 ? "morning" : hour < 18 ? "afternoon" : "evening"}, Coach Sam`;

    const redrawn = (all) => {
      // Say which day the numbers cover, and when they were last worked out.
      $("asOfDate").textContent = `Today, ${fmt(today(), { weekday: "long", month: "long", day: "numeric" })}`;
      $("asOfTime").textContent = `Updated ${new Date().toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}`;
      $("statActive").textContent = all.length;
      $("statAverage").textContent = `${average(all.map((r) => r.avg)) ?? 0}%`;
      $("statRisk").textContent = all.filter((r) => r.status === "at-risk").length;
      $("statWaiting").textContent = all.filter((r) => r.waiting).length;
    };
    const { show } = initRoster(redrawn);
    $("stats").addEventListener("click", (e) => {
      const card = e.target.closest("[data-show]");
      if (!card) return;
      show(card.dataset.show);
      $("rosterTitle").scrollIntoView({ block: "nearest" });
    });

    $("addClient").addEventListener("click", () => openSheet({
      title: "Add client", submit: "Send invite", small: true,
      body: `${personHtml}<div class="field"><label for="personProgram">Starting program (optional)</label><select id="personProgram"><option value="">Decide later</option>${getStarters().map((t) => `<option value="${esc(t.name)}">${esc(t.name)} (${plural(t.weeks, "week")})</option>`).join("")}</select></div>${NOT_SENT}`,
      onSubmit: () => {
        const wrong = personError();
        if (wrong) return wrong;
        const person = { ...readPerson(), program: $("personProgram").value };
        if (!addInvite(person)) return "Couldn't save. This browser's storage is full or blocked.";
        toast(`${person.name} added to pending invites on the Invite page`);
      }
    }));
  }

  /* ================= Client profile ================= */

  // Sample weights for lifts that are prescribed by effort (RPE and the like), where the client picks the weight.
  const SAMPLE_WEIGHTS = { "bench press": 105, "incline bench press": 85, "back squat": 155, "front squat": 115, deadlift: 205, "romanian deadlift": 135, "trap bar deadlift": 155, "overhead press": 60, "dumbbell shoulder press": 30, "lat pulldown": 100, "seated row": 90, "leg press": 230, "hip thrust": 155, "triceps pushdown": 40 };
  // The weight a client logged for an exercise they checked off: { load, loadUnit }, or null when none belongs to it.
  // Sample clients start a program a little under the plan and add weight as the weeks go by.
  const loggedWeight = (client, date, week, x) => {
    const own = ["lb", "kg"].includes(x.loadUnit);
    const plan = own ? x.load : x.loadUnit === "body" ? null : SAMPLE_WEIGHTS[x.exercise.trim().toLowerCase()];
    if (!plan) return null;
    const loadUnit = own ? x.loadUnit : "lb";
    const checks = load(KEYS.log, {})[dayKey(client.id, date)];
    if (plan <= 20 || (own && checks && !checks.includes(SAMPLE))) return { load: plan, loadUnit };
    const step = loadUnit === "kg" ? 2.5 : 5;
    const pace = 0.5 + rand(`${client.id}|${x.exercise}|pace`) * 0.5;
    const offDay = rand(`${client.id}|${date}|${x.exercise}|off`) < 0.12 ? step : 0;
    const most = Math.floor((plan * 1.2) / step) * step;
    return { load: Math.max(step, Math.min(plan - (plan >= 100 ? 2 : 1) * step + Math.round(pace * (week - 1)) * step, most) - offDay), loadUnit };
  };

  // copyButton(pillar): an extra button beside each title
  const resultsHtml = (client, day, date, week, score, copyButton = () => "") => {
    const checks = getChecks(client, date, day);
    const sampled = checks.includes(SAMPLE) || !load(KEYS.log, {})[dayKey(client.id, date)];
    // Sample clients sometimes eat a little differently than prescribed.
    const varies = (id, odds) => sampled && rand(`${client.id}|${date}|${id}|actual`) < odds;
    const line = (id, title, asked, got, missed, tag = "", note = "", same = got === asked) => {
      const done = checks.includes(id);
      const changed = done && !same;
      return `<tr class="${done ? (changed ? "changed" : "done") : "missed"}"><td><b>${tag ? `<span class="ex-tag">${tag}</span> ` : ""}${esc(title)}</b>${asked ? `<small>${esc(asked)}</small>` : ""}${note ? `<small class="cue">${esc(note)}</small>` : ""}</td><td>${done ? `<b>${changed ? "Done, changed" : "Done"}</b>${got ? `<small>${esc(got)}</small>` : ""}` : `<b>${date === today() ? "Not yet" : missed}</b>`}</td></tr>`;
    };
    const rows = {
      training: day.sessions.flatMap((w) => {
        const blocks = layoutOf(w);
        const did = ({ x, tag }, group) => {
          const used = loggedWeight(client, date, week, x);
          // A weight logged for "RPE 8" is the answer to it, not a change of plan.
          return line(`x:${x.id}`, x.exercise, exerciseText(x, group), exerciseText({ ...x, ...used }, group), "Missed", tag, x.note, !used || used.loadUnit !== x.loadUnit || used.load === x.load);
        };
        const title = (text, kind) => `<tr class="${kind}"><th colspan="2" scope="colgroup">${esc(text)}</th></tr>`;
        return [day.sessions.length > 1 && title(w.name, "of-session"), ...blocks.flatMap((b) => [hasBlocks(blocks) && title(b.label, "of-block"),
          ...b.entries.flatMap((e) => (e.group ? [title(groupText(e.group), "of-group"), ...e.items.map((i) => did(i, e.group))] : did(e)))])].filter(Boolean);
      }),
      nutrition: (day.meals?.items ?? []).map((m) => line(`m:${m.id}`, mealTitle(m), macroText(m), macroText(m.protein > 15 && varies(m.id, 0.25) ? { ...m, protein: m.protein - 8, carbs: m.carbs + 10 } : m), "Not logged")),
      tasks: (day.tasks?.tasks ?? []).map((t) => line(`t:${t.id}`, t.text, "", "", "Missed"))
    };
    return `<div class="editor-cols review">${PILLARS.map((x) => `<section><h4>${pillarBar(x, score[x[0]], true, x[0] === "training" && day.rest ? "Rest" : "None")}${copyButton(x[0])}</h4>${rows[x[0]].length
        ? `<table><thead><tr><th scope="col">Prescribed</th><th scope="col">Completed</th></tr></thead><tbody>${rows[x[0]].join("")}</tbody></table>`
        : `<p class="hint">${x[0] === "training" && day.rest ? "Rest day." : "Nothing prescribed."}</p>`}</section>`).join("")}</div>`;
  };

  function initClient() {
    const asked = new URLSearchParams(location.search);
    const client = findClient(asked.get("id"));
    if (!client) {
      $("main").innerHTML = '<h1>Client not found</h1><p class="hint">This client was deleted, or the link is wrong. <a href="index.html">Back to dashboard</a></p>';
      return;
    }
    const TABS = [["overview", "Overview"], ["program", "Program"], ["checkins", "Check-ins"], ["messages", "Messages"]];
    let tab = null;
    let picked = null;      // the program Overview and Check-ins show: its id, or null for the current one
    let openDate = null;    // the check-in that is unfolded
    let openWeeks = null;   // the weeks that are unfolded, or null for just the newest one
    let filter = "all";     // which check-ins are listed
    let view = "list";      // or "calendar"
    let onlyWeek = null;    // check-ins of just this week, after a click on it in Overview
    const range = { adherence: "program", weight: "program", lifts: "program", mood: "program" }; // what each card covers
    let month = null;       // the month the calendar shows, like "2026-12"
    let planner = false;    // the calendar is built the first time its tab opens

    const drawHead = () => {
      document.title = `${client.name} | RIUP Coach`;
      const p = getProgram(client);
      const coming = comingUp(client);
      const next = coming?.id === p.id ? null : coming;
      $("profileHead").innerHTML = `${avatar(client)}
        <div><div class="title-row"><h1>${esc(client.name)}</h1>${isArchived(client) ? '<span class="info-tag">Archived</span>' : statusTag(summarize(client).status)}</div>
          <p><strong>${esc(p.name)}</strong> · ${placeOf(p)} · <span class="when">${rangeOf(p)}</span></p>${next ? `<p class="next-program">Next: ${esc(next.name)}, <span class="when">${shortDate(dayOne(next))}</span></p>` : ""}${client.goal ? `<p class="client-goal">Goal: ${esc(client.goal)}</p>` : ""}</div>
        <div class="actions">${menuHtml(client)}</div>`;
      $("tabs").innerHTML = TABS.map(([id, label]) => `<button type="button" role="tab" id="for-${id}" data-go="${id}" aria-controls="tab-${id}" aria-selected="${id === tab}"${id === tab ? "" : ' tabindex="-1"'}>${label}${id === "messages" && isUnread(client) ? '<i class="dot"><span class="visually-hidden"> unread</span></i>' : ""}</button>`).join("");
    };

    /* ----- The program that Overview and Check-ins show ----- */

    const pickHtml = () => {
      const list = getPrograms(client);
      const of = (status) => list.filter((p) => statusOf(p) === status);
      const now = getProgram(client).id;
      const say = { Current: () => "current", Upcoming: (p) => `starts ${shortDate(dayOne(p))}`, Past: rangeOf };
      return `<label class="range-pick"><span class="visually-hidden">Program to show</span><select id="programPick">${[...of("Current"), ...of("Upcoming"), ...of("Past").reverse()].map((p) => `<option value="${p.id}"${p.id === (picked ?? now) ? " selected" : ""}>${esc(p.name)} (${say[statusOf(p)](p)})</option>`).join("")}</select></label>`;
    };
    // The program picked, the days it covers so far, and the check-ins on them, newest first.
    const showing = () => {
      const list = getPrograms(client);
      if (!find(list, picked)) picked = null; // removed, or never picked
      const p = find(list, picked) ?? getProgram(client);
      const all = checkIns(client);
      return { list, p, all, from: firstResult(p), to: endOf(p) < today() ? endOf(p) : today(), days: all.filter((d) => d.program.id === p.id) };
    };
    const between = (from, to) => `<span class="when">${shortDate(from)} to ${shortDate(to)}</span>`;
    // Today only counts once it's over.
    const finished = (days) => days.filter((d) => d.date < today());
    // Takes the place of everything else while the program picked hasn't started.
    const waitingHtml = (p) => {
      const other = getProgram(client);
      return `<section class="not-started"><h2>${esc(p.name)} starts ${shortDate(dayOne(p))}</h2><p class="hint">Results show up here after the first full day.</p>${other.id === p.id ? "" : `<button class="link" type="button" data-see="${other.id}">View ${esc(other.name)} results</button>`}</section>`;
    };

    /* ----- Overview ----- */

    // The first and last day of each week.
    const weeksOf = (p) => Array.from({ length: weeksIn(p) }, (_, w) => [addDays(p.start, w * 7), addDays(p.start, w * 7 + 6)]);
    const countMood = (days, mood) => days.filter((d) => d.mood === mood).length;
    const usualMood = (days) => days.map((d) => d.mood).reduce((best, m) => (countMood(days, m) > countMood(days, best) ? m : best)); // a tie goes to the latest
    const averageOf = (days) => averageScores(finished(days).map((d) => d.score));
    const within = (days, from, to) => days.filter((d) => d.date >= from && d.date <= to);
    const signed = (n, unit) => `${n > 0 ? "+" : n < 0 ? "\u2212" : ""}${Math.abs(n)}${unit}`;
    const round1 = (n) => Math.round(n * 10) / 10;

    // The dates a card covers. "This week" and "Last 4 weeks" are whole weeks of the program, up to today or its last day.
    const periodOf = ({ from, to, days }, id) => {
      const week = mondayOf(to);
      const start = { week, month: addDays(week, -21), program: from }[range[id]];
      const first = start > from ? start : from;
      return { from: first, to, days: within(days, first, to) };
    };
    // An element with a tooltip: data-tip holds the title and the lines, for screen readers it's the label.
    const tipFor = (title, rows) => `data-tip="${esc(JSON.stringify([title, rows]))}" aria-label="${esc(`${title}. ${rows.map((row) => row.join(" ")).join(", ")}`)}"`;

    const timelineHtml = ({ p, from, to }) => {
      let [due, done] = [0, 0];
      p.days.forEach((day, i) => {
        const date = addDays(p.start, i);
        if (!day?.sessions.length || date < from || date > to) return;
        const checks = getChecks(client, date, day);
        day.sessions.filter((w) => w.exercises.length).forEach((w) => {
          const did = didSession(w, checks);
          if (did) done += 1;
          if (did || date < today()) due += 1; // today's workout isn't late yet
        });
      });
      const [first, last] = [dayOne(p), endOf(p)];
      const through = Math.round(((daysBetween(first, to) + 1) / (daysBetween(first, last) + 1)) * 100);
      return `<section class="timeline" aria-label="Program timeline"><div><strong>${placeOf(p)}</strong>
          <div class="timeline-bar" role="progressbar" aria-label="Through the program" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${through}"><i style="width:${through}%"></i></div>
          <p class="when"><span>${shortDate(first)}</span><span>${shortDate(last)}</span></p></div>
        <p class="timeline-done"><span>Workouts done</span> <strong>${done} of ${due}</strong></p></section>`;
    };

    /* Card 1: is the work getting done? */
    const adherenceHtml = (now, period) => {
      const { list, p, all, days } = now;
      const kind = range.adherence;
      const over = statusOf(p) === "Past";
      const avg = averageOf(period.days);
      // The same stretch before this one. For a whole program that is the program before it.
      const earlier = kind === "program" && list.findLast((x) => endOf(x) < now.from && all.some((d) => d.program.id === x.id));
      const before = averageOf(kind === "program" ? (earlier ? all.filter((d) => d.program.id === earlier.id) : []) : within(days, addDays(mondayOf(period.from), kind === "week" ? -7 : -28), addDays(mondayOf(period.from), -1)));
      const by = avg.overall === null || before.overall === null ? null : avg.overall - before.overall;
      const versus = kind === "program" ? earlier?.name : kind === "month" ? "the 4 weeks before" : over ? "the week before" : "last week";
      const weeks = weeksOf(p);
      const columns = kind === "week"
        ? Array.from({ length: 7 }, (_, i) => addDays(mondayOf(period.to), i)).map((date) => {
          const d = days.find((x) => x.date === date);
          return { week: Math.floor(daysBetween(p.start, date) / 7), date, now: date === today(), later: date > today() && date <= endOf(p), rest: d?.day.rest, avg: averageScores([d?.score]), label: `${fmt(date, { weekday: "short" })}<br>${toDate(date).getDate()}`, title: `${dayDate(date)}${date === today() ? ", so far" : ""}` };
        })
        : weeks.map(([from, to], w) => ({ week: w, now: from <= today() && to >= today(), later: from > today(), avg: averageOf(within(days, from, to)), label: w + 1, title: `Week ${w + 1}, ${shortDate(from)} to ${shortDate(to)}`, from, to })).filter((col) => kind === "program" || (col.to >= period.from && col.from <= period.to));
      const cell = (col, [key, name]) => {
        const value = col.avg[key];
        if (col.later) return `<td><span class="heat later"><span class="visually-hidden">${esc(col.title)}, upcoming</span></span></td>`;
        if (col.avg.overall === null) return '<td><span class="heat none">\u2013</span></td>';
        const text = value === null ? (col.rest && key === "training" ? "Rest" : "\u2013") : `${value}%`;
        // The shades skip the middle, where neither light nor dark text would be easy to read.
        const shade = value === null ? 0 : value < 70 ? Math.round(6 + value * 0.62) : Math.round(78 + (value - 70) * 0.73);
        const rows = [["Overall", `${col.avg.overall}%`], ...PILLARS.map(([id, title]) => [title, col.avg[id] === null ? (id === "training" && col.rest ? "Rest" : "None") : `${col.avg[id]}%`])];
        return `<td><button type="button" class="heat p-${key}${value === null ? " none" : value < 70 ? "" : " strong"}" style="--shade:${shade}%" data-week-cell="${col.week}"${col.date ? ` data-day="${col.date}"` : ""} ${tipFor(col.title, rows).replace('aria-label="', `aria-label="${name} ${text}. `)}>${text}</button></td>`;
      };
      return `${avg.overall === null ? '<p class="hint adherence-now">The first number shows up after a full day.</p>' : `<p class="adherence-now"><strong class="big">${avg.overall}%</strong>${by === null ? "" : ` <span class="change${by ? (by > 0 ? " up" : " down") : ""}">${signed(by, "%")} vs ${esc(versus)}</span>`}</p>`}
        <div class="heat-scroll"><table class="heat-table${columns.length > 8 ? " many" : ""}"><thead><tr><th scope="col">${kind === "week" ? "Day" : "Week"}</th>${columns.map((col) => `<th scope="col"${col.now ? ' class="now"' : ""}><span>${col.label}</span></th>`).join("")}</tr></thead>
        <tbody>${PILLARS.map((x) => `<tr><th scope="row" class="p-${x[0]}">${icon(x[2])}<span>${x[1]}</span></th>${columns.map((col) => cell(col, x)).join("")}</tr>`).join("")}</tbody></table></div>`;
    };

    /* Card 2: is it working? */
    const weightHtml = (now, { from, to }) => {
      const points = weighIns(client, from).filter((x) => x.date <= to);
      if (!points.length) return '<p class="hint">No weigh-ins for these dates.</p>';
      const change = round1(points.at(-1).value - points[0].value);
      const days = daysBetween(points[0].date, points.at(-1).date);
      const figures = [["Start", pounds(points[0].value)], ["Current", pounds(points.at(-1).value)], ["Change", signed(change, " lb")], ["Avg per week", days < 7 ? "\u2013" : signed(round1(change / (days / 7)), " lb/week")]];
      return `<dl class="figures">${figures.map(([name, value]) => `<div><dt>${name}</dt><dd>${value}</dd></div>`).join("")}</dl><div class="trend" id="weightChart"></div><p class="line-key"><span>Weigh-in</span><span>7-day average</span></p>`;
    };
    const drawWeight = (now) => {
      const { from, to } = periodOf(now, "weight");
      if (!$("weightChart")) return;
      const all = weighIns(client, addDays(from, -6)).filter((x) => x.date <= to);
      const points = all.filter((x) => x.date >= from);
      const smooth = points.map(({ date }) => { const near = all.filter((x) => x.date <= date && x.date > addDays(date, -7)); return near.reduce((sum, x) => sum + x.value, 0) / near.length; });
      const values = points.map((x) => x.value);
      // At least 5 lb of room above and below, on round numbers, so small changes look small.
      const [low, high] = [Math.min(...values) - 5, Math.max(...values) + 5];
      const step = [5, 10, 20, 50].find((n) => (Math.ceil(high / n) - Math.floor(low / n)) <= 5) ?? 100;
      const ticks = [];
      for (let v = Math.floor(low / step) * step; v < high + step; v += step) ticks.push([v, `${v} lb`]);
      trend($("weightChart"), points, { name: "Weight", say: pounds, height: 200, ticks, average: smooth });
    };

    /* Card 3: is strength going up? */
    // The big lifts come first, then whatever is heaviest.
    const BIG_LIFTS = [/^(back |barbell )?squat/i, /^bench press/i, /^(trap bar )?deadlift/i, /^(overhead|military) press/i, /^(front|goblet|dumbbell) squat/i, /press|row|pulldown|thrust|deadlift|lunge|squat/i];
    const liftsHtml = ({ p, days }, { from, to }) => {
      const lifts = new Map(); // name: its logs, oldest first, with the best weight of each day
      [...days].reverse().forEach((d) => {
        const checks = getChecks(client, d.date, d.day);
        exercisesOf(d.day).filter((x) => checks.includes(`x:${x.id}`)).forEach((x) => {
          const used = loggedWeight(client, d.date, d.week, x);
          if (!used) return;
          const key = `${x.exercise.trim().toLowerCase()}|${used.loadUnit}`;
          const lift = lifts.get(key) ?? { name: x.exercise, unit: used.loadUnit, logs: [] };
          lifts.set(key, lift);
          if (lift.logs.at(-1)?.date === d.date) lift.logs.at(-1).load = Math.max(lift.logs.at(-1).load, used.load);
          else lift.logs.push({ date: d.date, load: used.load });
        });
      });
      const best = (logs) => Math.max(...logs.map((x) => x.load));
      const rank = (lift) => { const at = BIG_LIFTS.findIndex((like) => like.test(lift.name)); return at < 0 ? BIG_LIFTS.length : at; };
      const top = [...lifts.values()].sort((a, b) => rank(a) - rank(b) || best(b.logs) - best(a.logs)).slice(0, 4);
      if (!top.length) return `<p class="hint">No weights logged in ${esc(p.name)} yet.</p>`;
      const row = ({ name, unit, logs }) => {
        const shown = logs.filter((x) => x.date >= from && x.date <= to);
        if (!shown.length) return `<tr><th scope="row">${esc(name)}</th><td colspan="4" class="hint">Not logged on these dates</td></tr>`;
        const change = best(shown) - shown[0].load;
        return `<tr><th scope="row">${esc(name)}</th><td>${shown[0].load} ${unit}</td><td><b>${best(shown)} ${unit}</b></td><td class="change${change > 0 ? " up" : ""}">${change ? signed(change, ` ${unit}`) : "Same"}</td><td>${sparkHtml(name, unit, shown)}</td></tr>`;
      };
      return `<table class="lifts"><thead><tr><th scope="col">Lift</th><th scope="col">Start</th><th scope="col">Best</th><th scope="col">Change</th><th scope="col"><span class="visually-hidden">Trend</span></th></tr></thead><tbody>${top.map(row).join("")}</tbody></table>`;
    };
    const sparkHtml = (name, unit, logs) => {
      const loads = logs.map((x) => x.load);
      const [low, high] = [Math.min(...loads), Math.max(...loads)];
      const span = Math.max(high - low, 10); // a 5 lb step shouldn't look like a leap
      const at = logs.map((x, i) => [logs.length > 1 ? 5 + (i / (logs.length - 1)) * 80 : 85, 14 - ((x.load - (low + high) / 2) / span) * 18]);
      return `<svg class="spark-line" viewBox="0 0 90 28" role="img" tabindex="0" ${tipFor(name, logs.slice(-6).map((x) => [shortDate(x.date), `${x.load} ${unit}`]))}><path d="${at.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join("")}"/><circle cx="${at.at(-1)[0]}" cy="${at.at(-1)[1]}" r="3.5"/></svg>`;
    };

    /* Card 4: how does it feel? */
    const moodHtml = ({ p }, { from, to, days }) => {
      if (!days.length) return '<p class="hint">No check-ins for these dates.</p>';
      const moods = [...MOODS].reverse().map((mood) => ({ ...mood, count: countMood(days, mood) }));
      const weeks = weeksOf(p).map(([start], w) => [w, Array.from({ length: 7 }, (_, i) => addDays(start, i)).filter((date) => date <= to)]).filter(([, dates]) => dates.length && dates.at(-1) >= from);
      const one = (date) => {
        const d = days.find((x) => x.date === date);
        if (!d) return "<li></li>";
        return `<li class="m-${d.mood.id}${d.note ? " noted" : ""}" role="img" tabindex="0" ${tipFor(dayDate(date), [["Mood", d.mood.label], ...(d.note ? [[`"${d.note}"`]] : [])])}>${face(d.mood)}</li>`;
      };
      return `<div class="mood-bar">${moods.filter((m) => m.count).map((m) => `<i class="m-${m.id}" style="flex-grow:${m.count}" role="img" ${tipFor(m.label, [["Days", m.count], ["Share", `${Math.round((m.count / days.length) * 100)}%`]])}></i>`).join("")}</div>
        <p class="mood-key">${moods.map((m) => `<span class="m-${m.id}">${m.label} <b>${m.count}</b></span>`).join("")}</p>
        <div class="mood-weeks">${weeks.map(([w, dates]) => `<div><small>Week ${w + 1}</small><ul aria-label="Week ${w + 1}">${dates.map(one).join("")}</ul></div>`).join("")}</div>`;
    };

    const CARDS = { adherence: ["Adherence", adherenceHtml], weight: ["Weight", weightHtml], lifts: ["Lifts", liftsHtml], mood: ["Mood", moodHtml] };
    const drawCard = (id, now) => {
      const [title, html] = CARDS[id];
      const period = periodOf(now, id);
      const ranges = [["week", statusOf(now.p) === "Past" ? "Last week" : "This week"], ["month", "Last 4 weeks"], ["program", "Program"]];
      const card = $(`card-${id}`);
      card.innerHTML = `<div class="card-head"><div><h2>${title}</h2><p class="hint">${shortDate(period.from)}${period.from === period.to ? "" : ` to ${shortDate(period.to)}`}</p></div>
        <div class="segments small" role="group" aria-label="${title}: dates to show">${ranges.map(([key, label]) => `<button type="button" data-range="${key}" aria-pressed="${key === range[id]}">${label}</button>`).join("")}</div></div>${html(now, period)}`;
      if (id === "weight") drawWeight(now);
      const running = card.querySelector(".heat-table .now");
      if (running) card.querySelector(".heat-scroll").scrollLeft = running.offsetLeft - card.clientWidth / 2; // only matters when the weeks don't all fit
    };

    const drawOverview = () => {
      const now = showing();
      const mood = getMood(client);
      const waiting = statusOf(now.p) === "Upcoming";
      $("tab-overview").innerHTML = `<div class="tab-top"><dl class="facts"><div><dt>Mood today</dt><dd class="mood-cell">${face(mood)}${mood.label}</dd></div><div><dt>Last check-in</dt><dd>${ago(lastCheckIn(client))}</dd></div><div><dt>Next up</dt><dd>${nextHtml(client)}</dd></div></dl>${pickHtml()}</div>
        ${waiting ? waitingHtml(now.p) : `${timelineHtml(now)}<div class="overview">${Object.keys(CARDS).map((id) => `<section id="card-${id}" aria-label="${CARDS[id][0]}"></section>`).join("")}</div><div class="tip" id="overviewTip" hidden></div>`}`;
      if (!waiting) Object.keys(CARDS).forEach((id) => drawCard(id, now));
    };
    $("tab-overview").addEventListener("click", (e) => {
      const button = e.target.closest("[data-range]");
      if (button) {
        const id = button.closest("section").id.slice(5);
        range[id] = button.dataset.range;
        drawCard(id, showing());
        return $(`card-${id}`).querySelector(`[data-range="${range[id]}"]`).focus({ preventScroll: true });
      }
      const cell = e.target.closest("[data-week-cell]");
      if (!cell) return;
      onlyWeek = Number(cell.dataset.weekCell) + 1;
      filter = "all";
      view = "list";
      openWeeks = null;
      openDate = cell.dataset.day ?? null;
      go("checkins", () => $("tab-checkins").querySelector("[data-every-week]").focus({ preventScroll: true }));
    });
    // One tooltip serves the cells, faces and small charts. The weight chart has its own, which follows the pointer.
    const showTip = (e) => {
      const tip = $("overviewTip");
      if (!tip) return;
      const target = ["pointerover", "focusin"].includes(e.type) && e.target.closest("[data-tip]");
      tip.hidden = !target;
      if (!target) return;
      tip.innerHTML = tipHtml(...JSON.parse(target.dataset.tip));
      const box = target.getBoundingClientRect();
      const half = tip.offsetWidth / 2;
      tip.style.left = `${Math.min(Math.max(box.left + box.width / 2, half + 8), document.documentElement.clientWidth - half - 8)}px`;
      tip.style.top = `${box.top - tip.offsetHeight - 8 < 8 ? box.bottom + 8 : box.top - tip.offsetHeight - 8}px`;
    };
    ["pointerover", "pointerleave", "focusin", "focusout"].forEach((type) => $("tab-overview").addEventListener(type, showTip));
    document.addEventListener("scroll", () => { if ($("overviewTip")) $("overviewTip").hidden = true; }, true);
    $("main").addEventListener("change", (e) => {
      if (e.target.id === "programPick") pick(e.target.value);
    });
    const pick = (id) => {
      picked = id;
      onlyWeek = null;
      openWeeks = null;
      month = null;
      DRAW[tab]();
      $("programPick").focus({ preventScroll: true });
    };

    /* ----- Check-ins ----- */

    const FILTERS = [["all", "All"], ["flagged", "Flagged"], ["notes", "With notes"], ["missed", "Missed workouts"]];
    const percent = (n) => (n === null ? "\u2013" : `${n}%`);
    const faceOnly = (mood) => `<span class="mood-cell" title="${mood.label}">${face(mood)}<span class="visually-hidden">Mood ${mood.label}</span></span>`;
    const flagHtml = (d) => (d.flags.length ? `<span class="flag${d.flags.length === 1 && d.note ? " note" : ""}" title="${d.flags.join(", ")}">${icon("flag")}<span class="visually-hidden">Needs attention: ${d.flags.join(", ")}</span></span>` : "<span></span>");
    // What unfolds for a day, in the list and under the calendar.
    const dayDetail = (d) => `<div class="ci-results"><p class="ci-facts"><strong>${d.date === today() ? `${percent(d.score.overall)} so far` : percent(d.score.overall)}</strong><span class="mood-cell">${face(d.mood)}${d.mood.label}</span><span>${d.weight === null ? "No weight" : pounds(d.weight)}</span>${d.flags.length ? `<span class="hint">${d.flags.join(" \u00b7 ")}</span>` : ""}</p>${resultsHtml(client, d.day, d.date, d.week, d.score)}</div>`;

    const dayRow = (d) => {
      const open = d.date === openDate;
      const rest = d.day.rest;
      return `<li class="checkin${open ? " open" : ""}${rest ? " rest" : ""}" data-date="${d.date}">
        <button type="button" aria-expanded="${open}">
          <span class="ci-day"><b class="when">${dayDate(d.date)}</b>${d.date === today() ? " <small>so far</small>" : ""}</span>
          ${rest ? '<span class="hint ci-rest">Rest</span>' : `<strong class="ci-score">${percent(d.score.overall)}</strong>
          <span class="dots">${PILLARS.map((x) => pillarDot(x, d.score[x[0]])).join(" ")}</span>
          ${faceOnly(d.mood)}
          <span class="ci-weight">${d.weight === null ? "" : pounds(d.weight)}</span>`}
          ${flagHtml(d)}
        </button>${d.note ? `<p class="ci-note">"${esc(d.note)}"</p>` : ""}${open ? dayDetail(d) : ""}</li>`;
    };
    // One week of check-ins. Its numbers cover the whole week, whatever the filter shows.
    const weekGroup = (group) => {
      const { program, week, days } = group;
      const open = openWeeks.has(group.key);
      const avg = averageScores(finished(days).map((d) => d.score));
      const weights = days.filter((d) => d.weight !== null).map((d) => d.weight);
      const change = weights.length > 1 ? Math.round((weights[0] - weights.at(-1)) * 10) / 10 : null;
      const mood = usualMood(days);
      const start = addDays(program.start, (week - 1) * 7);
      return `<li class="ci-week${open ? " open" : ""}" data-week="${group.key}">
        <button class="ci-week-head" type="button" aria-expanded="${open}">${icon("chevron")}
          <span class="ci-title"><b>Week ${week}</b> \u00b7 ${between(start, addDays(start, 6))}</span>
          <strong class="ci-score">${percent(avg.overall)}</strong>
          <span class="ci-pillars">${PILLARS.map((x) => pillarBar(x, avg[x[0]], false)).join("")}</span>
          <span class="mood-cell" title="Most common mood">${face(mood)}<span class="ci-mood">${mood.label}</span></span>
          <span class="ci-weight" title="Weight change this week">${change === null ? "" : `${change > 0 ? "+" : ""}${change.toFixed(1)} lb`}</span></button>
        ${open ? `<ul class="checkins">${group.shown.map(dayRow).join("")}</ul>` : ""}</li>`;
    };

    const calendarHtml = (days, matches, from, to) => {
      const [first, last] = [from.slice(0, 7), to.slice(0, 7)];
      if (!month || month > last) month = last;
      if (month < first) month = first;
      const start = `${month}-01`;
      const length = new Date(month.slice(0, 4), Number(month.slice(5)), 0).getDate();
      const cell = (date) => {
        const d = days.find((x) => x.date === date);
        const n = toDate(date).getDate();
        if (!d) return `<span class="cal-day${date === today() ? " now" : ""}">${n}</span>`;
        // Most scores are high, so the shades spread over 30% to 100%.
        const shade = d.score.overall === null ? null : Math.round(Math.min(Math.max((d.score.overall - 30) / 70, 0), 1) * 88) + 8;
        return `<button type="button" class="cal-day${date === today() ? " now" : ""}${shade > 58 ? " bright" : ""}${matches(d) ? "" : " dim"}" data-cal="${date}" aria-pressed="${date === openDate}"${shade === null ? "" : ` style="--shade:${shade}%"`} aria-label="${dayDate(date)}, ${d.score.overall === null ? "no score" : `${d.score.overall}%`}${d.day.rest ? ", rest day" : ""}${d.flags.length ? `. ${d.flags.join(", ")}` : ""}">${n}<b>${d.score.overall === null ? "Rest" : `${d.score.overall}%`}</b>${d.note ? "<i></i>" : ""}</button>`;
      };
      const open = days.find((d) => d.date === openDate && d.date.startsWith(month));
      const arrow = (by, label, off) => `<button class="icon-btn" type="button" data-month="${by}" aria-label="${label}"${off ? " disabled" : ""}>${icon("back")}</button>`;
      return `<div class="cal"><div class="cal-head">${arrow(-1, "Previous month", month <= first)}<h2>${fmt(start, { month: "long", year: "numeric" })}</h2>${arrow(1, "Next month", month >= last)}
          <p class="cal-key" aria-hidden="true">Low <span></span> High <i></i> Note</p></div>
        <div class="cal-grid"><div aria-hidden="true">${Array.from({ length: 7 }, (_, i) => `<span>${fmt(addDays(mondayOf(today()), i), { weekday: "short" })}</span>`).join("")}</div>${'<span></span>'.repeat(daysBetween(mondayOf(start), start))}${Array.from({ length }, (_, i) => cell(addDays(start, i))).join("")}</div></div>
        ${open ? `<section class="cal-open"><h3>${dayDate(open.date)}${open.day.rest ? ' <span class="hint">Rest</span>' : ""}</h3>${open.note ? `<p class="ci-note">"${esc(open.note)}"</p>` : ""}${dayDetail(open)}</section>` : ""}`;
    };

    const drawCheckIns = () => {
      const { p, from, to, days: raw } = showing();
      if (statusOf(p) === "Upcoming") { $("tab-checkins").innerHTML = `<div class="tab-top">${pickHtml()}</div>${waitingHtml(p)}`; return; }
      const days = raw.filter((d) => !onlyWeek || d.week === onlyWeek).map((d) => ({ ...d, flags: flagsOf(client, d) }));
      const test = { all: () => true, flagged: (d) => d.flags.length > 0, notes: (d) => !!d.note, missed: (d) => d.flags.includes("Missed workout") };
      const matches = test[filter];
      const groups = [];
      days.forEach((d) => {
        const key = `${d.program.id}|${d.week}`;
        let group = groups.at(-1);
        if (group?.key !== key) groups.push(group = { key, program: d.program, week: d.week, days: [], shown: [] });
        group.days.push(d);
        if (matches(d)) group.shown.push(d);
      });
      const found = groups.filter((g) => g.shown.length);
      // Normally just the current week is open. A filter opens every week it finds something in.
      openWeeks ??= new Set((filter === "all" ? found.slice(0, 1) : found).map((g) => g.key));
      const none = !days.length ? "No check-ins yet." : { flagged: "Nothing flagged.", notes: "No notes.", missed: "No missed workouts." }[filter];
      $("tab-checkins").innerHTML = `<div class="tab-top"><div class="chips" role="group" aria-label="Show">${onlyWeek ? `<button class="chip only-week" type="button" data-every-week aria-label="Week ${onlyWeek} only. Show every week">Week ${onlyWeek}${icon("close")}</button>` : ""}${FILTERS.map(([id, label]) => `<button class="chip" type="button" data-filter="${id}" aria-pressed="${id === filter}">${label}<span>${days.filter(test[id]).length}</span></button>`).join("")}</div>
          <div class="ci-tools"><div class="segments small" role="group" aria-label="View">${[["list", "List"], ["calendar", "Calendar"]].map(([id, label]) => `<button type="button" data-view="${id}" aria-pressed="${id === view}">${label}</button>`).join("")}</div>${pickHtml()}</div></div>
        ${view === "calendar" && days.length ? calendarHtml(days, matches, from, to) : found.length ? `<ul class="ci-weeks">${found.map(weekGroup).join("")}</ul>` : `<p class="hint">${none}</p>`}`;
    };
    $("tab-checkins").addEventListener("click", (e) => {
      const hit = (selector) => e.target.closest(selector);
      const redraw = (focus) => { drawCheckIns(); $("tab-checkins").querySelector(focus)?.focus({ preventScroll: true }); };
      const toggle = (date) => { openDate = openDate === date ? null : date; };
      if (hit("[data-every-week]")) {
        onlyWeek = null;
        openWeeks = null;
        return redraw('[data-filter="all"]');
      }
      if (hit("[data-filter]")) {
        filter = hit("[data-filter]").dataset.filter;
        openWeeks = null;
        return redraw(`[data-filter="${filter}"]`);
      }
      if (hit("[data-view]")) {
        view = hit("[data-view]").dataset.view;
        if (view === "calendar") month = openDate?.slice(0, 7) ?? month;
        return redraw(`[data-view="${view}"]`);
      }
      if (hit("[data-month]")) {
        const { month: by } = hit("[data-month]").dataset;
        month = toKey(new Date(month.slice(0, 4), Number(month.slice(5)) - 1 + Number(by), 1)).slice(0, 7);
        redraw(`[data-month="${by}"]`);
        if (document.activeElement === document.body) $("tab-checkins").querySelector("[data-month]:enabled")?.focus({ preventScroll: true }); // the last month has no next
        return;
      }
      if (hit("[data-cal]")) {
        const date = hit("[data-cal]").dataset.cal;
        toggle(date);
        redraw(`[data-cal="${date}"]`);
        return $("tab-checkins").querySelector(".cal-open")?.scrollIntoView({ block: "nearest" });
      }
      if (hit(".ci-week-head")) {
        const key = hit(".ci-week").dataset.week;
        if (!openWeeks.delete(key)) openWeeks.add(key);
        return redraw(`[data-week="${key}"] > button`);
      }
      const date = hit(".checkin > button")?.parentElement.dataset.date;
      if (!date) return;
      toggle(date);
      redraw(`.checkin[data-date="${date}"] > button`);
    });

    /* ----- Messages ----- */

    const drawThread = () => {
      const list = $("tab-messages").querySelector(".thread");
      list.innerHTML = bubbles(client, getMessages(client));
      list.scrollTop = list.scrollHeight;
    };
    const drawMessages = () => {
      if (!$("messageText")) $("tab-messages").innerHTML = `<div class="chat"><ul class="thread" tabindex="0" aria-label="Messages with ${esc(client.name)}"></ul>${composer(client)}</div>`;
      saveIn(KEYS.read, client.id, Date.now());
      showUnread();
      drawThread();
    };
    onSend($("tab-messages"), () => client, () => { drawThread(); drawHead(); });

    /* ----- Tabs ----- */

    const drawProgram = () => { if (!planner) { planner = true; initPrograms({ fixed: client, changed: drawHead }); } };
    const DRAW = { overview: drawOverview, program: drawProgram, checkins: drawCheckIns, messages: drawMessages };
    const show = (next) => {
      tab = next;
      if (tab !== "checkins") onlyWeek = null;
      ["overview", "checkins"].forEach((id) => { if (id !== tab) $(`tab-${id}`).innerHTML = ""; }); // both hold the program menu
      TABS.forEach(([id]) => { $(`tab-${id}`).hidden = id !== tab; });
      DRAW[tab](); // before the header, so opening Messages also clears its unread mark
      drawHead();
      history.replaceState(null, "", `?id=${client.id}${tab === "overview" ? "" : `&tab=${tab}`}`);
    };
    // Unsaved edits in the day editor get their question before the tab changes.
    const go = (next, then) => (next === tab ? then?.() : leaveGuard(() => { show(next); then?.(); }));

    $("main").addEventListener("click", (e) => {
      const see = e.target.closest("[data-see]");
      if (see) return pick(see.dataset.see);
      const button = e.target.closest("[data-go]");
      if (!button) return;
      const next = button.dataset.go;
      go(next, () => $(`for-${next}`).focus({ preventScroll: true }));
    });
    $("tabs").addEventListener("keydown", (e) => {
      const at = TABS.findIndex(([id]) => id === tab);
      const to = { ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: TABS.length - 1 }[e.key];
      if (to === undefined) return;
      e.preventDefault();
      const next = TABS[(to + TABS.length) % TABS.length][0];
      go(next, () => $(`for-${next}`).focus());
    });
    const renamed = () => {
      drawHead();
      const [thread, box] = [$("tab-messages").querySelector(".thread"), $("messageText")];
      if (!box) return;
      thread.ariaLabel = `Messages with ${client.name}`;
      box.ariaLabel = box.placeholder = `Message ${firstName(client)}`; // what's typed stays
      drawThread();
    };
    wireMenu($("profileHead"), () => client, { edited: renamed, archived: drawHead, deleted: () => { location.href = "index.html"; } });
    window.addEventListener("resize", () => { if (tab === "overview" && $("weightChart")) drawWeight(showing()); });

    show(TABS.some(([id]) => id === asked.get("tab")) ? asked.get("tab") : "overview");
    keepFresh(() => {
      if (!findClient(client.id)) { location.href = "index.html"; return; } // deleted in another tab
      if (tab !== "program") DRAW[tab](); // the calendar keeps itself up to date
      drawHead();
    });
  }

  /* ================= Messages ================= */

  function initMessages() {
    let client = findClient(new URLSearchParams(location.search).get("client"));
    const narrow = matchMedia("(max-width: 720px)");

    const renderList = () => {
      const rows = listedClients(client).map((c) => ({ c, last: getMessages(c).at(-1) })).sort((a, b) => b.last.at - a.last.at);
      $("threadList").innerHTML = rows.map(({ c, last }) => {
        const unread = isUnread(c);
        return `<li><button type="button" data-id="${c.id}"${unread ? ' class="unread"' : ""}${c === client ? ' aria-current="true"' : ""}>${avatar(c)}<span class="thread-text"><span><strong>${esc(c.name)}</strong><time>${ago(last.at)}</time></span><small>${last.from === "coach" ? "You: " : ""}${esc(last.text)}</small></span>${unread ? '<i class="dot"><span class="visually-hidden">Unread</span></i>' : ""}</button></li>`;
      }).join("") || '<li class="none-row">No conversations.</li>';
      return rows[0]?.c ?? null;
    };
    const drawThread = () => {
      const list = $("chat").querySelector(".thread");
      list.innerHTML = bubbles(client, getMessages(client));
      list.scrollTop = list.scrollHeight;
    };
    const renderChat = () => {
      $("inbox").classList.toggle("reading", !!client);
      if (!client) { $("chat").innerHTML = `<p class="hint">${activeClients().length ? "Pick a conversation." : "Messages with your clients show up here."}</p>`; return; }
      $("chat").innerHTML = `<header class="chat-head"><button class="icon-btn" type="button" data-back aria-label="All conversations">${icon("back")}</button>${avatar(client)}<div><h2>${esc(client.name)}</h2><small>${esc(programText(client))}${isArchived(client) ? ", archived" : ""}</small></div><a href="client.html?id=${client.id}">View client</a></header><ul class="thread" tabindex="0" aria-label="Messages with ${esc(client.name)}"></ul>${composer(client)}`;
      drawThread();
    };
    const open = (next) => {
      client = next;
      if (client) saveIn(KEYS.read, client.id, Date.now());
      history.replaceState(null, "", client ? `?client=${client.id}` : location.pathname);
      renderList();
      renderChat();
      showUnread();
    };

    $("threadList").addEventListener("click", (e) => {
      const button = e.target.closest("button");
      if (!button) return;
      open(findClient(button.dataset.id));
      if (!narrow.matches) $("messageText").focus();
    });
    $("chat").addEventListener("click", (e) => {
      if (!e.target.closest("[data-back]")) return;
      const from = client.id;
      open(null);
      $("threadList").querySelector(`[data-id="${from}"]`).focus();
    });
    onSend($("chat"), () => client, () => { drawThread(); renderList(); });

    const latest = renderList();
    open(client ?? (narrow.matches ? null : latest));
    keepFresh(() => {
      if (client && !findClient(client.id)) { // deleted in another tab
        client = null;
        const next = renderList();
        return open(narrow.matches ? null : next);
      }
      renderList();
      if (client) drawThread();
    });
  }

  /* ================= Editable rows ================= */

  // Exercise, meal and task rows, shared by the day editor and the template forms.
  const numberIn = (input, min, max, whole = true) => {
    if (input.validity.badInput) return NaN;
    if (input.value.trim() === "") return null;
    const n = Number(input.value);
    return n >= min && n <= max && (!whole || Number.isInteger(n)) ? n : NaN;
  };
  const cell = (label, name, value, attrs) => `<input class="cell" data-f="${name}" aria-label="${label}" title="${label}" value="${esc(value ?? "")}" ${attrs}>`;
  const field = (name, label, html) => `<div class="ex-field of-${name}"><span class="ex-label" aria-hidden="true">${label}</span><div>${html}</div></div>`;
  // Every row is a small card. more: what goes under its first line.
  const row = (kind, item, main, more = "") => `<li class="item-row ${kind}" data-id="${item?.id ?? newId()}"${item?.id ? "" : " data-new"}>
      <button class="grip" type="button" data-grip aria-label="Reorder. Drag, or use the up and down arrow keys" title="Drag to reorder">${icon("grip")}</button>
      <div class="row-main">${main}</div>${more}
      <button class="icon-btn" type="button" data-remove aria-label="Remove">${icon("close")}</button></li>`;
  const text = (name, value, max, label) => `<input type="text" data-f="${name}" maxlength="${max}" aria-label="${label}" placeholder="${label}" value="${esc(value ?? "")}">`;

  // Wraps instead of cutting off long text, but stays a single line of text: see the Enter key in wireRows.
  const area = (name, value, max, label) => `<textarea rows="1" data-f="${name}" maxlength="${max}" aria-label="${label}" placeholder="${label}">${esc(value ?? "")}</textarea>`;
  const oneLine = (input) => input.value.trim().replace(/\s+/g, " ");

  // read() returns { item }, { error, input }, or null for a new row nobody has filled in.
  const ROWS = {
    exercises: {
      add: "Add exercise", none: "No exercises yet",
      // tag: A1, A2 and so on, inside a superset or circuit
      html: (x, tag = "") => {
        const reps = x?.unit ?? "reps";
        const load = x?.loadUnit ?? "lb";
        const menu = (name, label, options) => `<select data-f="${name}" aria-label="${label}" title="${label}">${options}</select>`;
        const pick = (units, value) => units.map(([id, label]) => `<option value="${id}"${id === value ? " selected" : ""}>${label}</option>`).join("");
        const hintOf = (units, value) => units.find(([id]) => id === value)[2];
        return `<li class="item-row exercises" data-id="${x?.id ?? newId()}"${x?.id ? "" : " data-new"}>
          <button class="grip" type="button" data-grip aria-label="Reorder. Drag, or use the up and down arrow keys" title="Drag to reorder">${icon("grip")}</button>
          <span class="ex-mark"><input type="checkbox" data-pick aria-label="Select to group with other exercises" title="Select to group"><b class="ex-tag">${tag}</b></span>
          <div class="row-main">${text("exercise", x?.exercise, 60, "Exercise")}</div>
          <div class="ex-fields">
            ${field("sets", "Sets", cell("Sets", "sets", x ? x.sets : 3, 'type="number" min="1" max="20" inputmode="numeric"'))}
            ${field("reps", "Reps", cell("Reps", "reps", x ? x.reps : 10, `type="text" maxlength="12" placeholder="${hintOf(REP_UNITS, reps)}"`)
              + menu("unit", "Type of reps", `${pick(REP_UNITS.slice(0, 2), reps)}<optgroup label="Time">${pick(REP_UNITS.slice(2, 4), reps)}</optgroup><optgroup label="Distance">${pick(REP_UNITS.slice(4), reps)}</optgroup>`))}
            ${field("load", "Intensity", cell("Intensity", "load", x?.load, `type="number" step="any" inputmode="decimal" placeholder="${hintOf(LOAD_UNITS, load)}"${load === "body" ? " hidden" : ""}`) + menu("loadUnit", "Type of intensity", pick(LOAD_UNITS, load)))}
            ${field("rest", "Rest", cell("Rest, such as 90 sec or 2 min", "rest", x?.rest ? restText(x.rest) : "", 'type="text" maxlength="8" placeholder="None"'))}
          </div>
          <button class="icon-btn" type="button" data-remove aria-label="Remove">${icon("close")}</button>
          <button class="link" type="button" data-note${x?.note ? " hidden" : ""}>Add note</button>
          <textarea data-f="note" rows="1" maxlength="200" aria-label="Note" placeholder="Cues or directions, like 3 sec lowering, pause at bottom"${x?.note ? "" : " hidden"}>${esc(x?.note ?? "")}</textarea></li>`;
      },
      // inCircuit: its rounds stand in for sets
      read: (f, isNew, id, inCircuit) => {
        const [reps, unit, loadUnit] = [f("reps").value.trim(), f("unit").value, f("loadUnit").value];
        const [, , , least, most, whole, wrong] = LOAD_UNITS.find(([u]) => u === loadUnit);
        const load = loadUnit === "body" ? null : numberIn(f("load"), least, most, whole);
        const item = { id, exercise: f("exercise").value.trim(), sets: numberIn(f("sets"), 1, 20), ...(unit === "reps" ? readReps(reps) : { reps, unit }), load, loadUnit, rest: readRest(f("rest").value), note: f("note").value.trim() };
        if (!item.exercise) return isNew && load === null && !item.note ? null : { error: "Every exercise needs a name.", input: f("exercise") };
        if (!item.sets && !inCircuit) return { error: "Sets must be a whole number from 1 to 20.", input: f("sets") };
        if (!reps) return { error: "Add reps for every exercise.", input: f("reps") };
        if (item.unit === "range") {
          const [low, high] = (readReps(reps).unit === "range" ? readReps(reps).reps : "").split("-").map(Number);
          if (!(low < high)) return { error: "A rep range looks like 8-10.", input: f("reps") };
          item.reps = `${low}-${high}`;
        }
        if (isMeasured(item.unit) && !(Number(item.reps) > 0)) return { error: "Time and distance need a number above 0.", input: f("reps") };
        if (Number.isNaN(load)) return { error: wrong, input: f("load") };
        if (Number.isNaN(item.rest)) return { error: "Rest looks like 90 sec or 2 min, up to 60 minutes.", input: f("rest") };
        return { item };
      }
    },
    meals: {
      add: "Add meal", none: "No meals yet",
      html: (m) => row("meals", m, text("label", m ? m.label : "Meal", 24, "Meal name"),
        `${area("food", m?.food, 80, "Food")}<div class="ex-fields">${MACROS.map(([key, label]) => field("macro", label, cell(`${label}, g`, key, m?.[key], 'type="number" min="0" max="500" inputmode="numeric" placeholder="g"'))).join("")}</div>`),
      read: (f, isNew, id) => {
        const item = { id, label: f("label").value.trim(), food: oneLine(f("food")) };
        let filled = false;
        for (const [key] of MACROS) {
          const grams = numberIn(f(key), 0, 500);
          if (Number.isNaN(grams)) return { error: "Macros must be whole numbers from 0 to 500 grams.", input: f(key) };
          if (grams !== null) filled = true;
          item[key] = grams ?? 0;
        }
        if (isNew && !item.food && !filled) return null;
        return item.label || item.food ? { item } : { error: "Every meal needs a name or a food.", input: f("label") };
      }
    },
    tasks: {
      add: "Add task", none: "No tasks yet",
      html: (t) => row("tasks", t, area("text", t?.text, 80, "Task")),
      read: (f, isNew, id) => {
        const item = { id, text: oneLine(f("text")) };
        return item.text ? { item } : isNew ? null : { error: "A task can't be blank. Use the X to remove it.", input: f("text") };
      }
    }
  };
  // The button that ends every list.
  const addButton = (kind, label = ROWS[kind].add) => `<button class="add-row" type="button" data-add="${kind}">+ ${label}</button>`;
  const rowList = (kind, items, note = "") => `<div class="row-table"><ul class="rows" data-rows="${kind}">${items.map((x) => ROWS[kind].html(x)).join("")}</ul><p class="none hint">${ROWS[kind].none}</p>${addButton(kind)}${note}</div>`;

  /* ----- A session: blocks of exercises, some of them grouped. Shared by the day editor and the workout form. ----- */

  const groupHtml = (g, rows) => {
    const circuit = g.type === "circuit";
    return `<li class="ex-group ${g.type}" data-id="${g.id}" data-group="${g.type}"><div class="group-head">
      <button class="grip" type="button" data-grip aria-label="Reorder this group. Drag, or use the up and down arrow keys" title="Drag to reorder">${icon("grip")}</button>
      <b>${circuit ? "Circuit" : "Superset"}</b> ·
      ${circuit ? `<label><input data-g="rounds" type="number" min="1" max="20" inputmode="numeric" aria-label="Rounds" value="${g.rounds ?? 3}"> rounds</label> ·` : ""}
      <label><span>Rest${circuit ? "" : "<span> between rounds</span>"}</span> <input data-g="rest" type="text" maxlength="8" placeholder="None" aria-label="Rest between rounds, such as 90 sec or 2 min" value="${g.rest ? restText(g.rest) : ""}"></label>
      <button class="link" type="button" data-ungroup>Ungroup</button></div>
      <ul class="rows" data-rows="exercises">${rows}</ul>${addButton("exercises", `Add to ${g.type}`)}</li>`;
  };
  const blockName = (id) => BLOCKS.find(([b]) => b === id)[1];
  const blockHtml = (id, entries) => `<div class="block" data-block="${id}">
      <div class="block-head"><h5>${blockName(id)}</h5>${id === "main" ? "" : `<button class="icon-btn" type="button" data-block-remove aria-label="Remove ${blockName(id)}" title="Remove this block">${icon("close")}</button>`}</div>
      <div class="row-table"><ul class="rows" data-rows="exercises">${entries.map((e) => (e.group ? groupHtml(e.group, e.items.map((i) => ROWS.exercises.html(i.x, i.tag)).join("")) : ROWS.exercises.html(e.x))).join("")}</ul><p class="none hint">${ROWS.exercises.none}</p>
      <div class="group-tools" hidden><span class="hint">Tick two or more to group</span><button class="outline" type="button" data-group-as="superset">Superset</button><button class="outline" type="button" data-group-as="circuit">Circuit</button></div>
      <div class="add-bar">${addButton("exercises")}${id === "main" ? `<button class="outline" type="button" data-block-menu>+ Add block${icon("chevron")}</button>` : ""}</div></div></div>`;
  // form: the workout form in the library, which has its own name field and no tabs.
  const sessionHtml = (w, form) => {
    const blocks = w ? layoutOf(w) : [];
    const of = (id) => blocks.find((b) => b.id === id)?.entries;
    return `<div class="session" data-id="${w?.id ?? newId()}">
      ${form ? "" : `<input class="workout-name" type="text" data-name maxlength="40" aria-label="Session name" value="${esc(w?.name ?? "")}">`}
      ${BLOCKS.filter(([id]) => id === "main" || of(id)).map(([id]) => blockHtml(id, of(id) ?? (form && !w ? [{}] : []))).join("")}</div>`;
  };
  // Draws the tabs above a day's sessions and shows one session. Without a name, a session goes by its number.
  const syncTabs = (column, chosen) => {
    const sessions = [...column.querySelectorAll(".session")];
    const open = chosen ?? sessions.find((el) => !el.hidden) ?? sessions[0];
    column.querySelector(".session-tabs").innerHTML = sessions.map((el, n) => {
      const input = el.querySelector("[data-name]");
      const name = esc(input.value.trim() || `Session ${n + 1}`);
      input.placeholder = `Session ${n + 1}`;
      el.hidden = el !== open;
      return `<span class="session-tab${el === open ? " on" : ""}"><button type="button" data-session-tab="${el.dataset.id}" aria-pressed="${el === open}">${name}</button>${el === open ? `<button type="button" data-session-menu aria-label="Rename or delete ${name}" title="Rename or delete">${icon("more")}</button>` : ""}</span>`;
    }).join("") + `<button class="session-new" type="button" data-session-add aria-label="Add session" title="Add another workout to this day">${icon("plus")}Session</button>`;
  };
  // A small menu under a button. choices: [label, what it does].
  const openMenu = (button, choices) => {
    const menu = document.createElement("div");
    menu.className = "menu";
    menu.popover = "auto";
    menu.innerHTML = choices.map(([label]) => `<button type="button">${esc(label)}</button>`).join("");
    (button.closest("dialog") ?? document.body).append(menu);
    menu.addEventListener("toggle", (e) => { if (e.newState === "closed") menu.remove(); });
    menu.addEventListener("keydown", (e) => { if (e.key === "Escape") e.stopPropagation(); }); // closes the menu, not the day
    menu.addEventListener("click", (e) => {
      const n = [...menu.children].indexOf(e.target.closest("button"));
      if (n < 0) return;
      menu.hidePopover();
      choices[n][1]();
    });
    menu.showPopover();
    const box = button.getBoundingClientRect();
    menu.style.top = `${box.bottom + 4 + menu.offsetHeight > innerHeight ? box.top - 4 - menu.offsetHeight : box.bottom + 4}px`;
    menu.style.left = `${Math.max(8, Math.min(box.left, innerWidth - menu.offsetWidth - 8))}px`;
    menu.firstElementChild.focus();
  };

  const readRow = (el, kind, ...more) => ROWS[kind].read((name) => el.querySelector(`[data-f="${name}"]`), "new" in el.dataset, el.dataset.id, ...more);
  // Reads one session. Like readRows, exercises with a mistake are left out and reported, unless flag is false.
  const readSession = (box, flag = true) => {
    const exercises = [];
    const groups = [];
    let problem = null;
    const wrong = (input, message) => { if (flag) input.setAttribute("aria-invalid", "true"); problem ??= message; };
    if (flag) box.querySelectorAll("[aria-invalid]").forEach((input) => input.removeAttribute("aria-invalid"));
    const readOne = (el, inCircuit) => {
      const result = readRow(el, "exercises", inCircuit);
      if (result?.error) wrong(result.input, result.error);
      return result?.item;
    };
    box.querySelectorAll("[data-block]").forEach((part) => {
      const { block } = part.dataset;
      [...part.querySelector("[data-rows]").children].forEach((el) => {
        if (!el.matches(".ex-group")) {
          const x = readOne(el);
          return x && exercises.push({ ...x, block, group: null });
        }
        const type = el.dataset.group;
        const [roundsBox, restBox] = ["rounds", "rest"].map((name) => el.querySelector(`[data-g="${name}"]`));
        const rounds = roundsBox && numberIn(roundsBox, 1, 20);
        const rest = readRest(restBox.value);
        if (roundsBox && !rounds) wrong(roundsBox, "Rounds must be a whole number from 1 to 20.");
        if (Number.isNaN(rest)) wrong(restBox, "Rest looks like 90 sec or 2 min, up to 60 minutes.");
        const rows = [...el.querySelectorAll(".item-row")].map((row) => readOne(row, !!roundsBox)).filter(Boolean);
        const together = rows.length > 1;
        if (together) groups.push({ id: el.dataset.id, type, rounds: rounds || null, rest: rest || null });
        rows.forEach((x) => exercises.push({ ...x, sets: rounds || x.sets, rest: together ? null : x.rest, block, group: together ? el.dataset.id : null }));
      });
    });
    return { exercises, groups, error: problem };
  };
  // Everything in a session's form as plain values, to notice changes. New rows nobody has filled in don't count.
  const sessionPrint = (box) => {
    const row = (el) => readRow(el, "exercises") && [el.dataset.id, ...[...el.querySelectorAll("[data-f]")].map((input) => (input.validity.badInput ? "?" : input.value.trim()))];
    return [...box.querySelectorAll("[data-block]")].map((part) => [part.dataset.block, [...part.querySelector("[data-rows]").children].map((el) => {
      if (!el.matches(".ex-group")) return row(el);
      const rows = [...el.querySelectorAll(".item-row")].map(row).filter(Boolean);
      return rows.length ? [el.dataset.id, ...[...el.querySelectorAll("[data-g]")].map((input) => input.value.trim()), rows] : null;
    }).filter(Boolean)]).filter(([, rows]) => rows.length);
  };

  // Reads a list of rows. Rows with a mistake are left out and reported, unless flag is false.
  const readRows = (root, kind, flag = true) => {
    const items = [];
    let problem = null;
    root.querySelectorAll(`[data-rows="${kind}"] > .item-row`).forEach((el) => {
      if (flag) el.querySelectorAll("[aria-invalid]").forEach((input) => input.removeAttribute("aria-invalid"));
      const result = readRow(el, kind);
      if (!result) return;
      if (result.item) return items.push(result.item);
      if (flag) result.input.setAttribute("aria-invalid", "true");
      problem ??= result.error;
    });
    return { items, error: problem };
  };

  // A1, A2, B1... count the groups of a session from the top.
  const relabel = (root) => root.querySelectorAll(".session").forEach((box) => box.querySelectorAll(".ex-group").forEach((group, n) => {
    group.querySelectorAll(".ex-tag").forEach((tag, i) => { tag.textContent = `${String.fromCharCode(65 + n % 26)}${i + 1}`; });
  }));
  // Asks before removing something that has exercises in it.
  const askRemove = (box, name, go) => {
    const count = [...box.querySelectorAll(".item-row")].filter((el) => readRow(el, "exercises")).length;
    if (!count) return go();
    openSheet({ title: `Remove ${name}?`, submit: "Remove", small: true, danger: true, body: `<p>This takes out ${plural(count, "exercise")}.</p>`, onSubmit: () => { queueMicrotask(go); } }); // once the dialog has closed, so focus can move
  };
  const ungroup = (group) => {
    const [rounds, rest] = ["rounds", "rest"].map((name) => group.querySelector(`[data-g="${name}"]`)?.value);
    group.querySelectorAll(".item-row").forEach((el) => {
      if (rounds) el.querySelector('[data-f="sets"]').value = rounds;
      el.querySelector('[data-f="rest"]').value ||= rest;
      el.querySelector(".ex-tag").textContent = "";
      group.before(el);
    });
    group.remove();
  };
  // Keeps the box beside a type menu in step: its example, and no box at all for bodyweight.
  const syncUnit = (menu) => {
    const reps = menu.dataset.f === "unit";
    const input = menu.previousElementSibling;
    const [, , hint, least, most, whole] = (reps ? REP_UNITS : LOAD_UNITS).find(([id]) => id === menu.value);
    input.placeholder = hint;
    input.hidden = menu.value === "body";
    // A value that makes no sense in the new type is cleared.
    const fits = !reps ? !Number.isNaN(numberIn(input, least, most, whole)) : menu.value === "range" ? readReps(input.value).unit === "range" : !isMeasured(menu.value) || Number(input.value) > 0;
    if (!fits) input.value = "";
  };

  // Everything that edits rows anywhere inside root: adding, removing, reordering, grouping, blocks and sessions.
  // changed(input) runs after every edit.
  const wireRows = (root, changed) => {
    const done = (focus) => {
      relabel(root);
      syncPicks();
      changed();
      focus?.focus();
    };
    const picked = (block) => [...block.querySelectorAll("[data-pick]:checked")].map((box) => box.closest(".item-row")).filter((el) => !el.closest(".ex-group"));
    const syncPicks = () => root.querySelectorAll("[data-block]").forEach((block) => {
      const { length } = picked(block);
      block.querySelector(".group-tools").hidden = !length;
      block.querySelectorAll("[data-group-as]").forEach((button) => { button.disabled = length < 2; });
    });
    const groupRows = (rows, type) => {
      const value = (name) => rows.map((el) => el.querySelector(`[data-f="${name}"]`).value).find(Boolean);
      rows[0].insertAdjacentHTML("beforebegin", groupHtml({ id: newId(), type, rounds: Number(value("sets")) || 3, rest: readRest(value("rest") ?? "") || null }, ""));
      const group = rows[0].previousElementSibling;
      rows.forEach((el) => { el.querySelector("[data-pick]").checked = false; group.querySelector("[data-rows]").append(el); });
      done(group.querySelector('[data-g="rest"]'));
    };
    // Warm-up goes to the top and Cool-down to the bottom. A superset or circuit takes the ticked exercises, or starts with two empty ones.
    const addBlock = (session, type) => {
      const main = session.querySelector('[data-block="main"]');
      if (type === "warmup" || type === "cooldown") {
        main.insertAdjacentHTML(type === "warmup" ? "beforebegin" : "afterend", blockHtml(type, [{}]));
        return done(session.querySelector(`[data-block="${type}"] [data-f="exercise"]`));
      }
      const ticked = [...session.querySelectorAll("[data-block]")].map(picked).find((rows) => rows.length > 1);
      if (ticked) return groupRows(ticked, type);
      const list = main.querySelector("[data-rows]");
      list.insertAdjacentHTML("beforeend", groupHtml({ id: newId(), type, rounds: 3, rest: 60 }, ROWS.exercises.html().repeat(2)));
      list.lastElementChild.querySelectorAll(".item-row").forEach((el) => { el.dataset.id = newId(); });
      done(list.lastElementChild.querySelector('[data-f="exercise"]'));
    };
    root.addEventListener("click", (e) => {
      const hit = (name) => e.target.closest(`[data-${name}]`);
      const add = hit("add");
      if (add) {
        const kind = add.dataset.add;
        const list = kind !== "exercises" ? add.closest("section, form").querySelector(`[data-rows="${kind}"]`)
          : add.closest(".ex-group, [data-block]").querySelector("[data-rows]");
        list.insertAdjacentHTML("beforeend", ROWS[kind].html());
        relabel(root);
        list.lastElementChild.querySelector({ exercises: '[data-f="exercise"]', meals: '[data-f="food"]' }[kind] ?? "[data-f]").focus();
      } else if (hit("remove")) {
        const item = e.target.closest(".item-row");
        const group = item.closest(".ex-group");
        const place = item.closest("[data-block]") ?? item.closest("section, form");
        item.remove();
        if (group && group.querySelectorAll(".item-row").length < 2) ungroup(group);
        done([...place.querySelectorAll("[data-add]"), ...(place.closest("section, form")?.querySelectorAll("[data-add]") ?? [])].find((el) => el.getClientRects().length));
      } else if (hit("note")) {
        const note = e.target.closest(".item-row").querySelector('[data-f="note"]');
        hit("note").hidden = true;
        note.hidden = false;
        note.focus();
      } else if (hit("group-as")) {
        groupRows(picked(hit("group-as").closest("[data-block]")), hit("group-as").dataset.groupAs);
      } else if (hit("ungroup")) {
        const first = e.target.closest(".ex-group").querySelector('[data-f="exercise"]');
        ungroup(e.target.closest(".ex-group"));
        done(first);
      } else if (hit("block-menu")) {
        const session = e.target.closest(".session");
        const free = BLOCKS.filter(([id]) => id !== "main" && !session.querySelector(`[data-block="${id}"]`));
        openMenu(hit("block-menu"), [...free, ["superset", "Superset"], ["circuit", "Circuit"]].map(([id, label]) => [label, () => addBlock(session, id)]));
      } else if (hit("block-remove")) {
        const block = e.target.closest("[data-block]");
        const session = block.closest(".session");
        askRemove(block, blockName(block.dataset.block), () => { block.remove(); done(session.querySelector("[data-block-menu]")); });
      } else if (hit("session-tab")) {
        const column = e.target.closest(".col-body");
        const id = hit("session-tab").dataset.sessionTab;
        syncTabs(column, [...column.querySelectorAll(".session")].find((el) => el.dataset.id === id));
        column.querySelector('[data-session-tab][aria-pressed="true"]').focus();
      } else if (hit("session-add")) {
        const column = e.target.closest(".col-body");
        const list = column.querySelector(".sessions");
        list.insertAdjacentHTML("beforeend", sessionHtml());
        syncTabs(column, list.lastElementChild);
        done(list.lastElementChild.querySelector("[data-name]"));
      } else if (hit("session-menu")) {
        const column = e.target.closest(".col-body");
        const session = column.querySelector(".session:not([hidden])");
        const input = session.querySelector("[data-name]");
        openMenu(hit("session-menu"), [
          ["Rename", () => { input.focus(); input.select(); }],
          ["Delete", () => askRemove(session, input.value.trim() || input.placeholder, () => {
            const next = session.previousElementSibling ?? session.nextElementSibling;
            session.remove();
            if (!next) column.querySelector(".sessions").innerHTML = sessionHtml(); // a day always has one to fill in
            syncTabs(column, next);
            done(column.querySelector('[data-session-tab][aria-pressed="true"]'));
          })]
        ]);
      }
    });
    root.addEventListener("input", (e) => {
      if (e.target.matches("[data-pick]")) return syncPicks();
      if (e.target.matches('[data-f="unit"], [data-f="loadUnit"]')) syncUnit(e.target);
      if (e.target.matches("[data-name]")) syncTabs(e.target.closest(".col-body"));
      if (e.target.closest(".item-row, .group-head, [data-name]")) changed(e.target);
    });
    const movable = (grip) => grip.closest(".item-row, .ex-group");
    root.addEventListener("keydown", (e) => {
      // Food and tasks wrap, but Enter does what it does in any one-line box.
      if (e.key === "Enter" && !e.isComposing && e.target.matches('[data-f="food"], [data-f="text"]')) {
        e.preventDefault();
        return e.target.form?.requestSubmit();
      }
      const grip = e.target.closest("[data-grip]");
      if (!grip || (e.key !== "ArrowUp" && e.key !== "ArrowDown")) return;
      e.preventDefault();
      const item = movable(grip);
      const other = e.key === "ArrowUp" ? item.previousElementSibling : item.nextElementSibling;
      if (!other) return;
      e.key === "ArrowUp" ? other.before(item) : other.after(item);
      done(grip);
    });
    root.addEventListener("pointerdown", (e) => {
      const grip = e.target.closest("[data-grip]");
      if (!grip || e.button) return;
      e.preventDefault();
      const item = movable(grip);
      const list = item.parentElement;
      const order = () => [...list.children].map((el) => el.dataset.id).join();
      const before = order();
      item.classList.add("moving");
      const column = item.closest(".col-body");
      const move = (ev) => {
        // Near the top or bottom of a long column, the column scrolls along.
        const edge = column?.getBoundingClientRect();
        if (edge) column.scrollTop += ev.clientY < edge.top + 36 ? -14 : ev.clientY > edge.bottom - 36 ? 14 : 0;
        const next = [...list.children].filter((el) => el !== item).find((el) => {
          const box = el.getBoundingClientRect();
          return ev.clientY < box.top + box.height / 2;
        }) ?? null;
        if (item.nextElementSibling !== next) list.insertBefore(item, next);
      };
      const stop = () => {
        document.removeEventListener("pointermove", move);
        document.removeEventListener("pointerup", stop);
        document.removeEventListener("pointercancel", stop);
        item.classList.remove("moving");
        grip.focus();
        if (order() !== before) done(grip);
      };
      document.addEventListener("pointermove", move);
      document.addEventListener("pointerup", stop);
      document.addEventListener("pointercancel", stop);
    });
  };

  /* ================= Template library ================= */

  // filters: groups of tags. Tags picked in one group widen the list, a second group narrows it.
  const KINDS = [
    { id: "workouts", one: "workout", label: "Workouts", pillar: "training", symbol: "train", filters: [["Strength", "Hypertrophy", "Cardio", "Mobility"], ["Upper", "Lower", "Full body"]] },
    { id: "meals", one: "meal plan", label: "Meals", pillar: "nutrition", symbol: "eat", filters: [["Breakfast", "Lunch", "Dinner", "Snack"], ["High protein"]] },
    { id: "tasks", one: "task list", label: "Tasks", pillar: "tasks", symbol: "tasks", filters: [["Habits", "Recovery", "Check-in"]] }
  ];

  // One line about a library item, for example "4 exercises · Strength · Lower".
  const metaOf = (kind, t) => {
    if (kind === "workouts") return [plural(t.exercises.length, "exercise"), ...t.tags].join(" · ");
    if (kind === "tasks") return [plural(t.tasks.length, "task"), ...t.tags].join(" · ");
    const sum = mealTotals(t.items);
    const allDay = DAY_TAGS.every((tag) => t.tags.includes(tag));
    return [t.items.length > 1 ? plural(t.items.length, "meal") : `${calories(sum)} calories`, `${sum.protein} g protein`, ...(allDay ? ["Full day", ...t.tags.filter((tag) => !DAY_TAGS.includes(tag))] : t.tags)].join(" · ");
  };
  // Everything in an item that search looks through.
  const searchText = (t) => [t.name, ...t.tags, ...(t.exercises ?? []).flatMap((x) => [x.exercise, x.note]), ...(t.groups ?? []).map((g) => g.type), ...(t.exercises ? layoutOf(t).filter((b) => b.id !== "main").map((b) => b.label) : []), ...(t.items ?? []).map((m) => `${m.label} ${m.food}`), ...(t.tasks ?? []).map((x) => x.text)].join(" ").toLowerCase();
  const detailOf = (kind, t) => {
    if (kind === "workouts") return planHtml([t]);
    if (kind === "tasks") return `<ul>${t.tasks.map((x) => `<li><span>${esc(x.text)}</span></li>`).join("")}</ul>`;
    const sum = mealTotals(t.items);
    return `<ul class="foods">${t.items.map((m) => `<li><b>${esc(mealTitle(m))}</b><small>${macroText(m)}</small></li>`).join("")}</ul>${t.items.length > 1 ? `<p class="hint">Total: ${calories(sum).toLocaleString()} calories, ${macroText(sum)}</p>` : ""}`;
  };

  // The Tags field: chips for the tags an item has, and a box that finds an existing tag or creates one.
  // New tags are only kept once the item is saved.
  const tagField = '<div class="field tag-field"><label for="tagInput">Tags</label><div class="chips" data-chips></div><input id="tagInput" type="text" maxlength="24" autocomplete="off" placeholder="Add a tag" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="tagOptions"><ul class="menu" id="tagOptions" role="listbox" aria-label="Tags" popover="manual"></ul></div>';
  function wireTags(form, kind, start) {
    const input = $("tagInput");
    const list = $("tagOptions");
    const chips = form.querySelector("[data-chips]");
    let tags = [...start];
    let options = []; // what the open list offers
    let active = -1;
    const isOpen = () => list.matches(":popover-open");
    const has = (tag) => tags.some((x) => sameName(x, tag));

    const drawChips = () => { chips.innerHTML = tags.map((tag, i) => `<span class="chip">${esc(tag)}<button type="button" data-untag="${i}" aria-label="Remove tag ${esc(tag)}">${icon("close")}</button></span>`).join(""); };
    const hide = () => {
      if (isOpen()) list.hidePopover();
      input.setAttribute("aria-expanded", "false");
      input.removeAttribute("aria-activedescendant");
    };
    const mark = (i) => {
      active = i;
      [...list.children].forEach((el, n) => el.setAttribute("aria-selected", n === i));
      if (i < 0) return input.removeAttribute("aria-activedescendant");
      input.setAttribute("aria-activedescendant", `tagOption${i}`);
      list.children[i].scrollIntoView({ block: "nearest" });
    };
    const show = () => {
      const text = cleanTag(input.value);
      const typed = text.toLowerCase();
      const at = (tag) => tag.toLowerCase().indexOf(typed);
      const known = tagsOf(kind);
      options = known.filter((tag) => !has(tag) && at(tag) >= 0).sort((a, b) => (at(a) > 0) - (at(b) > 0)).map((tag) => ({ tag, label: tag }));
      const taken = text && has(text);
      if (text && !taken && !known.some((tag) => sameName(tag, text))) options.push({ tag: text, label: `Create tag: ${text}` });
      if (!options.length && !taken) return hide();
      list.innerHTML = options.map((o, i) => `<li id="tagOption${i}" role="option" data-option="${i}">${esc(o.label)}</li>`).join("") + (options.length ? "" : `<li class="hint" role="option" aria-disabled="true">${esc(text)} is already added</li>`);
      if (!isOpen()) list.showPopover();
      input.setAttribute("aria-expanded", "true");
      const box = input.getBoundingClientRect();
      const below = box.bottom + 4 + list.offsetHeight <= innerHeight;
      list.style.width = `${box.width}px`;
      list.style.left = `${box.left}px`;
      list.style.top = `${below ? box.bottom + 4 : Math.max(8, box.top - 4 - list.offsetHeight)}px`;
      mark(text && options.length ? 0 : -1);
    };
    const add = (tag) => {
      if (!has(tag)) tags.push(tag);
      input.value = "";
      input.removeAttribute("aria-invalid");
      form.querySelector("footer .error").textContent = "";
      drawChips();
      hide();
    };

    input.addEventListener("input", show);
    input.addEventListener("click", () => { if (!isOpen()) show(); });
    input.addEventListener("blur", hide);
    form.querySelector(".sheet-body").addEventListener("scroll", hide);
    input.addEventListener("keydown", (e) => {
      if (e.isComposing) return;
      if (e.key === "Enter") {
        e.preventDefault(); // never saves the whole form from here
        if (isOpen() && options[active]) add(options[active].tag);
      } else if (e.key === "Escape" && isOpen()) {
        e.preventDefault(); // closes the list, not the form
        e.stopPropagation();
        hide();
      } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        if (!isOpen()) show();
        if (options.length && isOpen()) mark(e.key === "ArrowDown" ? (active + 1) % options.length : (active <= 0 ? options.length : active) - 1);
      } else if (e.key === "Backspace" && !input.value && tags.length) {
        tags.pop();
        drawChips();
        hide();
      }
    });
    list.addEventListener("pointerdown", (e) => e.preventDefault()); // keeps the cursor in the box
    list.addEventListener("mousedown", (e) => e.preventDefault());
    list.addEventListener("click", (e) => {
      const option = e.target.closest("[data-option]");
      if (option) add(options[option.dataset.option].tag);
    });
    chips.addEventListener("click", (e) => {
      const button = e.target.closest("[data-untag]");
      if (!button) return;
      tags.splice(button.dataset.untag, 1);
      drawChips();
      input.focus();
    });
    drawChips();

    // The item's tags in the usual order, and which of them are new. Text left in the box counts if it names a tag.
    return () => {
      const known = tagsOf(kind);
      const left = cleanTag(input.value);
      const match = known.find((tag) => sameName(tag, left));
      if (left && !match && !has(left)) return { error: invalid(input, `Pick or create the tag "${left}", or clear it.`) };
      if (match) add(match);
      const fresh = tags.filter((tag) => !known.some((x) => sameName(x, tag)));
      return { tags: [...known.filter(has), ...fresh], fresh };
    };
  }

  // Create, edit, duplicate and delete templates, and manage their tags. changed(kind, renamed) redraws whatever is showing them.
  function templateTools(changed) {
    // Saves the library, and the custom tags when they change too. Either both are saved or neither.
    const store = (kind, change, tags, renamed) => {
      const library = getLibrary();
      const before = load(KEYS.tags, {});
      change(library[kind]);
      let ok = !tags || save(KEYS.tags, { ...before, [kind]: tags });
      if (ok && !save(KEYS.library, library)) {
        ok = false;
        if (tags) save(KEYS.tags, before);
      }
      changed(kind, ok && renamed);
      return ok;
    };
    const blank = [undefined];

    const rowsForm = (kind, key, items, missing, note = "") => ({
      html: rowList(kind, items, note),
      read: (form) => {
        const { items: rows, error } = readRows(form, kind);
        return error ? { error } : rows.length ? { [key]: rows } : { error: missing };
      }
    });
    const FORMS = {
      workouts: (t) => ({
        html: sessionHtml(t, true),
        read: (form) => {
          const { exercises, groups, error } = readSession(form);
          return error ? { error } : exercises.length ? { exercises, groups } : { error: "Add at least one exercise." };
        }
      }),
      tasks: (t) => rowsForm("tasks", "tasks", t?.tasks ?? blank, "Add at least one task."),
      meals: (t) => {
        const form = rowsForm("meals", "items", t?.items ?? [], "Fill in at least one meal.", '<p class="hint" data-total></p>');
        return {
          ...form,
          setup: (el) => {
            // A new plan starts with the usual four meals, ready to fill in.
            if (!t) SLOTS.forEach(([, label]) => {
              const list = el.querySelector("[data-rows]");
              list.insertAdjacentHTML("beforeend", ROWS.meals.html());
              list.lastElementChild.querySelector('[data-f="label"]').value = label;
            });
          },
          total: (el) => {
            const sum = Object.fromEntries(MACROS.map(([key]) => [key, [...el.querySelectorAll(`[data-f="${key}"]`)].reduce((s, i) => s + (numberIn(i, 0, 500) || 0), 0)]));
            el.querySelector("[data-total]").textContent = `Day total: ${calories(sum).toLocaleString()} calories, ${macroText(sum)}`;
          }
        };
      }
    };

    return {
      // start: a name and tags to begin a new item with
      edit(kind, template, start = {}) {
        const form = FORMS[kind](template);
        const { one } = find(KINDS, kind);
        let readTags;
        openSheet({
          title: `${template ? "Edit" : "New"} ${one}`, submit: template ? "Save changes" : `Create ${one}`,
          body: `<div class="field"><label for="tplName">Name</label><input id="tplName" type="text" maxlength="40" autocomplete="off" value="${esc(template?.name ?? start.name ?? "")}"></div>
            ${tagField}
            <div>${form.html}</div><p class="hint">Days already on a program keep the version they have.</p>`,
          setup: (el) => {
            form.setup?.(el);
            form.total?.(el);
            wireRows(el, () => form.total?.(el));
            readTags = wireTags(el, kind, template?.tags ?? start.tags ?? []);
          },
          onSubmit: (el) => {
            const name = $("tplName").value.trim();
            if (!name) return invalid($("tplName"), "Give it a name.");
            const { error: tagError, tags, fresh } = readTags();
            if (tagError) return tagError;
            const { error, ...data } = form.read(el);
            if (error) return error;
            const next = { id: template?.id ?? newId(), name, tags, ...data };
            const ok = store(kind, (list) => {
              const i = list.findIndex((x) => x.id === next.id);
              if (i < 0) list.unshift(next);
              else list[i] = next;
            }, fresh.length ? [...customTags(kind), ...fresh] : undefined);
            if (!ok) return "Couldn't save. This browser's storage is full or blocked.";
            toast(`${name} saved`);
          }
        });
      },
      duplicate(kind, template) {
        const copy = { ...clone(template), id: newId(), name: `${template.name} copy`.slice(0, 40) };
        (copy.exercises ?? copy.items ?? copy.tasks).forEach((x) => { x.id = newId(); });
        if (store(kind, (list) => list.splice(list.findIndex((x) => x.id === template.id) + 1, 0, copy))) toast(`${copy.name} created`);
      },
      remove(kind, template) {
        const index = getLibrary()[kind].findIndex((x) => x.id === template.id);
        if (store(kind, (list) => list.splice(index, 1))) toast(`${template.name} deleted`, () => store(kind, (list) => list.splice(index, 0, template)));
      },
      // Rename or delete the custom tags of one tab. Renames wait for Save; a delete happens once it is confirmed.
      manageTags(kind) {
        const { one, label } = find(KINDS, kind);
        const none = `<p class="hint">No custom tags yet. To make one, type it in the Tags field when you create or edit a ${one}.</p>`;
        const countOf = (tag) => plural(getLibrary()[kind].filter((t) => t.tags.includes(tag)).length, one);
        const tags = customTags(kind);
        openSheet({
          title: `${label.replace(/s$/, "")} tags`, small: true, cancel: "Close", submit: tags.length ? "Save names" : "Done",
          body: tags.length ? `<ul class="tag-rows">${tags.map((tag) => `<li><input type="text" maxlength="24" autocomplete="off" value="${esc(tag)}" data-old="${esc(tag)}" aria-label="Name of tag ${esc(tag)}"><small>${countOf(tag)}</small><button class="outline" type="button" data-drop aria-label="Delete tag ${esc(tag)}">Delete</button></li>`).join("")}</ul>` : none,
          setup: (el) => el.addEventListener("click", (e) => {
            const row = e.target.closest("[data-drop]")?.closest("li");
            if (!row) return;
            const tag = row.querySelector("input").dataset.old;
            openSheet({
              title: `Delete "${tag}"?`, small: true, danger: true, submit: "Delete tag",
              body: `<p>${/^0/.test(countOf(tag)) ? `No ${label.toLowerCase()} use it.` : `This removes it from ${countOf(tag)}. The ${label.toLowerCase()} themselves stay.`}</p>`,
              onSubmit: () => {
                const ok = store(kind, (list) => list.forEach((t) => { t.tags = t.tags.filter((x) => x !== tag); }), customTags(kind).filter((x) => x !== tag));
                if (!ok) return "Couldn't save. This browser's storage is full or blocked.";
                row.remove();
                if (!el.querySelector("[data-old]")) {
                  el.querySelector(".sheet-body").innerHTML = none;
                  el.querySelector("[type=submit]").textContent = "Done";
                }
                toast(`Tag ${tag} deleted`);
                setTimeout(() => (el.querySelector("[data-old]") ?? el.querySelector("[type=submit]")).focus()); // its Delete button is gone
              }
            });
          }),
          onSubmit: (el) => {
            const current = customTags(kind);
            const rows = [...el.querySelectorAll("[data-old]")].filter((input) => current.includes(input.dataset.old));
            const names = [...find(KINDS, kind).filters.flat(), ...current.filter((tag) => !rows.some((input) => input.dataset.old === tag))];
            const renamed = {};
            for (const input of rows) {
              const name = cleanTag(input.value);
              if (!name) return invalid(input, "Enter a name, or delete the tag.");
              const same = names.find((x) => sameName(x, name));
              if (same) return invalid(input, `There's already a tag called ${same}.`);
              names.push(name);
              if (name !== input.dataset.old) renamed[input.dataset.old] = name;
            }
            if (!Object.keys(renamed).length) return;
            const rename = (tag) => (Object.hasOwn(renamed, tag) ? renamed[tag] : tag);
            if (!store(kind, (list) => list.forEach((t) => { t.tags = t.tags.map(rename); }), current.map(rename), rename)) return "Couldn't save. This browser's storage is full or blocked.";
            toast("Tags saved");
          }
        });
      }
    };
  }

  /* ================= Programming ================= */

  // On a client's profile this is their dated program (fixed). On the Programming page it is a blank program to build.
  const MAX_WEEKS = 52;
  const plannerHtml = (fixed) => `<div class="plan-main">
          ${fixed ? `<h2 class="visually-hidden">Program</h2>
          <div class="program-top"><div class="program-list" id="programList"></div>
            <div class="actions"><button class="btn" id="newProgram" type="button">New program</button><button class="btn quiet" id="saveTemplate" type="button">Save as template</button></div></div>
          <button class="btn quiet phone-only" id="drawerToggle" type="button" aria-expanded="false" aria-controls="drawer">Library</button>` : `<div class="page-head">
            <h1>Programming</h1>
            <div class="actions">
              <button class="btn quiet phone-only" id="drawerToggle" type="button" aria-expanded="false" aria-controls="drawer">Library</button>
              <button class="btn quiet" id="undo" type="button" disabled>Undo</button>
              <button class="btn quiet" id="saveTemplate" type="button">Save as template</button>
              <button class="btn" id="assign" type="button">Assign</button>
            </div>
          </div>`}
          ${fixed ? `<section class="plan-card" id="planCard" aria-labelledby="planTitle">
            <div>
              <h2 id="planTitle"></h2>
              <div id="planAbout"></div>
              <div class="plan-tools"><button class="outline" id="editDetails" type="button">Edit details</button><button class="outline" id="removeProgram" type="button">Remove program</button><button class="outline" id="duplicateProgram" type="button">Duplicate as new program</button><button class="outline" id="undo" type="button" disabled>Undo</button></div>
            </div>
            <div class="plan-numbers" id="planNumbers">
              <p id="summary"></p>
              <div class="averages" id="averages" role="group" aria-label="Program averages so far"></div>
            </div>
          </section>` : `<div class="build-bar">
            <div class="field"><label for="buildName">Program name</label><input id="buildName" type="text" maxlength="40" autocomplete="off" placeholder="Name this program" aria-describedby="buildError"><p class="error" id="buildError" role="alert"></p></div>
            <div class="field"><label for="loadTemplate">Load template</label><select id="loadTemplate"></select></div>
          </div>
          <div class="build-info"><p id="summary"></p><p class="hint" id="buildNote"></p><button class="link" id="deleteTemplate" type="button" hidden>Delete template</button></div>`}
          <div class="weeks" id="weeks"></div>
          ${fixed ? "" : '<button class="btn quiet" id="addWeek" type="button">+ Add week</button>'}
        </div>
        <aside class="drawer" id="drawer" aria-labelledby="drawerTitle">
          <div class="drawer-head"><h2 id="drawerTitle">Library</h2><button class="outline" id="newTemplate" type="button"></button><button class="icon-btn phone-only" id="drawerClose" type="button" aria-label="Close library"></button></div>
          <div class="search">${icon("search")}<input id="libSearch" type="search" placeholder="Search names, exercises, foods, tags" aria-label="Search the library" autocomplete="off"></div>
          <div class="segments small" id="sideTabs" role="group" aria-label="Library type"></div>
          <div class="chips" id="libChips" role="group" aria-label="Filter by tag"></div>
          <div class="lib-sort"><span class="hint">Drag to a day, or click to preview</span><select id="libSort" aria-label="Sort the library"><option value="recent">Recently used</option><option value="most">Most used</option><option value="name">A to Z</option></select></div>
          <div class="tpl-list" id="sideList"></div>
          <div class="menu" id="libMenu" popover><button type="button" data-tool="edit">Edit</button><button type="button" data-tool="duplicate">Duplicate</button><button type="button" data-tool="remove">Delete</button></div>
        </aside>
        <div class="brush" id="brush" role="status" hidden></div>`;

  // fixed: the client whose program this is. changed: runs after every redraw on their profile.
  function initPrograms({ fixed = null, changed } = {}) {
    $("planner").innerHTML = plannerHtml(!!fixed);
    const client = fixed;
    const blankProgram = () => ({ name: "", weeks: 1, days: Array(7).fill(null) });
    let build = blankProgram(); // the program being built; it has weeks and weekdays but no dates
    let templateId = null;      // the template it was loaded from or last saved to
    let kept = "";              // what the build held when it was last saved, loaded or assigned
    let tab = "workouts";
    let brush = null;      // what the next clicked days receive: { kind, id, name } or { kind: "copy", day, name }
    let clipboard = null;  // last copied day, kept after the brush is put away
    let closed = new Set();
    let showEarlier = false; // finished weeks before the last two
    let openDay = null;    // index of the day in the editor
    let mode = null;       // "results" or "plan" once the coach picks one; until then the day's date decides
    let draftDay = null;   // the day the editor was last drawn from
    let baseline = "";     // what the editor held when it matched the saved day
    let dirty = false;     // the editor holds changes that aren't saved
    let dragging = null;
    let viewed = null;     // which of the client's programs is on the page, or null for the current one
    let showPast = false;  // the list of past programs is unfolded
    const undoStack = [];
    const weeksBox = $("weeks");
    const narrow = matchMedia("(max-width: 720px)");

    $("drawerClose").innerHTML = icon("close");
    const program = () => (fixed ? find(getPrograms(client), viewed) ?? programToEdit(client) : build);
    const locked = () => fixed && statusOf(program()) === "Past"; // what's done stays as it was
    const saveCurrent = (next) => {
      if (fixed) return saveProgram(client, next);
      build = next;
      return true;
    };
    const dateIn = (p, i) => (p.start ? addDays(p.start, i) : null);
    const weekday = (i, length) => fmt(addDays("2024-01-01", i % 7), { weekday: length }); // that date was a Monday
    const dayName = (p, i, options) => (p.start ? fmt(dateIn(p, i), options) : `Week ${Math.floor(i / 7) + 1}, ${weekday(i, options.weekday)}`);
    const SHORT_DAY = { weekday: "short", month: "short", day: "numeric" };
    const LONG_DAY = { weekday: "long", month: "long", day: "numeric" };

    const contents = () => JSON.stringify([build.name.trim(), build.days]);
    const markKept = () => { kept = contents(); };
    const unsaved = () => !fixed && contents() !== kept && !!(templateId || build.name.trim() || build.days.some(Boolean));
    // Puts another program on the page: a template, or a blank one.
    const start = (template) => {
      build = template ? { name: template.name, weeks: template.weeks, days: clone(template.days) } : blankProgram();
      templateId = template?.id ?? null;
      undoStack.length = 0;
      dirty = false;
      setNameError("");
      markKept();
      resetView();
      render();
    };
    const emptyDay = () => ({ rest: false, sessions: [], meals: null, tasks: null });

    /* ----- Editing: every change goes through commit, so it is saved and can be undone ----- */

    // Returns false only when the browser refused to save.
    const commit = (change, message) => {
      if (locked()) { toast("Past programs can't be changed. Duplicate it as a new program instead."); return false; }
      const list = fixed && getPrograms(client);
      const before = clone(program());
      const next = clone(before);
      change(next);
      next.days = next.days.map((d) => (isBlank(d) ? null : d));
      if (JSON.stringify(before) === JSON.stringify(next)) return true;
      if (!saveCurrent(next)) { render(); return false; }
      undoStack.push(fixed ? { list, viewed } : { program: before });
      if (undoStack.length > 40) undoStack.shift();
      render();
      if (message) toast(message, undo);
      return true;
    };
    const undo = () => undoStack.length && guard(() => {
      const step = undoStack.pop();
      if (fixed) {
        const from = program();
        savePrograms(client, step.list);
        viewed = step.viewed;
        const now = program();
        if (now.id !== from.id || now.start !== from.start) resetView();
      } else saveCurrent({ ...step.program, name: build.name }); // the name has its own field, so undo leaves it alone
      render();
    });

    const freshIds = (rows, taken) => rows.map((x) => (taken.some((y) => y.id === x.id) ? { ...x, id: newId() } : x));
    // A full plan replaces the day's meals. A single meal joins them, in the place of one with the same label.
    const addMeals = (old, added) => {
      if (!old || !added || added.items.length > 1) return added;
      const [meal] = freshIds(added.items, old.items);
      const at = old.items.findIndex((m) => m.label === meal.label);
      const items = at < 0 ? [...old.items, meal] : old.items.map((m, i) => (i === at ? meal : m));
      const place = (m) => (DAY_TAGS.indexOf(m.label) + 1 || 9);
      return { ...old, items: at < 0 ? items.sort((a, b) => place(a) - place(b)) : items };
    };
    // Tasks add up. One the day already has isn't repeated.
    const addTasks = (old, added) => (!old || !added ? added : { ...old, tasks: [...old.tasks, ...freshIds(added.tasks.filter((t) => !old.tasks.some((o) => sameName(o.text, t.text))), old.tasks)] });
    // Exercises are checked off by id, so a day never holds the same id twice.
    const addSessions = (old, added) => {
      const taken = old.flatMap((w) => [w, ...w.exercises]);
      return [...old, ...freshIds(added, taken).map((w) => ({ ...w, exercises: freshIds(w.exercises, taken) }))];
    };
    // A day with an item from the library or the clipboard added to it.
    const withItem = (old, item) => {
      const library = getLibrary();
      if (item.kind === "copy") return clone(item.day);
      const day = clone(old) ?? emptyDay();
      if (item.kind === "rest") { day.rest = true; day.sessions = []; }
      else if (item.kind === "workouts") {
        const added = [clone(find(library.workouts, item.id))];
        day.rest = false;
        day.sessions = day.sessions.length > 1 ? addSessions(day.sessions, added) : added;
      }
      else if (item.kind === "meals") day.meals = addMeals(day.meals, clone(find(library.meals, item.id)));
      else day.tasks = addTasks(day.tasks, clone(find(library.tasks, item.id)));
      return day;
    };
    const apply = (i, item) => {
      if (locked()) return commit();
      // The day in the editor only changes through its draft.
      if (i === openDay) {
        if (["workouts", "meals", "tasks"].includes(item.kind)) return addToEditor(item);
        const draft = readDraft();
        if (!draft) return false;
        drawDraft(withItem(draft.day, item));
      } else {
        if (!commit((p) => { p.days[i] = withItem(p.days[i], item); })) return false;
        focusDay(i);
      }
      if (["workouts", "meals", "tasks"].includes(item.kind)) countUse(item.id);
      return true;
    };
    // Puts a copy of a library item in the matching column of the open day. Everything already typed there stays.
    const addToEditor = ({ kind, id }) => {
      const library = getLibrary();
      const t = clone(find(library[kind], id));
      if (!t) return false;
      if (!isForm()) { mode = "plan"; render(); } // it was showing results
      const box = $("dayEditor");
      const idsOf = (rows) => rows.map((el) => ({ id: el.dataset.id }));
      const show = (added) => {
        draftChanged();
        added.forEach((el) => el.classList.add("added"));
        added[0].scrollIntoView({ block: "nearest" });
        countUse(id);
      };
      if (kind !== "workouts") {
        const list = box.querySelector(`[data-rows="${kind}"]`);
        const typed = [...list.children].map((el) => el.querySelector('[data-f="text"]')?.value ?? "");
        const items = kind === "meals" ? t.items : t.tasks.filter((x) => !typed.some((said) => sameName(said, x.text)));
        if (!items.length) {
          box.querySelector(".draft-state").textContent = "This day already has those tasks"; // beside Save, where a toast would cover the buttons
          return;
        }
        [...list.children].filter((el) => !readRow(el, kind)).forEach((el) => el.remove()); // rows nobody filled in
        const rows = [...list.children];
        // Meals go in the order of the day, after any with the same name. Tasks go last.
        const slot = (label) => DAY_TAGS.indexOf(label) + 1 || 9;
        return show(freshIds(items, idsOf(rows)).map((x) => {
          const later = kind === "meals" && [...list.children].find((el) => slot(el.querySelector('[data-f="label"]').value.trim()) > slot(x.label));
          if (later) later.insertAdjacentHTML("beforebegin", ROWS[kind].html(x));
          else list.insertAdjacentHTML("beforeend", ROWS[kind].html(x));
          return later ? later.previousElementSibling : list.lastElementChild;
        }));
      }
      const session = box.querySelector(".session:not([hidden])");
      const input = session.querySelector("[data-name]");
      const name = input.value.trim();
      const fill = () => {
        const others = idsOf([...box.querySelectorAll(".item-row.exercises")].filter((el) => !session.contains(el)));
        // A name the coach made up stays. One that came with another library workout doesn't fit anymore.
        const rename = !name || /^Session \d+$/.test(name) || library.workouts.some((w) => sameName(w.name, name));
        const at = [...session.parentElement.children].indexOf(session);
        const list = session.parentElement;
        session.outerHTML = sessionHtml({ id: session.dataset.id, name: rename ? t.name : name, exercises: freshIds(t.exercises, others), groups: t.groups });
        syncTabs(list.closest(".col-body"), list.children[at]);
        show([...list.children[at].querySelectorAll(".item-row")]);
      };
      if (![...session.querySelectorAll(".item-row")].some((el) => readRow(el, "exercises"))) return fill();
      openSheet({
        title: `Replace the exercises in ${name || input.placeholder}?`, submit: "Replace", cancel: "Cancel", small: true,
        body: `<p>${esc(t.name)} takes their place. To keep both, add a session first.</p>`,
        onSubmit: () => { fill(); }
      });
    };
    const focusDay = (i) => weeksBox.querySelector(`.day[data-i="${i}"] .day-main`)?.focus({ preventScroll: true });

    const setBrush = (next) => {
      brush = next;
      document.body.classList.toggle("placing", !!brush);
      $("brush").hidden = !brush;
      if (brush) $("brush").innerHTML = `<span>${brush.kind === "copy" ? `Copied ${esc(brush.name)}. Pick a day to paste it.` : `Placing ${esc(brush.name)}. Pick the days that get it.`}</span><button type="button">Done</button>`;
      renderLibrary();
    };
    const copyDay = (i) => {
      if (locked()) return;
      const draft = dirty && i === openDay ? readDraft() : { day: program().days[i] };
      if (!draft) return;
      const { day } = draft;
      if (isBlank(day)) return toast("That day is empty, so there's nothing to copy.");
      clipboard = { kind: "copy", day: clone(day), name: dayName(program(), i, SHORT_DAY) };
      setBrush(clipboard);
      focusDay(i);
    };

    // The parts of a day that can be copied on their own. join: how one is added to what a day already has.
    const SECTIONS = {
      sessions: { name: "workout", title: "Workout", has: (d) => !!d?.sessions.length, join: addSessions, joins: "Joins the day as another session." },
      meals: { name: "meals", title: "Meals", has: (d) => !!d?.meals?.items.length, join: (old, added) => ({ ...old, items: [...old.items, ...freshIds(added.items, old.items)] }), joins: "Joins the meals already there." },
      tasks: { name: "tasks", title: "Tasks", has: (d) => !!d?.tasks?.tasks.length, join: addTasks, joins: "Joins the tasks already there, without repeats." }
    };

    /* ----- Drawing ----- */

    const isPast = (p, i) => !!p.start && dateIn(p, i) < today();

    const dayCell = (p, i) => {
      const day = p.days[i];
      const date = dateIn(p, i);
      if (date && date > endOf(p)) return `<div class="day after"><span class="day-date">${fmt(date, { weekday: "short" })} ${toDate(date).getDate()}</span><span class="hint">After the end</span></div>`;
      const isToday = date === today();
      const past = isPast(p, i);
      const name = dayName(p, i, SHORT_DAY);
      const score = past ? scoreDay(client, date, p) : null;
      const sessions = day?.sessions ?? [];
      const training = sessions.length && [sessionsName(sessions), plural(exercisesOf(day).length, "exercise")];
      const meals = day?.meals?.items ?? [];
      const tasks = day?.tasks?.tasks ?? [];
      const lines = [
        training && ["train", "training", `<b>${esc(training[0])}</b>`, `${training[0]}${sessions.length > 1 ? ` (${sessions.map((w) => w.name).join(", ")})` : ""}, ${training[1]}`],
        meals.length && ["eat", "nutrition", meals.length, mealsLine(meals)],
        tasks.length && ["tasks", "tasks", tasks.length, plural(tasks.length, "task")]
      ].filter(Boolean);
      const spoken = [day?.rest && "Rest day", ...lines.map((l) => l[3]), score?.overall != null && `${score.overall}% done`].filter(Boolean).join(", ") || "nothing planned";
      const results = score && score.overall !== null;
      const classes = ["day", !day && "blank", day?.rest && "rest", isToday && "today", past && "past", i === openDay && "open"].filter(Boolean).join(" ");
      return `<div class="${classes}" data-i="${i}">
        <button class="day-main" type="button" aria-expanded="${i === openDay}" aria-label="${name}${isToday ? ", today" : ""}: ${esc(spoken)}">
          <span class="day-date">${isToday ? `<span class="today-tag">Today ${toDate(date).getDate()}</span>` : date ? `${fmt(date, { weekday: "short" })} ${toDate(date).getDate()}` : weekday(i, "short")}${results ? ` <span class="overall">${score.overall}%</span>` : ""}</span>
          ${day?.rest ? '<span class="rest-mark">Rest</span>' : ""}
          ${results ? `${sessions.length ? `<b class="past-name">${esc(sessionsName(sessions))}</b>` : ""}${PILLARS.map((x) => pillarBar(x, score[x[0]], false, x[0] === "training" && day.rest ? "Rest" : "None")).join("")}`
            : lines.map(([symbol, pillar, html]) => `<span class="line p-${pillar}">${icon(symbol)}<span>${html}</span></span>`).join("") + (past && day ? '<span class="hint">No results</span>' : "")}
        </button>
        ${locked() ? "" : `<div class="day-tools"><button type="button" data-act="copy" aria-label="Copy ${name}" title="Copy day">${icon("copy")}</button></div>`}
      </div>`;
    };

    const isCurrent = (p, w) => !!p.start && !isPast(p, w * 7 + 6) && dateIn(p, w * 7) <= today();

    const weekHead = (p, w) => {
      const open = !closed.has(w);
      const done = isPast(p, w * 7 + 6);
      const avg = done ? averageScores(pastScores(client, p, w * 7, w * 7 + 7)) : null;
      const current = isCurrent(p, w);
      return `<div class="week-head">
        <h2><button class="week-toggle" type="button" aria-expanded="${open}">${icon("chevron")}Week ${w + 1}</button></h2>
        ${current ? '<span class="now-tag">This week</span>' : ""}
        <span class="week-dates">${p.start ? `${shortDate(dateIn(p, w * 7))} to ${shortDate(dateIn(p, w * 7 + 6))}` : ""}</span>
        ${done ? `<span class="week-results">${avg.overall === null ? '<span class="hint">No results</span>' : `<strong>${avg.overall}%</strong><span class="dots">${PILLARS.map((x) => pillarDot(x, avg[x[0]])).join(" ")}</span>`}</span>` : ""}
        ${open || !p.start || done ? "" : current ? '<span class="progress-tag">In progress</span>' : '<span class="upcoming">Upcoming</span>'}
        ${open && !locked() && (w < weeksIn(p) - 1 || (!fixed && p.weeks < MAX_WEEKS && p.days.slice(w * 7).some(Boolean))) ? `<button class="outline" type="button" data-dup aria-label="Duplicate week ${w + 1} to week ${w + 2}">Duplicate to week ${w + 2}</button>` : ""}
        ${!fixed && p.weeks > 1 ? `<button class="icon-btn" type="button" data-drop aria-label="Remove week ${w + 1}" title="Remove week">${icon("trash")}</button>` : ""}
      </div>`;
    };

    // The client's programs, to pick the one on the page. Past ones are folded away until one is open or asked for.
    const drawList = (now) => {
      const list = getPrograms(client);
      const about = { Current: (p) => `${placeOf(p)}${endOf(p) < fullEnd(p) ? ` \u00b7 ends ${shortDate(endOf(p))}` : ""}`, Upcoming: (p) => `starts ${shortDate(dayOne(p))}`, Past: rangeOf };
      const chip = (p) => `<button type="button" data-program="${p.id}" aria-pressed="${p.id === now.id}"><b>${esc(p.name)}</b> \u00b7 ${statusOf(p)} \u00b7 ${about[statusOf(p)](p)}</button>`;
      const past = list.filter((p) => statusOf(p) === "Past").reverse();
      const open = showPast || past.some((p) => p.id === now.id);
      $("programList").innerHTML = `<div role="group" aria-label="Programs">${list.filter((p) => statusOf(p) !== "Past").map(chip).join("")}${past.length ? `<button class="link" type="button" data-past aria-expanded="${open}">${icon("chevron")}Past programs (${past.length})</button>` : ""}</div>${open && past.length ? `<div role="group" aria-label="Past programs">${past.map(chip).join("")}</div>` : ""}`;
    };

    // The top of the page: a client's program card, or what the program being built adds up to.
    const renderCard = (p) => {
      if (fixed) {
        $("planTitle").textContent = p.name;
        const status = statusOf(p);
        $("planAbout").innerHTML = `<p>${placeOf(p)} · <span class="when">${rangeOf(p)}</span></p>${status === "Past" ? '<p class="hint">Read-only. Its days and results stay as they were.</p>' : ""}`;
        $("editDetails").hidden = status === "Past";
        $("removeProgram").hidden = status !== "Upcoming" || getPrograms(client).length < 2;
        $("duplicateProgram").hidden = status !== "Past";
        $("planner").classList.toggle("locked", status === "Past");
        drawList(p);
      }
      const counts = Array.from({ length: weeksIn(p) }, (_, w) => p.days.slice(w * 7, w * 7 + 7).reduce((sum, d) => sum + (d?.sessions.length ?? 0), 0));
      const [low, high] = [Math.min(...counts), Math.max(...counts)];
      const unplanned = p.days.filter((d) => !d).length;
      $("summary").innerHTML = !fixed && unplanned === p.days.length ? '<span class="hint">Drag items onto the days, or select a day to write your own.</span>' : [
        `${low === high ? low : `${low} to ${high}`} ${high === 1 ? "workout" : "workouts"} per week`,
        plural(p.weeks, "week"),
        plural(p.days.filter((d) => d?.rest).length, "rest day"),
        unplanned && `${plural(unplanned, "day")} not planned`
      ].filter(Boolean).map((part) => `<span>${part}</span>`).join(" · ");
      if (!fixed) return;
      const avg = averageScores(pastScores(client, p));
      $("averages").innerHTML = avg.overall === null ? '<span class="hint">Averages show up after the first day.</span>'
        : `<span class="averages-label">${locked() ? "Average" : "Average so far"}</span>${PILLARS.map((x) => pillarBar(x, avg[x[0]], true)).join("")}`;
    };

    // How many finished weeks come before the two most recent ones.
    const earlierWeeks = (p) => (locked() ? 0 : Math.max(0, Array.from({ length: p.weeks }, (_, w) => w).filter((w) => isPast(p, w * 7 + 6)).length - 2));

    const weekHtml = (p, w) => {
      const open = !closed.has(w);
      const current = isCurrent(p, w);
      return `<section class="week${current ? " current" : ""}${open ? "" : " compact"}" data-w="${w}">${weekHead(p, w)}
          ${open ? `<div class="days-scroll"><div class="days">${Array.from({ length: 7 }, (_, d) => dayCell(p, w * 7 + d)).join("")}</div></div>` : ""}
          ${open && openDay !== null && Math.floor(openDay / 7) === w ? editorHtml(p, openDay) : ""}
        </section>`;
    };

    /* ----- Folding and unfolding a week ----- */

    const weekAt = (w) => weeksBox.querySelector(`.week[data-w="${w}"]`);
    const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
    const SLIDE = { duration: 250, easing: "ease" };

    // What changes between a folded and an open week, including the gap to the week below.
    const measure = (section) => {
      const { backgroundColor, borderColor, marginTop } = getComputedStyle(section);
      const next = section.nextElementSibling;
      return { own: { height: `${section.getBoundingClientRect().height}px`, backgroundColor, borderColor, marginTop }, next: next && { marginTop: getComputedStyle(next).marginTop } };
    };
    const slide = (section, from, to, opening) => {
      const timing = { ...SLIDE, fill: opening ? "none" : "forwards" };
      section.classList.add("sliding");
      section.querySelectorAll(":scope > .days-scroll, :scope > .editor, [data-dup]").forEach((el) => el.animate({ opacity: opening ? [0, 1] : [getComputedStyle(el).opacity, 0] }, timing));
      if (from.next && to.next) section.nextElementSibling.animate([from.next, to.next], SLIDE);
      return section.animate([from.own, to.own], timing).finished;
    };

    // Call after the week has been drawn open. from: how it measured while folded.
    const unfold = (w, from, follow) => {
      const section = weekAt(w);
      if (!section) return;
      const still = calm();
      const to = measure(section);
      if (!still) weeksBox.style.minHeight = `${weeksBox.offsetHeight}px`; // keeps room to scroll while the week grows
      if (follow) section.scrollIntoView({ block: section.offsetHeight > innerHeight ? "start" : "nearest", behavior: still ? "auto" : "smooth" });
      if (still) return;
      section.querySelector(".week-toggle .icon").animate({ transform: ["rotate(-90deg)", "rotate(0deg)"] }, SLIDE);
      slide(section, from, to, true).then(() => {
        section.classList.remove("sliding");
        if (section.isConnected) weeksBox.style.minHeight = "";
      }, () => {});
    };

    // Folds the week on screen, then swaps in its one-row version.
    const fold = (w) => {
      const section = weekAt(w);
      const finish = () => {
        if (!section.isConnected) return; // something else redrew the page meanwhile
        const focused = section.contains(document.activeElement);
        section.outerHTML = weekHtml(program(), w);
        if (focused) weekAt(w).querySelector(".week-toggle").focus({ preventScroll: true });
      };
      if (calm()) return finish();
      const from = measure(section);
      section.getAnimations({ subtree: true }).forEach((animation) => animation.cancel());
      section.classList.add("compact", "folded");
      const to = measure(section);
      section.classList.remove("compact", "folded");
      section.querySelector(".week-toggle").setAttribute("aria-expanded", "false");
      section.querySelectorAll(":scope > .days-scroll, :scope > .editor").forEach((el) => { el.inert = true; });
      slide(section, from, to, false).then(finish, () => {});
    };

    const setNameError = (message) => {
      $("buildError").textContent = message;
      message ? $("buildName").setAttribute("aria-invalid", "true") : $("buildName").removeAttribute("aria-invalid");
    };
    // The build's name, its template, and what saving will do.
    const drawBuild = () => {
      const from = find(getStarters(), templateId);
      if (!from) templateId = null; // deleted in another tab
      if ($("buildName").value !== build.name) $("buildName").value = build.name;
      const options = `<option value="">${from ? "Start a blank program" : "Pick a template"}</option>${getStarters().map((t) => `<option value="${t.id}">${esc(t.name)}</option>`).join("")}`;
      if ($("loadTemplate").dataset.html !== options) { $("loadTemplate").innerHTML = options; $("loadTemplate").dataset.html = options; }
      $("loadTemplate").value = templateId ?? "";
      $("buildNote").textContent = !from ? "" : sameName(from.name, build.name) ? "Saving updates this template. Change the name to save a new one." : `Saving makes a new template. ${from.name} stays as it is.`;
      $("deleteTemplate").hidden = !from;
      $("addWeek").hidden = build.weeks >= MAX_WEEKS;
    };

    function render() {
      draw();
      changed?.();
    }
    // Remembers how far each column of the open day is scrolled and which session shows. The function it returns puts them back after a redraw.
    function columnScroll() {
      const columns = () => [...($("dayEditor")?.querySelectorAll(".col-body") ?? [])];
      const day = $("dayEditor")?.dataset.i;
      const tops = columns().map((el) => el.scrollTop);
      const session = () => [...($("dayEditor")?.querySelectorAll(".session") ?? [])];
      const shown = session().find((el) => !el.hidden)?.dataset.id;
      return () => {
        const [training] = columns();
        if (training) syncTabs(training, session().find((el) => el.dataset.id === shown));
        if ($("dayEditor")?.dataset.i === day) columns().forEach((el, n) => { el.scrollTop = tops[n] ?? 0; });
      };
    }
    function draw() {
      if (fixed && !findClient(client.id)) return; // deleted in another tab; the profile page moves on
      const p = program();
      weeksBox.style.minHeight = "";
      const rescroll = columnScroll();
      const editing = dirty ? $("dayEditor") : null; // unsaved edits stay on screen, exactly as typed
      if (openDay !== null && openDay >= p.days.length) openDay = null;
      $("undo").disabled = !undoStack.length;
      if (!fixed) drawBuild();
      renderCard(p);
      const earlier = earlierWeeks(p);
      weeksBox.innerHTML = (earlier ? `<button class="link earlier" type="button" data-earlier aria-expanded="${showEarlier}">${showEarlier ? "Hide" : "Show"} earlier weeks</button>` : "")
        + Array.from({ length: weeksIn(p) }, (_, w) => {
        // The week being edited is never hidden.
        if (w < earlier && !showEarlier && !(openDay !== null && Math.floor(openDay / 7) === w)) return "";
        return weekHtml(p, w);
      }).join("");
      if (openDay === null) dirty = false; // the day is gone, for example shortened in another tab
      else if (editing) $("dayEditor").replaceWith(editing);
      else {
        draftDay = p.days[openDay];
        baseline = fingerprint();
      }
      rescroll();
      syncAdd();
    }
    // Only the current week starts open. A build, or a program that hasn't started, opens on week 1.
    const resetView = () => {
      const p = program();
      openDay = null;
      mode = null;
      showEarlier = false;
      const weeks = Array.from({ length: weeksIn(p) }, (_, w) => w);
      const first = weeks.find((w) => isCurrent(p, w)) ?? (!p.start || p.start > today() ? 0 : null);
      closed = new Set(locked() ? [] : weeks.filter((w) => w !== first)); // a past program shows all its results
    };

    /* ----- Day editor ----- */

    // Days up to today open on their results, later ones on the plan. A program being built only has a plan,
    // and a past program only has results.
    const shownMode = (p, i) => (!fixed || dateIn(p, i) > today() ? "plan" : locked() ? "results" : mode ?? "results");
    const editorHtml = (p, i, day = p.days[i]) => {
      const date = dateIn(p, i);
      const showing = shownMode(p, i);
      const off = !fixed ? {} : { results: date > today() && "No results yet", plan: locked() && "This program has ended" };
      const option = (id, label) => `<span class="option"><button type="button" data-do="${id}" aria-pressed="${id === showing}"${off[id] ? ` aria-disabled="true" aria-describedby="why-${id}"` : ""}>${label}</button>${off[id] ? `<span class="tip" role="tooltip" id="why-${id}">${off[id]}</span>` : ""}</span>`;
      const button = (act, label, usable = true) => `<button class="link" type="button" data-do="${act}"${usable ? "" : " disabled"}>${esc(label)}</button>`;
      return `<section class="editor" id="dayEditor" data-i="${i}" data-rest="${!!day?.rest}" tabindex="-1" aria-label="${dayName(p, i, SHORT_DAY)}">
        <header><div class="editor-title"><h3>${dayName(p, i, LONG_DAY)}</h3>${fixed ? `<div class="segments small" role="group" aria-label="Show">${option("results", "Results")}${option("plan", "Edit plan")}</div>` : ""}</div>
          <div class="editor-actions">
            ${locked() ? "" : `${button("copy", "Copy day", !!day)}${clipboard ? button("paste", `Paste ${clipboard.name}`) : ""}
            ${day?.rest ? button("unrest", "Remove rest day") : button("rest", "Mark as rest day")}${button("clear", "Clear day", !!day)}`}
            <button class="icon-btn" type="button" data-do="close" aria-label="Close day editor">${icon("close")}</button>
          </div></header>
        ${showing === "results" ? reviewHtml(p, day, date) : `${fixed && isPast(p, i) ? `<p class="hint past-note">Changing a past day doesn't change what ${esc(firstName(client))} logged.</p>` : ""}${formHtml(day)}
          <footer class="editor-foot"><span class="draft-state" role="status"></span><button class="btn quiet" type="button" data-do="cancel">Cancel</button><button class="btn" type="button" data-do="save" disabled>Save changes</button></footer>`}
      </section>`;
    };

    // Copies one section to other days.
    const copyIcon = (key) => `<button class="icon-btn copy-section" type="button" data-do="copy-${key}" aria-label="Copy ${SECTIONS[key].name} to other days" title="Copy ${SECTIONS[key].name} to other days">${icon("copy")}</button>`;
    const formHtml = (day) => {
      const title = (key, pillar, symbol, more = "") => `<div class="sec-head"><h4 class="p-${pillar}">${icon(symbol)}${SECTIONS[key].title}</h4>${copyIcon(key)}${more}</div>`;
      const sessions = day?.sessions.length ? day.sessions : [null];
      const macros = `<span class="hint" data-macros>${day?.meals ? macroText(mealTotals(day.meals.items)) : ""}</span>`;
      const column = (name, head, body) => `<section class="col ${name} p-${name}">${head}<div class="col-body">${body}</div></section>`;
      return `<div class="editor-cols form">
        ${column("training", title("sessions", "training", "train"), `${day?.rest ? '<p class="hint">Rest day. Adding an exercise turns it into a training day.</p>' : ""}
          <div class="session-tabs" role="group" aria-label="Sessions"></div>
          <div class="sessions">${sessions.map((w) => sessionHtml(w)).join("")}</div>`)}
        ${column("nutrition", title("meals", "nutrition", "eat", macros), rowList("meals", day?.meals?.items ?? []))}
        ${column("tasks", title("tasks", "tasks", "tasks"), rowList("tasks", day?.tasks?.tasks ?? []))}
      </div><p class="error" role="alert"></p>`;
    };

    const reviewHtml = (p, day, date) => {
      const score = scoreDay(client, date, p);
      const now = date === today();
      if (!day) return `<p class="hint">Nothing ${now ? "is planned for today" : "was planned"}.</p>`;
      if (!score) return '<p class="hint">No results for this day. It was planned after the date had passed.</p>';
      const mood = moodOn(client, date, score);
      const note = noteOn(client, date, score);
      return `<div class="feedback"><strong class="overall">${score.overall ?? 0}%${now ? "<small>so far</small>" : ""}</strong><span class="mood-cell">${face(mood)}${mood.label}</span><p>${note ? `"${esc(note)}"` : `<span class="hint">${now ? "No note yet." : "No note from the client."}</span>`}</p></div>
        ${resultsHtml(client, day, date, Math.floor(daysBetween(p.start, date) / 7) + 1, score, locked() ? undefined : (pillar) => copyIcon({ training: "sessions", nutrition: "meals", tasks: "tasks" }[pillar]))}`;
    };

    /* The form is the draft. Nothing reaches the program until Save. */

    const isForm = () => !!$("dayEditor")?.querySelector(".editor-foot");

    // Everything the editor would save, as text, so an edit that is typed back no longer counts as a change.
    const fingerprint = () => {
      if (!isForm()) return "";
      const box = $("dayEditor");
      const rows = ["meals", "tasks"].map((kind) => [...box.querySelectorAll(`[data-rows="${kind}"] > .item-row`)].filter((el) => readRow(el, kind))
        .map((el) => [el.dataset.id, ...[...el.querySelectorAll("[data-f]")].map((input) => (input.validity.badInput ? "?" : input.value.trim()))]));
      const all = [...box.querySelectorAll(".session")].map((el) => [el.querySelector("[data-name]").value.trim(), sessionPrint(el)]);
      // A session without exercises only counts once it has been given a name next to another one.
      const sessions = all.filter(([name, blocks]) => blocks.length || (name && all.length > 1));
      return JSON.stringify([!sessions.length && box.dataset.rest === "true", sessions, rows]);
    };

    // The sessions in the form.
    const readSessions = (box) => {
      const boxes = [...box.querySelectorAll(".session")];
      const sessions = [];
      let problem = null;
      boxes.forEach((el, n) => {
        const { exercises, groups, error } = readSession(el);
        const input = el.querySelector("[data-name]");
        const name = input.value.trim();
        problem ??= error;
        if (exercises.length) return sessions.push({ id: el.dataset.id, name: name || `Session ${n + 1}`, exercises, groups });
        if (error || !name || boxes.length === 1) return;
        input.setAttribute("aria-invalid", "true");
        problem ??= `Add an exercise to ${name}, or delete that session.`;
      });
      return { sessions, error: problem };
    };
    // Reads the form into a day. Returns null, with the problem shown, if something needs fixing.
    const readDraft = () => {
      if (!isForm()) return { day: clone(program().days[openDay]) };
      const box = $("dayEditor");
      const training = readSessions(box);
      const [meals, tasks] = ["meals", "tasks"].map((kind) => readRows(box, kind));
      const error = training.error ?? meals.error ?? tasks.error;
      box.querySelector(".error").textContent = error ?? "";
      if (error) {
        const wrong = box.querySelector("[aria-invalid]");
        const session = wrong.closest(".session");
        if (session) syncTabs(session.closest(".col-body"), session); // it may be on another tab
        wrong.focus();
        return null;
      }
      const day = {
        rest: !training.sessions.length && box.dataset.rest === "true",
        sessions: training.sessions,
        meals: meals.items.length ? { id: draftDay?.meals?.id ?? newId(), name: draftDay?.meals?.name ?? "Meals", items: meals.items } : null,
        tasks: tasks.items.length ? { id: draftDay?.tasks?.id ?? newId(), name: draftDay?.tasks?.name ?? "Tasks", tasks: tasks.items } : null
      };
      return { day: isBlank(day) ? null : day };
    };

    const draftChanged = () => {
      const box = $("dayEditor");
      dirty = fingerprint() !== baseline;
      box.querySelector('[data-do="save"]').disabled = !dirty;
      const state = box.querySelector(".draft-state");
      state.classList.remove("saved");
      state.textContent = dirty ? "Unsaved changes" : "";

      const meals = readRows(box, "meals", false).items;
      box.querySelector("[data-macros]").textContent = meals.length ? macroText(mealTotals(meals)) : "";
      // Once a mistake has been pointed out, clear it as soon as it's fixed.
      if (box.querySelector(".error").textContent) box.querySelector(".error").textContent = [readSessions(box), ...["meals", "tasks"].map((kind) => readRows(box, kind))].map((r) => r.error).find(Boolean) ?? "";
    };

    // Redraws the form around a changed draft, such as a pasted day, without saving it.
    const drawDraft = (day) => {
      if (!isForm()) {
        // It was showing results. Switch to the form first, so there is something to compare with.
        mode = "plan";
        render();
      }
      draftDay = isBlank(day) ? null : day;
      const rescroll = columnScroll();
      $("dayEditor").outerHTML = editorHtml(program(), openDay, draftDay);
      rescroll();
      // An emptied past day has no results to show, so the form is always what gets drawn here.
      draftChanged();
      $("dayEditor").focus({ preventScroll: true });
    };

    const saveDraft = () => {
      const draft = readDraft();
      if (!draft || !commit((p) => { p.days[openDay] = draft.day; })) return;
      dirty = false;
      mode = "plan";
      render();
      const state = $("dayEditor").querySelector(".draft-state");
      state.innerHTML = `${icon("check")}Saved`;
      state.classList.add("saved");
      $("dayEditor").focus({ preventScroll: true });
    };

    // Runs go right away, or after the coach agrees to lose what isn't saved.
    const guard = (go) => {
      if (!dirty) return go();
      openSheet({
        title: "Discard unsaved changes?", submit: "Discard changes", cancel: "Keep editing", small: true,
        body: `<p>Your edits to ${dayName(program(), openDay, LONG_DAY)} haven't been saved.</p>`,
        onSubmit: () => {
          dirty = false;
          queueMicrotask(() => { render(); go(); }); // once this dialog has closed
        }
      });
    };
    // Leaving the page or loading something else can also lose a build that was never saved.
    const leave = (go) => {
      if (!unsaved()) return guard(go);
      const name = build.name.trim();
      openSheet({
        title: "Discard unsaved changes?", submit: "Discard changes", cancel: "Keep editing", small: true,
        body: `<p>${name ? esc(name) : "This program"} hasn't been saved as a template or assigned since your last change.</p>`,
        onSubmit: () => { dirty = false; queueMicrotask(() => { markKept(); go(); }); }
      });
    };
    leaveGuard = leave;
    // Links in the app get the same question. A click that opens a new tab doesn't leave the page.
    document.addEventListener("click", (e) => {
      const link = e.target.closest("a[href]");
      if (!(dirty || unsaved()) || !link || link.getAttribute("href").startsWith("#") || e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
      e.preventDefault();
      leave(() => { location.href = link.href; });
    });
    // Closing the tab, reloading and the back button only allow the browser's own warning.
    window.addEventListener("beforeunload", (e) => { if (dirty || unsaved()) e.preventDefault(); });

    wireRows(weeksBox, draftChanged);
    // A field at the very edge of a column moves in a little, so its whole focus outline shows.
    weeksBox.addEventListener("focusin", (e) => {
      const column = e.target.closest(".col-body");
      if (!column || !e.target.matches(":focus-visible")) return;
      const [field, edge] = [e.target, column].map((el) => el.getBoundingClientRect());
      column.scrollTop += Math.min(0, field.top - 8 - edge.top) || Math.max(0, field.bottom + 8 - edge.bottom);
    });


    const showDay = (i) => {
      openDay = i;
      mode = null;
      render();
      if (i === null) return;
      focusDay(i);
      $("dayEditor").scrollIntoView({ block: "nearest", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    };
    const closeEditor = () => guard(() => { const i = openDay; showDay(null); focusDay(i); });

    const editorAction = (act) => {
      const i = openDay;
      if (act === "close") return closeEditor();
      if (act === "copy") return copyDay(i);
      if (act.startsWith("copy-")) return copySection(act.slice(5));
      if (act === "paste") return apply(i, clipboard);
      if (act === "rest") return apply(i, { kind: "rest" });
      if (act === "clear") return drawDraft(null);
      if (act === "unrest") {
        const draft = readDraft();
        if (draft) drawDraft({ ...draft.day, rest: false });
        return;
      }
      if (act === "save") return saveDraft();
      if (act === "cancel") {
        if (!dirty) return closeEditor();
        dirty = false;
        render();
        return $("dayEditor").focus({ preventScroll: true });
      }
      if (act === shownMode(program(), i) || $("dayEditor").querySelector(`[data-do="${act}"]`).ariaDisabled) return;
      guard(() => { mode = act; render(); $("dayEditor").querySelector(`[data-do="${act}"]`).focus({ preventScroll: true }); });
    };

    /* ----- Copying one section to other days ----- */

    function copySection(key) {
      const { name, title, has, join, joins } = SECTIONS[key];
      const from = openDay;
      const draft = dirty ? readDraft() : { day: program().days[from] };
      if (!draft) return;
      const source = clone(draft.day?.[key]);
      if (!has(draft.day)) return toast(`This day has no ${name} to copy.`);
      const p = program();
      const chosen = new Set();
      let replace = false;
      const cellOf = (i) => {
        const full = has(p.days[i]);
        return `<button type="button" data-pick-day="${i}" aria-pressed="false"${i === from || (p.start && dateIn(p, i) > endOf(p)) ? " disabled" : ""} class="${isPast(p, i) ? "past" : ""}${dateIn(p, i) === today() ? " now" : ""}" aria-label="${dayName(p, i, SHORT_DAY)}${i === from ? ", the day you're copying" : full ? `, has ${name}` : ""}">${p.start ? toDate(dateIn(p, i)).getDate() : weekday(i, "narrow")}${full ? "<i></i>" : ""}</button>`;
      };
      openSheet({
        title: `Copy ${name}`, submit: "Pick days", cancel: "Cancel",
        body: `<p><b>${esc(key === "sessions" ? source.map((w) => w.name).join(", ") : plural((source.items ?? source.tasks).length, key === "meals" ? "meal" : "task"))}</b> from ${dayName(p, from, LONG_DAY)}. Only the ${name} ${key === "sessions" ? "is" : "are"} copied. Everything else on those days stays.</p>
          <div class="pick-days p-${{ sessions: "training", meals: "nutrition", tasks: "tasks" }[key]}" role="group" aria-label="Days to copy to">
            <div class="pick-week" aria-hidden="true"><span></span>${Array.from({ length: 7 }, (_, d) => `<span>${weekday(d, "short")}</span>`).join("")}</div>
            ${Array.from({ length: weeksIn(p) }, (_, w) => `<div class="pick-week" data-pick-week="${w}"><span>Week ${w + 1}${p.start ? `<small>${shortDate(dateIn(p, w * 7))}</small>` : ""}</span>${Array.from({ length: 7 }, (_, d) => cellOf(w * 7 + d)).join("")}</div>`).join("")}</div>
          <p class="hint"><i class="has-dot"></i> already has ${key === "sessions" ? "a workout" : name}</p>
          <div><div class="segments" role="group" aria-label="What to do with ${name} already there"><button type="button" data-mode="add" aria-pressed="true">Add to</button><button type="button" data-mode="replace" aria-pressed="false">Replace</button></div><p class="hint" data-says role="status"></p></div>`,
        setup: (form) => {
          const button = form.querySelector('[type="submit"]');
          const say = () => {
            button.disabled = !chosen.size;
            button.textContent = chosen.size ? `${replace ? "Replace on" : "Copy to"} ${plural(chosen.size, "day")}` : "Pick days";
            const full = [...chosen].filter((i) => has(p.days[i])).length;
            form.querySelector("[data-says]").textContent = `${chosen.size ? `${plural(chosen.size, "day")} picked. ` : "Pick one or more days. "}${replace ? `Replaces the ${name} there${full ? `, on ${plural(full, "day")}` : ""}.` : joins}`;
          };
          form.addEventListener("click", (e) => {
            const cell = e.target.closest("[data-pick-day]");
            const mode = e.target.closest("[data-mode]");
            if (cell) {
              const i = Number(cell.dataset.pickDay);
              if (!chosen.delete(i)) chosen.add(i);
              cell.setAttribute("aria-pressed", chosen.has(i));
              form.querySelector("footer .error").textContent = "";
            }
            if (mode) {
              replace = mode.dataset.mode === "replace";
              pressOnly(mode.parentElement, mode);
            }
            if (cell || mode) say();
          });
          say();
          // render() may have redrawn the button that opened this
          form.closest("dialog").addEventListener("close", () => $("dayEditor")?.querySelector(`[data-do="copy-${key}"]`)?.focus({ preventScroll: true }));
          requestAnimationFrame(() => {
            const box = form.querySelector(".pick-days");
            const week = form.querySelector(`[data-pick-week="${Math.floor(from / 7)}"]`);
            box.scrollTop = week.offsetTop - box.firstElementChild.offsetHeight - 6;
          });
        },
        onSubmit: () => {
          const days = [...chosen].sort((a, b) => a - b);
          // Weekdays are enough within one week. Across weeks they need more, and a long list is just counted.
          const sameWeek = Math.floor(days[0] / 7) === Math.floor(days.at(-1) / 7);
          const where = sameWeek ? days.map((i) => weekday(i, "short")).join(", ") : days.length > 4 ? plural(days.length, "day") : days.map((i) => dayName(p, i, SHORT_DAY).replace(",", "")).join(", ");
          const steps = undoStack.length;
          const ok = commit((next) => days.forEach((i) => {
            const day = next.days[i] ?? emptyDay();
            day[key] = !replace && has(day) ? join(day[key], clone(source)) : clone(source);
            if (key === "sessions") day.rest = false;
            next.days[i] = day;
          }), `${replace ? "Replaced on" : "Copied to"} ${where}`);
          if (!ok) return FULL;
          if (undoStack.length === steps) toast(`Nothing to change. ${days.length === 1 ? "That day" : "Those days"} already had ${key === "sessions" ? "this workout" : `these ${name}`}.`);
        }
      });
    }

    /* ----- Program details ----- */

    $("undo").addEventListener("click", undo);
    const FULL = "Couldn't save. This browser's storage is full or blocked.";
    const weekOptions = (weeks = 8) => [...new Set([4, 8, 12, weeks])].sort((a, b) => a - b).map((n) => `<option value="${n}"${n === weeks ? " selected" : ""}>${plural(n, "week")}</option>`).join("");
    const nameField = (id, value = "", label = "Name") => `<div class="field"><label for="${id}">${label}</label><input id="${id}" type="text" maxlength="40" autocomplete="off" value="${esc(value)}"></div>`;
    const startField = (id, value = addDays(monday(), 7)) => `<div class="field"><label for="${id}">Start date</label><input id="${id}" type="date" min="2020-01-01" max="2099-12-31" value="${value}"><p class="hint" data-skips></p></div>`;
    const badDate = (input) => (!input.value || !input.validity.valid ? invalid(input, "Pick a start date.") : "");
    // Says which days are left out when a program starts mid-week.
    const watchStart = (id) => $(id).addEventListener("input", (e) => {
      const skip = e.target.value && e.target.validity.valid ? daysBetween(mondayOf(e.target.value), e.target.value) : 0;
      e.target.parentElement.querySelector("[data-skips]").textContent = skip ? `Weeks run Monday to Sunday, so week 1 starts on ${weekday(skip, "long")} and skips ${skip === 1 ? "Monday" : `Monday to ${weekday(skip - 1, "long")}`}.` : "";
    });

    if (fixed) wireClientProgram();
    else wireBuild();

    function wireClientProgram() {
      $("editDetails").addEventListener("click", () => guard(() => {
        const old = program();
        const { id, name: oldName, weeks: oldWeeks, days } = old;
        const oldStart = dayOne(old);
        openSheet({
          title: "Program details", submit: "Save details", small: true,
          body: `${nameField("edName", oldName, "Program name")}${startField("edStart", oldStart)}
            <div class="field"><label for="edWeeks">Length</label><select id="edWeeks">${weekOptions(oldWeeks)}</select></div>`,
          onSubmit: () => {
            const name = $("edName").value.trim();
            const weeks = Number($("edWeeks").value);
            if (!name) return invalid($("edName"), "Name the program.");
            const wrong = badDate($("edStart"));
            if (wrong) return wrong;
            const from = $("edStart").value;
            const moved = from !== oldStart;
            const lost = days.slice(weeks * 7).filter(Boolean).length;
            // It can't run into another program, but the one before it may end earlier or later when this one hasn't started.
            const others = getPrograms(client).filter((p) => p.id !== id);
            const start = moved ? addDays(old.start, daysBetween(oldStart, from)) : old.start;
            const until = !moved && old.end ? endOf({ ...old, weeks }) : addDays(start, weeks * 7 - 1);
            const before = others.findLast((p) => dayOne(p) < from);
            const clash = others.find((p) => dayOne(p) >= from && dayOne(p) <= until) ?? (before && endOf(before) >= from && (from <= today() || statusOf(before) === "Past") ? before : null);
            if (clash) return invalid(moved ? $("edStart") : $("edWeeks"), `That overlaps ${clash.name}, ${rangeOf(clash)}.`);
            const refit = before && moved && (endOf(before) >= from || (oldStart > today() && before.end === addDays(oldStart, -1))) ? endBefore(before, from) : null;
            if (moved || lost) freezeWeek(client);
            for (let w = oldWeeks; w < weeks; w++) closed.add(w); // added weeks start folded
            viewed = id; // stays on the page, also when its new dates make it an upcoming one
            const saved = commit((p) => {
              p.name = name;
              if (moved) { // everything shifts by the same number of days
                p.start = addDays(p.start, daysBetween(oldStart, from));
                if (p.first) p.first = from;
                delete p.end;
              }
              if (weeks !== oldWeeks) {
                p.weeks = weeks;
                p.days = Array.from({ length: weeks * 7 }, (_, i) => p.days[i] ?? null);
              }
            }, lost ? `Shortened to ${plural(weeks, "week")}. ${plural(lost, "planned day")} removed` : refit ? `Details saved. ${before.name} now ends on ${shortDate(endOf(refit))}` : "Details saved");
            if (!saved || (refit && !savePrograms(client, getPrograms(client).map((p) => (p.id === refit.id ? refit : p))))) return FULL;
            if (moved) { resetView(); render(); }
          }
        });
      }));

      // Swaps the whole list, for changes that involve more than the program on the page.
      const changeList = (next, show, message) => {
        const step = { list: getPrograms(client), viewed };
        if (!next()) return FULL;
        undoStack.push(step);
        view(show());
        toast(message, undo);
      };
      // from: a program to copy, or nothing to pick one in the form.
      const newProgram = (from) => guard(() => {
        const starters = [...(from ? [{ ...from, id: "copy" }] : []), ...getStarters()];
        const last = getPrograms(client).at(-1);
        openSheet({
          title: from ? `Duplicate ${from.name}` : `New program for ${firstName(client)}`, submit: "Create program",
          body: `<div class="field"><label for="npFrom">Start from</label><select id="npFrom"><option value="">Blank program</option>${starters.map((s) => `<option value="${s.id}"${s.id === "copy" ? " selected" : ""}>${esc(s.name)} (${plural(s.weeks, "week")})</option>`).join("")}</select></div>
            ${nameField("npName", from?.name)}
            <div class="two"><div class="field"><label for="npWeeks">Length</label><select id="npWeeks">${weekOptions(from?.weeks)}</select></div>${startField("npStart", statusOf(last) === "Upcoming" ? addDays(mondayOf(endOf(last)), 7) : undefined)}</div>`,
          setup: () => {
            watchStart("npStart");
            $("npFrom").addEventListener("change", (e) => {
              const chosen = find(starters, e.target.value);
              if (chosen) { $("npName").value = chosen.name; $("npWeeks").innerHTML = weekOptions(chosen.weeks); }
            });
          },
          onSubmit: () => {
            const name = $("npName").value.trim();
            const weeks = Number($("npWeeks").value);
            if (!name) return invalid($("npName"), "Name the program.");
            const wrong = badDate($("npStart"));
            if (wrong) return wrong;
            const start = $("npStart").value;
            const template = find(starters, $("npFrom").value);
            const plan = { name, weeks, days: template ? fitDays(template.days, weeks) : Array(weeks * 7).fill(null) };
            let id;
            return askToFit(client, name, weeks, $("npStart"), () => {
              const problem = changeList(() => (id = addProgram(client, plan, start)), () => id, `${name} created for ${firstName(client)}`);
              if (!problem) queueMicrotask(() => $("programList").querySelector('[aria-pressed="true"]').focus({ preventScroll: true })); // once the form has closed
              return problem;
            });
          }
        });
      });
      $("duplicateProgram").addEventListener("click", () => newProgram(program()));
      // Only a program that hasn't started can go, so there are never results to lose.
      $("removeProgram").addEventListener("click", () => guard(() => {
        const gone = program();
        const rest = getPrograms(client).filter((p) => p.id !== gone.id);
        const before = rest.findLast((p) => dayOne(p) < dayOne(gone));
        const longer = before?.end === addDays(dayOne(gone), -1) && statusOf(before) !== "Past" ? endBefore(before, rest.find((p) => dayOne(p) > dayOne(gone)) && dayOne(rest.find((p) => dayOne(p) > dayOne(gone)))) : null;
        changeList(() => savePrograms(client, rest.map((p) => (p.id === longer?.id ? longer : p))), () => null, `${gone.name} removed.${longer ? ` ${longer.name} runs to ${shortDate(endOf(longer))} again.` : ""}`);
        $("programList").querySelector('[aria-pressed="true"]').focus({ preventScroll: true });
      }));
      const view = (id) => {
        viewed = id;
        setBrush(null);
        resetView();
        render();
      };
      $("programList").addEventListener("click", (e) => {
        const { program: id } = e.target.closest("[data-program]")?.dataset ?? {};
        if (id) return guard(() => { view(id); $("programList").querySelector(`[data-program="${id}"]`).focus({ preventScroll: true }); });
        if (!e.target.closest("[data-past]")) return;
        const past = getPrograms(client).filter((p) => statusOf(p) === "Past");
        const inside = locked() && past.length < getPrograms(client).length;
        const toggle = () => {
          showPast = inside ? false : !showPast;
          if (inside) view(null); // folding the list away also leaves the past program that was open
          else drawList(program());
          $("programList").querySelector("[data-past]").focus({ preventScroll: true });
        };
        guard(toggle);
      });

      $("newProgram").addEventListener("click", () => newProgram());
      // Saves the program on the page.
      $("saveTemplate").addEventListener("click", () => guard(() => openSheet({
        title: "Save as template", submit: "Save template", small: true,
        body: `<p class="hint">Saves a copy without the client or dates, to assign to others or pick in an invite.</p>${nameField("stName", program().name)}`,
        onSubmit: () => {
          const name = $("stName").value.trim();
          if (!name) return invalid($("stName"), "Name the template.");
          if (templateNameTaken(name)) return invalid($("stName"), "Another template already has that name.");
          const { weeks, days } = program();
          if (!putTemplate({ id: newId(), name, weeks, days })) return FULL;
          toast(`${name} saved. Load it under Programming.`);
        }
      })));
    }

    function wireBuild() {
      $("buildName").addEventListener("input", (e) => {
        build.name = e.target.value;
        setNameError("");
        drawBuild();
      });
      $("loadTemplate").addEventListener("change", (e) => {
        const { value } = e.target;
        e.target.value = templateId ?? "";
        leave(() => start(find(getStarters(), value)));
      });
      // Both actions need a name. Returns "" when it's missing or unusable, with the reason shown under the field.
      const nameOr = (problem) => {
        const name = build.name.trim();
        const wrong = name ? problem?.(name) : "Name the program first.";
        if (!wrong) return name;
        setNameError(wrong);
        $("buildName").focus();
        return "";
      };

      $("saveTemplate").addEventListener("click", () => guard(() => {
        const from = find(getStarters(), templateId);
        const update = from && sameName(from.name, build.name);
        const name = nameOr((n) => !update && templateNameTaken(n) && "Another template already has that name.");
        if (!name) return;
        const template = { id: update ? from.id : newId(), name, weeks: build.weeks, days: clone(build.days) };
        if (!putTemplate(template)) return;
        templateId = template.id;
        markKept();
        render();
        if (update) toast(`${name} updated`, () => { putTemplate(from); if (templateId === from.id) kept = JSON.stringify([from.name, from.days]); render(); });
        else toast(`${name} saved as a template`);
      }));

      $("deleteTemplate").addEventListener("click", () => leave(() => {
        const template = find(getStarters(), templateId);
        if (!template || !dropTemplate(template.id)) return render();
        start(null);
        toast(`${template.name} deleted`, () => leave(() => { putTemplate(template); start(template); }));
      }));

      $("addWeek").addEventListener("click", () => {
        const w = build.weeks;
        closed.delete(w);
        commit((p) => { p.weeks += 1; p.days.push(...Array(7).fill(null)); });
        focusDay(w * 7);
        weekAt(w).scrollIntoView({ block: "nearest", behavior: calm() ? "auto" : "smooth" });
      });

      $("assign").addEventListener("click", () => guard(() => {
        const name = nameOr();
        if (!name) return;
        const people = activeClients();
        let kind = people.length ? "old" : "new";
        openSheet({
          title: `Assign ${name}`, submit: "Assign", small: true,
          body: `<div class="segments" id="asKind" role="group" aria-label="Who gets this program"><button type="button" data-kind="old"${people.length ? "" : " disabled"}>Existing client</button><button type="button" data-kind="new">New client</button></div>
            <div data-for="old"><div class="field"><label for="asClient">Client</label><select id="asClient"><option value="">Pick a client</option>${people.map((c) => `<option value="${c.id}">${esc(c.name)}</option>`).join("")}</select><p class="hint" id="asReplaces"></p></div></div>
            <div data-for="new">${personHtml}</div>
            ${startField("asStart")}
            <p class="hint" data-for="old">The client gets a copy. Edit it later from the Program tab on their profile.</p>
            <div data-for="new"><p class="hint">This adds an invite with the program attached.</p>${NOT_SENT}</div>`,
          setup: (form) => {
            const draw = () => {
              form.querySelectorAll("[data-for]").forEach((el) => { el.hidden = el.dataset.for !== kind; });
              pressOnly($("asKind"), $("asKind").querySelector(`[data-kind="${kind}"]`));
              form.querySelector('[type="submit"]').textContent = kind === "old" ? "Assign" : "Create invite";
              form.querySelector("footer .error").textContent = "";
            };
            $("asKind").addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) { kind = b.dataset.kind; draw(); } });
            $("asClient").addEventListener("change", (e) => {
              const c = findClient(e.target.value);
              const now = c && getPrograms(c).findLast((p) => statusOf(p) !== "Past");
              $("asReplaces").textContent = now ? `${firstName(c)} has ${now.name} until ${shortDate(endOf(now))}. If the dates overlap, you'll be asked first.` : "";
            });
            watchStart("asStart");
            draw();
          },
          onSubmit: () => {
            const target = findClient($("asClient").value);
            const wrong = (kind === "new" ? personError() : target ? "" : invalid($("asClient"), "Pick a client.")) || badDate($("asStart"));
            if (wrong) return wrong;
            const from = $("asStart").value;
            const plan = { ...clone(build), name };
            if (kind === "new") {
              const person = { ...readPerson(), program: name, start: from, plan };
              if (!addInvite(person)) return FULL;
              toast(`Invite for ${person.name} created with ${name}`);
            } else {
              return askToFit(target, name, plan.weeks, $("asStart"), () => {
                const before = getPrograms(target);
                if (!addProgram(target, plan, from)) return FULL;
                markKept();
                toast(`${name} assigned to ${firstName(target)}`, () => savePrograms(target, before));
              });
            }
            markKept();
          }
        });
      }));
    }

    /* ----- Library: search, filter, preview, then drag or add to a day ----- */

    const tools = templateTools((kind, renamed) => {
      if (renamed) picked[kind] = picked[kind].map(renamed);
      renderLibrary();
    });
    const picked = { workouts: [], meals: [], tasks: [] }; // filter chips that are on, per tab
    let expanded = null; // id of the item showing its details
    let menuFor = null;  // id of the item whose "..." menu is open
    const words = () => $("libSearch").value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const matches = (t, terms) => { const text = searchText(t); return terms.every((word) => text.includes(word)); };

    const addHtml = () => (openDay === null ? "Add to a day" : `Add to selected day <small>${dayName(program(), openDay, SHORT_DAY)}</small>`);
    // The button in an open preview names the selected day, so it follows the calendar.
    const syncAdd = () => { const button = $("sideList").querySelector("[data-place]"); if (button) button.innerHTML = addHtml(); };

    function renderLibrary() {
      const library = getLibrary();
      const kind = find(KINDS, tab);
      const terms = words();
      const groups = tagGroups(tab);
      const on = picked[tab] = picked[tab].filter((tag) => groups.flat().includes(tag)); // drops deleted tags
      const favorites = getFavorites();
      const use = getUse();
      $("sideTabs").innerHTML = KINDS.map((k) => `<button type="button" data-tab="${k.id}" aria-pressed="${k.id === tab}" class="p-${k.pillar}">${icon(k.symbol)}${k.label}<span>${library[k.id].filter((t) => matches(t, terms)).length}</span></button>`).join("");
      $("libChips").innerHTML = groups.map((group) => (group.length ? `<div class="chips">${group.map((tag) => `<button class="chip" type="button" data-tag="${esc(tag)}" aria-pressed="${on.includes(tag)}">${esc(tag)}</button>`).join("")}</div>` : "")).join("") + '<button class="link" type="button" data-manage>Manage tags</button>';
      $("newTemplate").textContent = `New ${kind.one}`;

      const byName = (a, b) => a.name.localeCompare(b.name, "en", { numeric: true });
      const at = { recent: 1, most: 0 }[$("libSort").value];
      const order = at === undefined ? byName : (a, b) => (use[b.id]?.[at] ?? 0) - (use[a.id]?.[at] ?? 0) || byName(a, b);
      const found = library[tab]
        .filter((t) => matches(t, terms) && groups.every((group) => { const wanted = group.filter((tag) => on.includes(tag)); return !wanted.length || wanted.some((tag) => t.tags.includes(tag)); }))
        .sort(order);

      const row = (type, t, meta, detail) => {
        const open = expanded === t.id;
        const star = favorites.includes(t.id);
        return `<div class="tpl${open ? " open" : ""}${brush?.kind === type && brush.id === t.id ? " picked" : ""}" draggable="true" data-kind="${type}" data-id="${t.id}" data-name="${esc(t.name)}">
          <div class="tpl-row"><button class="tpl-main" type="button" aria-expanded="${open}"><b>${esc(t.name)}</b><small>${esc(meta)}</small></button>
          ${type === "rest" ? "" : `<button class="icon-btn tpl-more" type="button" popovertarget="libMenu" data-more aria-label="More actions for ${esc(t.name)}">${icon("more")}</button>`}
          <button class="icon-btn tpl-add" type="button" data-quick aria-label="Add ${esc(t.name)} to a day" title="Add to the open day">${icon("plus")}</button>
          ${type === "rest" ? "" : `<button class="icon-btn tpl-star" type="button" data-star aria-pressed="${star}" aria-label="Favorite ${esc(t.name)}" title="${star ? "Remove from favorites" : "Add to favorites"}">${icon("star")}</button>`}</div>
          ${open ? `<div class="tpl-detail">${detail}<button class="btn quiet wide" type="button" data-place>${addHtml()}</button></div>` : ""}</div>`;
      };
      const rows = (list) => list.map((t) => row(tab, t, metaOf(tab, t), detailOf(tab, t))).join("");
      const starred = found.filter((t) => favorites.includes(t.id));
      const others = found.filter((t) => !favorites.includes(t.id));
      const rest = tab === "workouts" && !on.length && terms.every((word) => "rest day".includes(word))
        ? row("rest", { id: "rest", name: "Rest day" }, "No training", '<p class="hint">Marks the day as rest and takes its workout away. Meals and tasks stay.</p>') : "";
      $("sideList").innerHTML = (starred.length ? `<h3>Favorites</h3>${rows(starred)}${others.length || rest ? `<h3>All ${kind.label.toLowerCase()}</h3>` : ""}` : "") + rest + rows(others)
        + (found.length || rest ? "" : `<div class="no-match"><p><b>No matches</b></p><div class="actions"><button class="btn quiet" type="button" data-create>Create new</button>${on.length ? '<button class="link" type="button" data-clear>Clear filters</button>' : ""}</div></div>`);
    }
    // The library is always on screen, except on a phone, where the Library button opens it over the page.
    const setDrawer = (open) => {
      $("drawer").classList.toggle("open", open);
      $("drawerToggle").setAttribute("aria-expanded", open);
    };
    $("drawerToggle").addEventListener("click", () => {
      setDrawer(true);
      $("libSearch").focus({ preventScroll: true });
    });
    $("drawerClose").addEventListener("click", () => { setDrawer(false); $("drawerToggle").focus({ preventScroll: true }); });
    $("newTemplate").addEventListener("click", () => tools.edit(tab, null));

    const itemOf = (el) => ({ kind: el.dataset.kind, id: el.dataset.id, name: el.dataset.name });
    $("sideTabs").addEventListener("click", (e) => {
      const button = e.target.closest("button");
      if (!button) return;
      tab = button.dataset.tab;
      changeList();
      $("sideTabs").querySelector(`[data-tab="${tab}"]`).focus();
    });
    const rowOf = (id) => $("sideList").querySelector(`.tpl[data-id="${id}"]`);
    // After a redraw, focus goes back to the same control on the same item.
    const redraw = (id, control) => {
      renderLibrary();
      rowOf(id)?.querySelector(control)?.focus({ preventScroll: true });
    };
    const changeList = () => { renderLibrary(); $("sideList").scrollTop = 0; };
    $("libSearch").addEventListener("input", changeList);
    // Escape clears the search first, before it closes the day or puts away what's being placed.
    $("libSearch").addEventListener("keydown", (e) => {
      if (e.key !== "Escape" || !e.target.value) return;
      e.preventDefault();
      e.stopPropagation();
      e.target.value = "";
      changeList();
    });
    $("libSort").addEventListener("change", changeList);
    $("libChips").addEventListener("click", (e) => {
      if (e.target.closest("[data-manage]")) return tools.manageTags(tab);
      const tag = e.target.closest("button")?.dataset.tag;
      if (!tag) return;
      picked[tab] = picked[tab].includes(tag) ? picked[tab].filter((t) => t !== tag) : [...picked[tab], tag];
      changeList();
      [...$("libChips").querySelectorAll("[data-tag]")].find((el) => el.dataset.tag === tag)?.focus({ preventScroll: true });
    });

    // Adds to the day that is open in the editor. With none open, the next days clicked get the item.
    const addItem = (item, control) => {
      if (openDay === null) {
        setBrush(brush?.kind === item.kind && brush.id === item.id ? null : item);
        rowOf(item.id)?.querySelector(control)?.focus({ preventScroll: true });
      } else apply(openDay, item); // the editor shows it as an unsaved change
      if (narrow.matches && (brush || openDay !== null)) setDrawer(false); // the drawer covers the days on a phone
    };
    $("sideList").addEventListener("click", (e) => {
      if (e.target.closest("[data-create]")) return tools.edit(tab, null, { name: $("libSearch").value.trim().slice(0, 40), tags: picked[tab] });
      if (e.target.closest("[data-clear]")) { picked[tab] = []; changeList(); return $("libSearch").focus({ preventScroll: true }); }
      const el = e.target.closest(".tpl");
      if (!el) return;
      const { id } = el.dataset;
      if (e.target.closest("[data-more]")) { menuFor = id; return; } // the button itself opens the menu
      if (e.target.closest("[data-place], [data-quick]")) return addItem(itemOf(el), e.target.closest("[data-place]") ? "[data-place]" : "[data-quick]");
      if (e.target.closest("[data-star]")) {
        const list = getFavorites();
        save(KEYS.favorites, list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
        return redraw(id, "[data-star]");
      }
      if (!e.target.closest(".tpl-main")) return;
      expanded = expanded === id ? null : id;
      redraw(id, ".tpl-main");
      rowOf(id).scrollIntoView({ block: "nearest" });
    });
    // One menu serves every row. It opens under the button that was pressed, or above it near the bottom.
    $("libMenu").addEventListener("toggle", (e) => {
      const button = rowOf(menuFor)?.querySelector("[data-more]");
      if (e.newState !== "open" || !button) return;
      const box = button.getBoundingClientRect();
      const { offsetHeight, offsetWidth } = $("libMenu");
      $("libMenu").style.top = `${box.bottom + 4 + offsetHeight > innerHeight ? box.top - 4 - offsetHeight : box.bottom + 4}px`;
      $("libMenu").style.left = `${Math.max(8, box.right - offsetWidth)}px`;
    });
    $("sideList").addEventListener("scroll", () => $("libMenu").hidePopover());
    $("libMenu").addEventListener("click", (e) => {
      const tool = e.target.closest("[data-tool]")?.dataset.tool;
      if (!tool) return;
      $("libMenu").hidePopover();
      const template = find(getLibrary()[tab], menuFor);
      if (template) tools[tool](tab, template);
      else renderLibrary(); // deleted in another tab
    });
    $("sideList").addEventListener("dragstart", (e) => {
      const el = e.target.closest(".tpl");
      if (!el) return;
      dragging = itemOf(el);
      e.dataTransfer.effectAllowed = "copy";
      e.dataTransfer.setData("text/plain", dragging.name);
      weeksBox.dataset.dragging = dragging.kind; // lights up the column that takes it
    });
    const COLUMN = { workouts: ".training", rest: ".training", meals: ".nutrition", tasks: ".col.tasks" };
    // Where a dragged item can go: any day, or its own column of the open day.
    const dropAt = (e) => (dragging ? e.target.closest(".day:not(.after)") ?? e.target.closest(".form .col")?.closest(COLUMN[dragging.kind]) : null);
    const clearOver = () => weeksBox.querySelectorAll(".over").forEach((el) => el.classList.remove("over"));
    const endDrag = () => { dragging = null; delete weeksBox.dataset.dragging; clearOver(); };
    document.addEventListener("dragend", endDrag);
    weeksBox.addEventListener("dragover", (e) => {
      const target = dropAt(e);
      if (!target?.classList.contains("over")) clearOver();
      if (!target && !(dragging && e.target.closest(".editor"))) return;
      // Anywhere else in the editor is refused, also the text boxes, which would take the item's name.
      e.preventDefault();
      e.dataTransfer.dropEffect = target ? "copy" : "none";
      target?.classList.add("over");
    });
    weeksBox.addEventListener("dragleave", (e) => { if (!weeksBox.contains(e.relatedTarget)) clearOver(); });
    weeksBox.addEventListener("drop", (e) => {
      if (!dragging) return;
      e.preventDefault();
      const target = dropAt(e);
      const item = dragging;
      endDrag();
      if (target) apply(target.matches(".day") ? Number(target.dataset.i) : openDay, item);
    });

    /* ----- Weeks and days ----- */

    weeksBox.addEventListener("click", (e) => {
      const act = e.target.closest("[data-do]")?.dataset.do;
      if (act) return editorAction(act);
      if (e.target.closest("[data-earlier]")) {
        const holdsEditor = showEarlier && openDay !== null && Math.floor(openDay / 7) < earlierWeeks(program());
        const toggle = () => {
          showEarlier = !showEarlier;
          if (holdsEditor) openDay = null;
          render();
          weeksBox.querySelector("[data-earlier]").focus({ preventScroll: true });
        };
        return holdsEditor ? guard(toggle) : toggle();
      }
      const week = e.target.closest(".week");
      if (!week || e.target.closest(".editor")) return;
      const w = Number(week.dataset.w);
      if (e.target.closest("[data-dup]")) {
        const duplicate = () => {
          const folded = closed.has(w + 1) && weekAt(w + 1);
          const from = folded && measure(folded);
          commit((p) => {
            if (w + 1 === p.weeks) p.weeks += 1; // the last week of a build makes a new one
            for (let d = 0; d < 7; d++) p.days[(w + 1) * 7 + d] = clone(p.days[w * 7 + d]);
            closed.delete(w + 1);
          }, `Week ${w + 1} copied to week ${w + 2}`);
          if (!from) return;
          if (weekAt(w + 1).matches(".compact")) render(); // the plans already matched, so nothing was redrawn
          unfold(w + 1, from, false);
        };
        if (dirty && Math.floor(openDay / 7) === w + 1) return guard(duplicate); // it would replace the day being edited
        duplicate();
        return weeksBox.querySelector(`[data-w="${w}"] [data-dup]`)?.focus({ preventScroll: true });
      }
      if (e.target.closest("[data-drop]")) {
        return guard(() => {
          openDay = null;
          closed = new Set([...closed].filter((n) => n !== w).map((n) => (n > w ? n - 1 : n)));
          commit((p) => { p.weeks -= 1; p.days.splice(w * 7, 7); }, `Week ${w + 1} removed`);
          (weekAt(w) ?? weekAt(w - 1)).querySelector(".week-toggle").focus({ preventScroll: true });
        });
      }
      // The whole compact row opens a folded week, not just its title.
      if (e.target.closest(".week-toggle") || closed.has(w)) {
        const holdsEditor = openDay !== null && Math.floor(openDay / 7) === w;
        const toggle = () => {
          if (closed.has(w)) {
            const from = measure(weekAt(w));
            closed.delete(w);
            render();
            weekAt(w).querySelector(".week-toggle").focus({ preventScroll: true });
            return unfold(w, from, true);
          }
          closed.add(w);
          if (holdsEditor) openDay = null;
          weekAt(w).querySelector(".week-toggle").focus({ preventScroll: true });
          fold(w);
        };
        return holdsEditor ? guard(toggle) : toggle();
      }
      const day = e.target.closest(".day");
      if (!day || day.matches(".after")) return;
      const i = Number(day.dataset.i);
      if (e.target.closest('[data-act="copy"]')) copyDay(i);
      else if (brush) apply(i, brush);
      else if (i === openDay) closeEditor();
      else guard(() => showDay(i));
    });

    // Resting on a day, or reaching it with the keyboard, shows its whole plan.
    const peek = document.createElement("div");
    peek.className = "day-peek";
    peek.popover = "manual";
    peek.setAttribute("aria-hidden", "true");
    $("planner").append(peek);
    let peekTimer;
    const hidePeek = () => { clearTimeout(peekTimer); if (peek.matches(":popover-open")) peek.hidePopover(); };
    const showPeek = (cell) => {
      const day = cell.isConnected && !dragging && program().days[cell.dataset.i];
      if (isBlank(day) || Number(cell.dataset.i) === openDay) return;
      const also = [day.meals && ["eat", "nutrition", mealsLine(day.meals.items)], day.tasks && ["tasks", "tasks", day.tasks.tasks.map((x) => x.text).join(", ")]].filter(Boolean);
      peek.innerHTML = `${day.rest ? "<p><b>Rest day</b></p>" : ""}${day.sessions.length === 1 ? `<h4>${esc(day.sessions[0].name)}</h4>` : ""}${planHtml(day.sessions)}${also.map(([symbol, pillar, said]) => `<p class="line p-${pillar}">${icon(symbol)}<span>${esc(said)}</span></p>`).join("")}`;
      peek.showPopover();
      const box = cell.getBoundingClientRect();
      const fits = box.bottom + 6 + peek.offsetHeight <= innerHeight - 8;
      peek.style.left = `${Math.max(8, Math.min(box.left, innerWidth - peek.offsetWidth - 8))}px`;
      peek.style.top = `${fits ? box.bottom + 6 : Math.max(8, box.top - 6 - peek.offsetHeight)}px`;
    };
    weeksBox.addEventListener("pointerover", (e) => {
      const cell = e.target.closest(".day");
      if (e.pointerType === "touch" || cell?.contains(e.relatedTarget)) return;
      hidePeek();
      if (cell) peekTimer = setTimeout(showPeek, 350, cell);
    });
    weeksBox.addEventListener("pointerleave", hidePeek);
    weeksBox.addEventListener("focusin", (e) => { hidePeek(); if (e.target.matches(".day-main:focus-visible")) peekTimer = setTimeout(showPeek, 350, e.target.closest(".day")); });
    weeksBox.addEventListener("focusout", hidePeek);
    ["pointerdown", "keydown", "dragstart", "scroll"].forEach((type) => document.addEventListener(type, hidePeek, true));

    $("brush").addEventListener("click", (e) => { if (e.target.closest("button")) setBrush(null); });
    document.addEventListener("keydown", (e) => {
      if (document.querySelector("dialog[open]") || !weeksBox.getClientRects().length) return; // another tab of the profile is showing
      if (e.key === "Escape") {
        if (brush) return setBrush(null);
        if (openDay !== null) {
          e.preventDefault(); // or the same key press would also close the question it opens
          return closeEditor();
        }
      }
      if (e.target.closest("input, textarea, select")) return;
      if (!(e.metaKey || e.ctrlKey) || e.shiftKey || e.altKey) return;
      const key = e.key.toLowerCase();
      if (key === "z") { e.preventDefault(); return undo(); }
      const day = document.activeElement?.closest(".day");
      if (!day || String(getSelection())) return;
      if (key === "c") { e.preventDefault(); copyDay(Number(day.dataset.i)); }
      if (key === "v" && clipboard) { e.preventDefault(); apply(Number(day.dataset.i), clipboard); }
    });

    if (fixed) { resetView(); render(); }
    else start(find(getStarters(), new URLSearchParams(location.search).get("template")));
    renderLibrary();
    keepFresh(() => { render(); renderLibrary(); });
  }

  /* ================= Invite ================= */

  function initInvite() {
    const name = $("inviteName");
    const email = $("inviteEmail");
    const program = $("inviteProgram");
    const DAY = 864e5;
    const past = (name, email, program, days, status) => ({ name, email, program, sentAt: Date.now() - days * DAY, status });
    const SAMPLE_HISTORY = [
      past("Nina Alvarez", "nina@example.com", "First 5K", 8, "Accepted"),
      past("Devon Brooks", "devon@example.com", "Back on Track", 14, "Accepted"),
      past("Riley Chen", "riley@example.com", "Lean Out", 19, "Canceled"),
      past("Maya Torres", "maya@example.com", "Strength Base", 25, "Accepted"),
      past("Omar Haddad", "omar@example.com", "Muscle Builder", 33, "Expired"),
      past("Elena Rossi", "elena@example.com", "First 5K", 45, "Accepted"),
      past("Grace Kim", "grace@example.com", "Back on Track", 52, "Expired"),
      past("Marcus Hill", "marcus@example.com", "Muscle Builder", 66, "Accepted")
    ];
    const getHistory = () => load(KEYS.history, SAMPLE_HISTORY);
    let show = "All";
    const MARKS = { Accepted: "M3 11l5 5L17 4", Expired: "M10 3v14M5 3h10M5 17h10", Canceled: "M5 5l10 10M15 5L5 15", Pending: "M5 10h.1M10 10h.1M15 10h.1" };

    const renderHistory = () => {
      const all = [...getInvites().map((i) => ({ ...i, status: "Pending" })), ...getHistory()].sort((a, b) => (b.sentAt ?? 0) - (a.sentAt ?? 0));
      $("historyFilters").innerHTML = ["All", "Accepted", "Expired", "Canceled", "Pending"].map((s) => `<button type="button" data-status="${s}" aria-pressed="${s === show}">${s}<span>${s === "All" ? all.length : all.filter((i) => i.status === s).length}</span></button>`).join("");
      const when = (time) => new Date(time).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
      $("historyRows").innerHTML = all.filter((i) => show === "All" || i.status === show).map((i) => `<tr><th scope="row">${esc(i.name)}</th><td>${esc(i.email)}</td><td>${esc(i.program || "Not picked yet")}</td><td>${i.sentAt ? when(i.sentAt) : "Earlier"}</td><td><span class="status invite-${i.status.toLowerCase()}"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="${MARKS[i.status]}"/></svg>${i.status}</span></td></tr>`).join("")
        || `<tr><td colspan="5" class="hint">No ${show.toLowerCase()} invites.</td></tr>`;
    };
    $("historyFilters").addEventListener("click", (e) => {
      const button = e.target.closest("button");
      if (!button) return;
      show = button.dataset.status;
      renderHistory();
      $("historyFilters").querySelector(`[data-status="${show}"]`).focus();
    });
    program.innerHTML = `<option value="">Decide later</option>${getStarters().map((s) => `<option value="${esc(s.name)}">${esc(s.name)} (${s.weeks} weeks)</option>`).join("")}`;

    const setError = (id, message, input) => {
      $(id).textContent = message;
      message ? input.setAttribute("aria-invalid", "true") : input.removeAttribute("aria-invalid");
    };
    const render = () => {
      renderHistory();
      const invites = getInvites();
      $("inviteCount").textContent = invites.length || "";
      $("inviteList").innerHTML = invites.map((i) => `<li class="invite-card" data-email="${esc(i.email)}">
        <div class="who"><div><strong>${esc(i.name)}</strong><small>${esc(i.email)}</small></div></div>
        <p>${i.program ? `Starts on ${esc(i.program)}${i.start ? `, <span class="when">${shortDate(i.start)}</span>` : ""}` : "Program not picked yet"}<span>${i.sentAt ? `${i.resent ? "Resent" : "Invited"} ${ago(i.sentAt).toLowerCase()}` : "Invited earlier"}</span></p>
        <div class="actions"><button class="btn quiet" type="button" data-act="resend" aria-label="Resend invite to ${esc(i.name)}">Resend</button><button class="btn quiet" type="button" data-act="cancel" aria-label="Cancel invite for ${esc(i.name)}">Cancel</button></div>
      </li>`).join("") || '<li class="empty">No pending invites. Add someone and they show up here.</li>';
    };

    $("inviteForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const person = { name: name.value.trim(), email: email.value.trim(), program: program.value, sentAt: Date.now() };
      const badEmail = emailError(person.email);
      setError("nameError", person.name ? "" : "Enter a name.", name);
      setError("emailError", badEmail, email);
      if (!person.name) return name.focus();
      if (badEmail) return email.focus();
      if (!addInvite(person)) return;
      e.target.reset();
      render();
      toast(`${person.name} added to pending invites`);
      name.focus();
    });
    name.addEventListener("input", () => setError("nameError", "", name));
    email.addEventListener("input", () => setError("emailError", "", email));

    $("inviteList").addEventListener("click", (e) => {
      const act = e.target.closest("[data-act]")?.dataset.act;
      if (!act) return;
      const address = e.target.closest("[data-email]").dataset.email;
      const invites = getInvites();
      const index = invites.findIndex((i) => i.email === address);
      const invite = invites[index];
      if (!invite) return render(); // canceled in another tab
      if (act === "resend") {
        if (!save(KEYS.invites, invites.map((i) => (i === invite ? { ...i, sentAt: Date.now(), resent: true } : i)))) return;
        render();
        toast(`Invite for ${invite.name} marked as resent`);
        $("inviteList").querySelector(`[data-email="${CSS.escape(address)}"] [data-act="resend"]`).focus();
      } else {
        const history = getHistory();
        const entry = { ...invite, status: "Canceled", canceledAt: Date.now() };
        if (!save(KEYS.history, [entry, ...history]) || !save(KEYS.invites, invites.filter((i) => i !== invite))) return;
        render();
        toast(`Invite for ${invite.name} canceled`, () => {
          const now = getInvites();
          if (!now.some((i) => sameEmail(i.email, address))) now.splice(index, 0, invite);
          save(KEYS.invites, now);
          save(KEYS.history, getHistory().filter((i) => i.canceledAt !== entry.canceledAt));
          render();
        });
        name.focus();
      }
    });

    render();
    keepFresh(render);
  }

  /* ================= Start ================= */

  initShell();
  ({ dashboard: initDashboard, client: initClient, programs: initPrograms, messages: initMessages, invite: initInvite })[document.body.dataset.page]();
})();
