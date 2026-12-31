/* Demo content: the sample library, templates, clients and their made-up history.
   Only js/data.js uses this file. With a real database it can be deleted. */
(() => {
  "use strict";

  const { clone, find, today, monday, addDays, daysBetween, rand, SLOTS, DAY_TAGS, asExercise, asWorkout, fitDays, allIn, originOf, checkables } = RIUP.utils;

  const SAMPLE_DATE = "2026-01-01T00:00:00.000Z"; // when samples say they were made
  const stamped = (record, date = SAMPLE_DATE) => ({ ...record, createdAt: date, updatedAt: date });
  const hoursAgo = (hours) => Date.now() - hours * 36e5;

  const coach = stamped({ id: "coach-sam", name: "Coach Sam" });

  /* ================= Library ================= */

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
      w.groups = [{ id: `${w.id}-g1`, type: "superset", rounds: null, rest: 60 }];
      x[2].group = x[3].group = `${w.id}-g1`;
    },
    "w-intervals": (w, x) => {
      x[0].block = "warmup";
      x[1].rest = 90;
      x[2].block = "cooldown";
    },
    "w-kettlebell": (w, x) => {
      w.groups = [{ id: `${w.id}-g1`, type: "circuit", rounds: 5, rest: 60 }];
      x.forEach((e) => { e.group = `${w.id}-g1`; });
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


  [SEED_LIBRARY, MORE_LIBRARY].flatMap((library) => Object.values(library).flat()).forEach((item) => [item, ...allIn(item)].forEach((r) => Object.assign(r, stamped({}))));
  const ALL_SAMPLES = Object.fromEntries(Object.keys(SEED_LIBRARY).map((kind) => [kind, [...SEED_LIBRARY[kind], ...MORE_LIBRARY[kind]]]));

  /* ================= Program templates ================= */

  // A day on a program holds copies of its templates, so later library edits never rewrite a client's plan.
  const buildDay = (library, day) => ({
    rest: day.workout === "rest",
    sessions: day.workout === "rest" ? [] : [clone(find(library.workouts, day.workout))],
    meals: clone(find(library.meals, day.meals)),
    tasks: clone(find(library.tasks, day.tasks))
  });


  // Gives a program's weeks, days and everything in them ids of their own, the same ones on every visit.
  const labeled = (program) => {
    const own = (rest) => `${program.id}.${rest}`;
    program.days.forEach((day, i) => {
      const inDay = (r) => own(`d${i}.${r}`);
      day.sessions.forEach((w) => w.exercises.forEach((x) => { if (x.group) x.group = inDay(originOf(find(w.groups, x.group))); }));
      allIn(day).forEach((r) => { r.sourceId = originOf(r); r.id = inDay(r.sourceId); });
      Object.assign(day, stamped({ id: own(`d${i}`), weekId: own(`w${Math.floor(i / 7) + 1}`) }));
    });
    return stamped({ ...program, weekList: Array.from({ length: program.weeks }, (_, w) => stamped({ id: own(`w${w + 1}`), number: w + 1 })) });
  };
  // Starter programs repeat a weekly pattern, Monday to Sunday: [workout, meals, tasks]
  const REST = ["rest", "m-lean", "t-recovery"];
  const starter = (id, name, weeks, pattern) => {
    const week = pattern.map(([w, m, t]) => buildDay(SEED_LIBRARY, { workout: w, meals: m, tasks: t }));
    return labeled({ id, name, weeks, days: fitDays(week, weeks) });
  };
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

  /* ================= Clients ================= */

  // program, week and before: what they are on. past: completion % for the previous six days. share: how much of today is done before anyone checks anything.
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
  const RECORDS = CLIENTS.map(({ id, name, email, photo, their }) => stamped({ id, coachId: coach.id, name, email, photo, goal: "", ...(their && { their }), archivedAt: null, deletedAt: null }));

  // A sample client's programs are placed relative to today, so the demo never goes stale.
  const placed = {};
  const programsFor = (client) => {
    const from = addDays(monday(), -7 * (client.week - 1));
    if (placed[client.id]?.from !== from) {
      const copy = (id, { name, weeks, days }, start, templateId = null) => labeled({ id: `${client.id}-${id}`, clientId: client.id, templateId, name, weeks, start, days: clone(days) });
      placed[client.id] = { from, before: client.before ? copy("before", client.before, addDays(from, -56)) : null, now: copy("now", find(SEED_STARTERS, client.program), from, client.program) };
    }
    return placed[client.id];
  };

  const messagesFor = (client) => client.chat.map(([from, hours, text], i) => {
    const at = hoursAgo(hours);
    return stamped({ id: `message-${client.id}-${i}`, clientId: client.id, from, text, at }, new Date(at).toISOString());
  });

  /* ----- Made-up check-ins, for days nobody has really checked in on ----- */

  // Check-offs. Today fills in the order a day happens; past days land on the client's sample score.
  // They are picked by what each item was copied from, so they stay the same for every copy.
  const doneOn = (client, date, day) => {
    const byPillar = Object.fromEntries(Object.entries(checkables(day)).map(([pillar, items]) => [pillar, items.map(([mark, r]) => ({ id: `${mark}:${r.id}`, origin: `${mark}:${originOf(r)}` }))]));
    const items = Object.values(byPillar).flat();
    const back = daysBetween(date, today());
    if (back < 0) return [];
    const first = (share, order) => items.sort((a, b) => order(a) - order(b)).slice(0, Math.round(items.length * share)).map((item) => item.id);
    if (back === 0) {
      return first(client.share, ({ origin: id }) => (id.endsWith(":breakfast") ? 0 : id.endsWith(":lunch") ? 2 : id.startsWith("x:") ? 3 : id.endsWith(":snack") ? 5 : id.endsWith(":dinner") ? 6 : id.endsWith("-0") ? 1 : 4));
    }
    const seed = `${client.id}|${date}`;
    const share = back <= 6 ? client.past[6 - back] / 100 : client.past[back % 6] / 100 + (rand(seed) - 0.5) * 0.2;
    const weak = byPillar[client.weak];
    return first(Math.min(Math.max(share, 0), 1), (item) => rand(`${seed}|${item.origin}`) + (weak.includes(item) ? 0.4 : 0));
  };
  const moodFor = (score) => (score.overall >= 90 ? "fired-up" : score.overall >= 75 ? "good" : score.overall >= 55 ? "okay" : score.overall >= 35 ? "low" : "rough");
  // Sample notes for past days, matched to how the day went: [score at least, notes]
  const NOTES = [
    [80, ["Felt strong today.", "Everything clicked. Slept 8 hours.", "Good energy all day.", ""]],
    [50, ["Busy day but got most of it in.", "Ran out of time for the rest.", "Legs were heavy. Still showed up.", ""]],
    [0, ["Long day at work. Couldn't make it happen.", "Slept badly and skipped most of it.", "Traveling, ate whatever was around.", ""]]
  ];
  const noteFor = (client, date, score) => {
    if (date === today() || rand(`${client.id}|${date}|writes`) > 0.25) return ""; // most days come without one
    const notes = NOTES.find(([least]) => score.overall >= least)[1];
    return notes[Math.floor(rand(`${client.id}|${date}|note`) * notes.length)];
  };

  // Weigh-ins: the weekly numbers, counted back from today, with small daily swings in between.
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

  // Weights for lifts that are prescribed by effort (RPE and the like), where the client picks the weight.
  const SAMPLE_WEIGHTS = { "bench press": 105, "incline bench press": 85, "back squat": 155, "front squat": 115, deadlift: 205, "romanian deadlift": 135, "trap bar deadlift": 155, "overhead press": 60, "dumbbell shoulder press": 30, "lat pulldown": 100, "seated row": 90, "leg press": 230, "hip thrust": 155, "triceps pushdown": 40 };
  // Sample clients start a program a little under the plan and add weight as the weeks go by.
  // checkIn: a real one means the client did what was asked.
  const loadFor = (client, date, week, x, checkIn) => {
    const own = ["lb", "kg"].includes(x.loadUnit);
    const plan = own ? x.load : x.loadUnit === "body" ? null : SAMPLE_WEIGHTS[x.exercise.trim().toLowerCase()];
    if (!plan) return null;
    const loadUnit = own ? x.loadUnit : "lb";
    if (plan <= 20 || (own && !checkIn.sample)) return { load: plan, loadUnit };
    const step = loadUnit === "kg" ? 2.5 : 5;
    const pace = 0.5 + rand(`${client.id}|${x.exercise}|pace`) * 0.5;
    const offDay = rand(`${client.id}|${date}|${x.exercise}|off`) < 0.12 ? step : 0;
    const most = Math.floor((plan * 1.2) / step) * step;
    return { load: Math.max(step, Math.min(plan - (plan >= 100 ? 2 : 1) * step + Math.round(pace * (week - 1)) * step, most) - offDay), loadUnit };
  };
  // Sample clients sometimes eat a little differently than prescribed.
  const ateOtherwise = (client, date, meal) => rand(`${client.id}|${date}|${originOf(meal)}|actual`) < 0.25;

  /* ================= Invites ================= */

  const invite = (id, name, email, program, days, status) => {
    const at = hoursAgo(days * 24);
    return stamped({ id: `invite-${id}`, coachId: coach.id, name, email, program, templateId: SEED_STARTERS.find((t) => t.name === program).id, sentAt: at, status }, new Date(at).toISOString());
  };
  const INVITES = [
    invite("theo", "Theo Grant", "theo@example.com", "Strength Base", 2, "Pending"),
    invite("alicia", "Alicia Moreno", "alicia@example.com", "First 5K", 5, "Pending")
  ];
  const INVITE_HISTORY = [
    invite("nina", "Nina Alvarez", "nina@example.com", "First 5K", 8, "Accepted"),
    invite("devon", "Devon Brooks", "devon@example.com", "Back on Track", 14, "Accepted"),
    invite("riley", "Riley Chen", "riley@example.com", "Lean Out", 19, "Canceled"),
    invite("maya", "Maya Torres", "maya@example.com", "Strength Base", 25, "Accepted"),
    invite("omar", "Omar Haddad", "omar@example.com", "Muscle Builder", 33, "Expired"),
    invite("elena", "Elena Rossi", "elena@example.com", "First 5K", 45, "Accepted"),
    invite("grace", "Grace Kim", "grace@example.com", "Back on Track", 52, "Expired"),
    invite("marcus", "Marcus Hill", "marcus@example.com", "Muscle Builder", 66, "Accepted")
  ];

  RIUP.sample = {
    coach, clients: RECORDS, profiles: CLIENTS, library: ALL_SAMPLES, firstLibrary: SEED_LIBRARY, addedLibrary: MORE_LIBRARY, plain: PLAIN, use: SAMPLE_USE,
    templates: SEED_STARTERS, invites: INVITES, inviteHistory: INVITE_HISTORY, programsFor, messagesFor, doneOn, moodFor, noteFor, weightOn, loadFor, ateOtherwise
  };
})();
