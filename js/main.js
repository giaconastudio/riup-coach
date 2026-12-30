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
  const monday = () => addDays(today(), -((new Date().getDay() + 6) % 7));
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
    more: "M5 12h.1M12 12h.1M19 12h.1"
  };
  const icon = (name) => `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="${PATHS[name]}"/></svg>`;

  /* ================= Sample library ================= */

  const SLOTS = [["breakfast", "Breakfast"], ["lunch", "Lunch"], ["snack", "Snack"], ["dinner", "Dinner"]];
  const MACROS = [["protein", "Protein"], ["carbs", "Carbs"], ["fat", "Fat"]];

  // [exercise, sets, reps, weight in lb or null]
  const workout = (id, name, rows) => ({ id, name, exercises: rows.map(([exercise, sets, reps, weight], i) => ({ id: `${id}-${i}`, exercise, sets, reps: String(reps), weight })) });
  // One [food, protein, carbs, fat] row each for breakfast, lunch, snack and dinner
  const mealPlan = (id, name, rows) => ({ id, name, items: rows.map(([food, protein, carbs, fat], i) => ({ id: `${id}:${SLOTS[i][0]}`, label: SLOTS[i][1], food, protein, carbs, fat })) });
  const taskList = (id, name, rows) => ({ id, name, tasks: rows.map((text, i) => ({ id: `${id}-${i}`, text })) });

  const SEED_LIBRARY = {
    days: [
      { id: "d-strength", name: "Strength day", workout: "w-lower-a", meals: "m-training", tasks: "t-basics" },
      { id: "d-full", name: "Full body day", workout: "w-full-a", meals: "m-lean", tasks: "t-basics" },
      { id: "d-run", name: "Run day", workout: "w-easy-run", meals: "m-runner", tasks: "t-basics" },
      { id: "d-recovery", name: "Recovery day", workout: "rest", meals: "m-lean", tasks: "t-recovery" }
    ],
    workouts: [
      workout("w-lower-a", "Lower Body A", [["Back squat", 4, 6, 155], ["Romanian deadlift", 3, 8, 135], ["Walking lunge", 3, 12, 25], ["Plank", 3, "45 sec", null]]),
      workout("w-lower-b", "Lower Body B", [["Deadlift", 4, 5, 205], ["Leg press", 3, 10, 230], ["Hamstring curl", 3, 12, 70], ["Calf raise", 3, 15, 90]]),
      workout("w-upper-push", "Upper Push", [["Bench press", 4, 8, 95], ["Dumbbell shoulder press", 3, 10, 30], ["Incline push-up", 3, 12, null], ["Triceps pushdown", 3, 12, 40]]),
      workout("w-upper-pull", "Upper Pull", [["Lat pulldown", 4, 10, 100], ["Seated row", 3, 10, 90], ["Face pull", 3, 15, 30], ["Biceps curl", 3, 12, 20]]),
      workout("w-full-a", "Full Body A", [["Goblet squat", 3, 10, 40], ["Push-up", 3, 8, null], ["One-arm row", 3, 10, 35]]),
      workout("w-full-b", "Full Body B", [["Trap bar deadlift", 3, 8, 135], ["Overhead press", 3, 8, 55], ["Split squat", 3, 10, 20]]),
      workout("w-easy-run", "Easy Run", [["Easy pace run", 1, "25 min", null], ["Walk to cool down", 1, "5 min", null]]),
      workout("w-intervals", "Run Intervals", [["Warm-up jog", 1, "8 min", null], ["Fast run, walk back", 6, "400 m", null], ["Cool-down walk", 1, "5 min", null]])
    ],
    meals: [
      mealPlan("m-training", "Training meals", [["Oats, whey, banana", 38, 72, 11], ["Chicken burrito bowl", 48, 78, 18], ["Greek yogurt and berries", 20, 24, 4], ["Salmon, rice, broccoli", 44, 62, 21]]),
      mealPlan("m-lean", "Lean meals", [["Egg white omelet, toast", 34, 28, 9], ["Turkey salad wrap", 40, 38, 14], ["Cottage cheese, apple", 22, 26, 4], ["Chicken stir-fry", 46, 48, 14]]),
      mealPlan("m-runner", "Runner meals", [["Bagel, peanut butter, honey", 18, 78, 16], ["Tuna pasta salad", 38, 74, 14], ["Banana and pretzels", 5, 52, 2], ["Lean beef, potatoes, greens", 42, 64, 18]])
    ],
    tasks: [
      taskList("t-basics", "Daily basics", ["Walk 8,000 steps", "Drink 3 liters of water", "In bed by 10:30 pm"]),
      taskList("t-recovery", "Recovery", ["20 minute easy walk", "15 minutes of mobility"]),
      taskList("t-start", "Fresh start", ["Walk 5,000 steps", "Eat protein at breakfast"])
    ]
  };

  const find = (list, id) => list.find((item) => item.id === id) ?? null;

  // A day on a program holds copies of its templates, so later library edits never rewrite a client's plan.
  const buildDay = (library, day) => ({
    rest: day.workout === "rest",
    workout: clone(find(library.workouts, day.workout)),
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

  /* ================= Sample clients ================= */

  // past: completion % for the previous six days. share: how much of today is done before anyone checks anything.
  // photo: optional, the address of a profile picture; leave it empty to show just the name.
  // seen: hours since they last checked something off. weak: the pillar this client misses most. weights: one per week, latest last. chat: [from, hours ago, text].
  const CLIENTS = [
    { id: "maya-torres", name: "Maya Torres", photo: "", seen: 1, their: "her", email: "maya@example.com", program: "p-strength", week: 3, mood: "fired-up", past: [92, 100, 85, 90, 100, 88], share: 0.8, weak: "tasks",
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
  const allClients = () => { const gone = load(KEYS.deleted, []); return CLIENTS.filter((c) => !gone.includes(c.id)); };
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

  const KEYS = { programs: "riup.programs", library: "riup.library", starters: "riup.starters", log: "riup.log", moods: "riup.moods", messages: "riup.messages", invites: "riup.invites", history: "riup.inviteHistory", read: "riup.read", frozen: "riup.scores", planning: "riup.planning", archived: "riup.archived", deleted: "riup.deleted", past: "riup.pastPrograms" };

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
  const updateDays = (program) => ({ ...program, days: program.days.map((d) => d && { ...d, meals: asMealList(d.meals) }) });

  const getLibrary = () => {
    const saved = load(KEYS.library, null);
    return saved ? { ...saved, meals: saved.meals.map(asMealList) } : clone(SEED_LIBRARY);
  };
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
  const templateNameTaken = (name, id) => getStarters().some((t) => t.id !== id && t.name.toLowerCase() === name.toLowerCase());

  // Until a coach edits it, a sample client's program is placed relative to today so the demo never goes stale.
  const getProgram = (client) => {
    const saved = load(KEYS.programs, {})[client.id];
    if (saved) return updateDays(saved);
    const { name, weeks, days } = find(SEED_STARTERS, client.program);
    return { name, weeks, start: addDays(monday(), -7 * (client.week - 1)), days: clone(days) };
  };

  // Marks check-offs that came from sample data rather than from someone clicking.
  const SAMPLE = "sample";
  const saveProgram = (client, next) => {
    // Record what was already done on any day this edit touches, so changing a plan can't change the past.
    const before = getProgram(client);
    const log = load(KEYS.log, {});
    const pin = (date) => { log[dayKey(client.id, date)] ??= [...getChecks(client, date), SAMPLE]; };
    pin(today());
    if (before.start === next.start) {
      const past = Math.min(daysBetween(before.start, today()), before.days.length);
      for (let i = 0; i < past; i++) if (JSON.stringify(before.days[i]) !== JSON.stringify(next.days[i])) pin(addDays(before.start, i));
    }
    return save(KEYS.log, log) && saveIn(KEYS.programs, client.id, next);
  };

  const setArchived = (client, away) => save(KEYS.archived, [...load(KEYS.archived, []).filter((id) => id !== client.id), ...(away ? [client.id] : [])]);
  // Removes the client and everything saved about them.
  const deleteClient = (client) => {
    if (!save(KEYS.deleted, [...load(KEYS.deleted, []), client.id])) return false;
    setArchived(client, false);
    [KEYS.programs, KEYS.messages, KEYS.read, KEYS.log, KEYS.moods, KEYS.frozen, KEYS.past].forEach((key) => {
      const data = load(key, null);
      if (data) save(key, Object.fromEntries(Object.entries(data).filter(([id]) => id !== client.id && !id.endsWith(`|${client.id}`))));
    });
    if (load(KEYS.planning, "") === client.id) localStorage.removeItem(KEYS.planning);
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
  const exerciseText = (x) => {
    const work = x.sets === 1 && /\D/.test(x.reps) ? x.reps : `${x.sets} × ${x.reps}`;
    return x.weight ? `${work}, ${x.weight} lb` : work;
  };

  const isBlank = (day) => !day || !(day.rest || day.workout || day.meals || day.tasks);

  const dayOn = (client, date) => {
    const program = getProgram(client);
    const i = daysBetween(program.start, date);
    return i >= 0 && i < program.days.length ? program.days[i] : null;
  };

  // The ids a client can check off, grouped by pillar.
  const idsBy = (day) => ({
    training: (day?.workout?.exercises ?? []).map((x) => `x:${x.id}`),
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
  const scoreDay = (client, date, program = getProgram(client)) => {
    const day = program.days[daysBetween(program.start, date)];
    if (isBlank(day) || (program.since && date < program.since)) return null; // the program didn't exist yet on that date
    const checks = getChecks(client, date, day);
    const ids = idsBy(day);
    return { training: percentOf(ids.training, checks), nutrition: percentOf(ids.nutrition, checks), tasks: percentOf(ids.tasks, checks), overall: percentOf(idsOf(day), checks) };
  };

  const progress = (client) => {
    const ids = idsOf(dayOn(client, today()));
    const checks = getChecks(client);
    return { total: ids.length, done: ids.filter((id) => checks.includes(id)).length, percent: percentOf(ids, checks) };
  };

  // Seven values, oldest first, ending today. A null is a day with nothing planned.
  const lastWeek = (client) => {
    const program = getProgram(client);
    const frozen = load(KEYS.frozen, {});
    return Array.from({ length: 7 }, (_, i) => {
      const date = addDays(today(), i - 6);
      return scoreDay(client, date, program)?.overall ?? frozen[dayKey(client.id, date)] ?? (i < 6 && !load(KEYS.programs, {})[client.id] ? client.past[i] : null);
    });
  };
  // Keeps the recent trend when a program is replaced or moved.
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

  // The program that was running on a date. When a program is replaced, the old one is kept for its history.
  const checkIns = (client) => {
    const runs = [...(load(KEYS.past, {})[client.id] ?? []).map(updateDays), getProgram(client)]
      .map((p) => ({ ...p, from: p.since > p.start ? p.since : p.start, until: p.until ?? addDays(p.start, p.days.length) }));
    const first = runs.map((p) => p.from).sort()[0];
    const list = [];
    for (let date = today(), n = 0; date >= first && n < 400; date = addDays(date, -1), n++) {
      const program = runs.findLast((p) => date >= p.from && date < p.until);
      const score = program && scoreDay(client, date, program);
      if (!score) continue;
      const i = daysBetween(program.start, date);
      list.push({ date, program, score, day: program.days[i], week: Math.floor(i / 7) + 1, mood: moodOn(client, date, score), weight: weightOn(client, date), note: noteOn(client, date, score) });
    }
    return list; // newest first
  };
  const keepProgram = (client, program, until) => saveIn(KEYS.past, client.id, [...(load(KEYS.past, {})[client.id] ?? []), { ...program, until }]);
  const dropKept = (client) => saveIn(KEYS.past, client.id, (load(KEYS.past, {})[client.id] ?? []).slice(0, -1));

  const moodOn = (client, date, score) => (date === today() ? getMood(client) : find(MOODS, load(KEYS.moods, {})[dayKey(client.id, date)])
    ?? find(MOODS, score.overall >= 90 ? "fired-up" : score.overall >= 75 ? "good" : score.overall >= 55 ? "okay" : score.overall >= 35 ? "low" : "rough"));
  const noteOn = (client, date, score) => {
    if (date === today()) return "";
    const notes = NOTES.find(([least]) => score.overall >= least)[1];
    return notes[Math.floor(rand(`${client.id}|${date}|note`) * notes.length)];
  };

  // Sample weigh-ins: the weekly numbers, counted back from today, with small daily swings in between.
  const weightOn = (client, date) => {
    const back = daysBetween(date, today());
    if (back < 0 || back > Math.max(49, client.week * 7 + 28)) return null;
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

  // The last sign of life: a check-off or a message.
  const lastCheckIn = (client) => Math.max(Date.now() - client.seen * 36e5, getMessages(client).findLast((m) => m.from === "client")?.at ?? 0);
  // The next workout that isn't finished yet: [name, when]
  const nextUp = (client) => {
    const { start, days } = getProgram(client);
    const now = daysBetween(start, today());
    const done = scoreDay(client, today())?.training === 100;
    const i = days.findIndex((d, n) => d?.workout && (n > now || (n === now && !done)));
    if (i < 0) return null;
    const date = addDays(start, i);
    return [days[i].workout.name, i === now ? "today" : i === now + 1 ? "tomorrow" : i - now < 7 ? fmt(date, { weekday: "long" }) : shortDate(date)];
  };

  // Where a program is in its run, for example "Week 2 of 4".
  const placeOf = (p) => {
    const i = daysBetween(p.start, today());
    return i < 0 ? "Not started yet" : i >= p.weeks * 7 ? "Finished" : `Week ${Math.floor(i / 7) + 1} of ${p.weeks}`;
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
    const { name, start, weeks } = getProgram(client);
    const i = daysBetween(start, today());
    if (i < 0) return `${name}, starts ${shortDate(start)}`;
    if (i >= weeks * 7) return `${name}, finished ${shortDate(addDays(start, weeks * 7 - 1))}`;
    return `${name}, week ${Math.floor(i / 7) + 1} of ${weeks}`;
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
    dialog.setAttribute("aria-labelledby", "sheetTitle");
    dialog.innerHTML = `<form novalidate>
      <header><h2 id="sheetTitle">${esc(title)}</h2><button class="icon-btn" type="button" data-close aria-label="Close">${icon("close")}</button></header>
      <div class="sheet-body">${body}</div>
      <footer><p class="error" role="alert"></p><div class="actions"><button class="btn quiet" type="button" data-close>${esc(cancel)}</button><button class="btn${danger ? " danger" : ""}" type="submit">${esc(submit)}</button></div></footer>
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
      const error = onSubmit(form);
      if (!error) return dialog.close();
      form.querySelector("footer .error").textContent = error;
      form.querySelector("[aria-invalid]")?.focus();
    });
    setup?.(form);
    dialog.showModal();
    ([...form.querySelectorAll("input, select, textarea")].find((el) => el.getClientRects().length) ?? form.querySelector("footer [data-close]")).focus();
  }
  const invalid = (input, message) => { input.setAttribute("aria-invalid", "true"); return message; };

  const toneOf = (value) => (value === null ? "" : value >= 80 ? "good" : value >= 50 ? "fair" : "poor");
  // A small bar for one pillar: green from 80%, yellow from 50%, red below. The number is always beside it.
  const pillarBar = ([key, label, symbol], value, showLabel, empty = "None") => {
    return `<span class="pillar ${toneOf(value)}" title="${label}">${icon(symbol)}<span class="${showLabel ? "pillar-name" : "visually-hidden"}">${label}</span><span class="pillar-bar" aria-hidden="true"><i style="width:${value ?? 0}%"></i></span><span class="pillar-value">${value === null ? empty : `${value}%`}</span></span>`;
  };

  // The same score as a colored dot. The number is in the tooltip and read out by screen readers.
  const pillarDot = ([key, label], value) => {
    const said = `${label} ${value === null ? "none" : `${value}%`}`;
    return `<span class="dot ${toneOf(value)}" title="${said}"><span class="visually-hidden">${said}</span></span>`;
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
  function trend(box, points, { name, say, ticks = [], height = 100, dots = false, end = "Today" }) {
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
      <path class="line" d="${points.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(p.value).toFixed(1)}`).join("")}"/>
      ${dots ? points.map((p, i) => `<circle class="small-dot" cx="${x(i)}" cy="${y(p.value)}" r="3"/>`).join("") : ""}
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
      tip.textContent = `${dayDate(points[i].date)}: ${say(points[i].value)}`;
      const half = tip.offsetWidth / 2;
      tip.style.left = `${Math.min(Math.max(x(i), half), width - half)}px`;
      tip.style.top = `${Math.max(y(points[i].value) - 44, -14)}px`;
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

  // The "..." menu with Archive and Delete, in the side panel and on a client's page.
  const menuHtml = (client) => `<button class="icon-btn" type="button" popovertarget="clientMenu" aria-label="More actions for ${esc(client.name)}">${icon("more")}</button>
          <div class="menu" id="clientMenu" popover>
            <button type="button" data-menu="archive">${isArchived(client) ? "Restore client" : "Archive client"}</button>
            <button class="risk" type="button" data-menu="delete">Delete client</button>
          </div>`;
  // archived runs after either change and again after Undo; deleted runs once the client is gone.
  function wireMenu(root, getClient, { archived, deleted }) {
    root.addEventListener("click", (e) => {
      const act = e.target.closest("[data-menu]")?.dataset.menu;
      if (!act) return;
      $("clientMenu").hidePopover();
      const target = getClient();
      if (act === "archive") {
        const away = !isArchived(target);
        if (!setArchived(target, away)) return;
        archived(false);
        showUnread();
        return toast(`${target.name} ${away ? "archived" : "restored"}`, () => { setArchived(target, !away); archived(true); showUnread(); });
      }
      openSheet({
        title: `Delete ${target.name}?`, submit: "Delete", small: true, danger: true,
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
    if ($("todayDate")) $("todayDate").textContent = fmt(today(), { weekday: "long", month: "long", day: "numeric" });

    document.querySelectorAll("[data-reset]").forEach((button) => button.addEventListener("click", () => leaveGuard(() => {
      if (!confirm("Reset everything? This clears programs, templates, check-offs, messages and invites saved in this browser.")) return;
      Object.keys(localStorage).filter((key) => key.startsWith("riup.")).forEach((key) => localStorage.removeItem(key));
      location.href = location.pathname;
    })));
    document.addEventListener("click", (e) => {
      document.querySelectorAll("details.coach[open]").forEach((d) => { if (!d.contains(e.target)) d.open = false; });
    });

    // Client search in the top bar. The Clients page has its own, which filters the table instead.
    const input = $("clientSearch");
    if (!input) return;
    const list = $("searchResults");
    let matches = [];
    let active = 0;
    const close = () => {
      list.hidden = true;
      input.setAttribute("aria-expanded", "false");
      input.removeAttribute("aria-activedescendant");
    };
    const draw = () => {
      const query = input.value.trim().toLowerCase();
      if (!query) return close();
      matches = activeClients().filter((c) => c.name.toLowerCase().includes(query));
      active = Math.min(active, Math.max(matches.length - 1, 0));
      list.innerHTML = matches.map((c, i) => `<li role="option" id="match-${i}" data-id="${c.id}" aria-selected="${i === active}">${esc(c.name)}<small>${esc(programText(c))}</small></li>`).join("")
        || `<li class="none" role="option" aria-disabled="true" aria-selected="false">No client matches "${esc(input.value.trim())}"</li>`;
      list.hidden = false;
      input.setAttribute("aria-expanded", "true");
      if (matches.length) input.setAttribute("aria-activedescendant", `match-${active}`);
      else input.removeAttribute("aria-activedescendant");
    };
    const choose = (id) => {
      input.value = "";
      close();
      leaveGuard(() => { location.href = `client.html?id=${id}`; });
    };
    input.addEventListener("input", () => { active = 0; draw(); });
    input.addEventListener("focus", draw);
    input.addEventListener("blur", close);
    input.addEventListener("keydown", (e) => {
      if (list.hidden) return;
      if ((e.key === "ArrowDown" || e.key === "ArrowUp") && matches.length) {
        e.preventDefault();
        active = (active + (e.key === "ArrowDown" ? 1 : -1) + matches.length) % matches.length;
        draw();
      } else if (e.key === "Enter" && matches[active]) {
        e.preventDefault();
        choose(matches[active].id);
      } else if (e.key === "Escape") {
        close();
      }
    });
    list.addEventListener("pointerdown", (e) => e.preventDefault()); // keep focus so blur doesn't close it first
    list.addEventListener("click", (e) => { const li = e.target.closest("[data-id]"); if (li) choose(li.dataset.id); });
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

  // The client table, on the dashboard and the Clients page. There a name opens the side panel or the profile.
  function initRoster({ profiles, redrawn }) {
    let filter = "all";

    const row = ({ client, week, avg, percent, status }) => {
      const mood = getMood(client);
      const next = nextUp(client);
      const open = (classes, label, inside) => (profiles ? `<a class="${classes}" href="client.html?id=${client.id}"${label}>${inside}</a>` : `<button class="${classes}" type="button" data-client="${client.id}"${label}>${inside}</button>`);
      return `<li class="client-row ${isArchived(client) ? "archived" : status}">
        <div class="who">${avatar(client)}<div>${open("row-open", "", esc(client.name))}<small>${esc(programText(client))}</small></div></div>
        <div class="today-cell"><span class="cell-name">Today </span>${percent === null ? '<span class="hint">Nothing planned</span>' : `<b>${percent}%</b><span class="bar" aria-hidden="true"><i style="width:${percent}%"></i></span><span class="visually-hidden">done today</span>`}</div>
        <div class="week-cell"><span class="cell-name">Last 7 days </span>${sparkline(week)}<span>${avg === null ? "No data" : `${avg}%`}<span class="visually-hidden"> average</span></span></div>
        <div class="mood-cell" title="${mood.label}"><b class="cell-name">Mood </b>${face(mood)}<span>${mood.label}</span></div>
        ${isArchived(client) ? `<button class="outline" type="button" data-restore="${client.id}" aria-label="Restore ${esc(client.name)}">Restore</button>` : statusTag(status)}
        <div class="seen-cell"><span class="cell-name">Last check-in </span>${ago(lastCheckIn(client))}</div>
        <div class="next-cell"><span class="cell-name">Next up </span>${next ? `${esc(next[0])}, <span class="when">${next[1]}</span>` : '<span class="hint">Nothing planned</span>'}</div>
        ${open("outline view", ` aria-label="View client ${esc(client.name)}"`, 'View<span class="view-more"> client</span>')}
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
      redrawn?.(all);
    };

    $("rosterSearch").value = "";
    $("rosterSearch").addEventListener("input", render);
    $("filters").addEventListener("click", (e) => {
      const button = e.target.closest("button");
      if (!button) return;
      filter = button.dataset.filter;
      pressOnly($("filters"), button);
      render();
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
    return render;
  }

  const initClients = () => initRoster({ profiles: true });

  function initDashboard() {
    const hour = new Date().getHours();
    $("greeting").textContent = `Good ${hour < 12 ? "morning" : hour < 18 ? "afternoon" : "evening"}, Coach Sam`;

    // One line per client: why they need you, and the most useful thing to do about it.
    const attentionRow = ({ client, avg, status, waiting }, endsIn) => {
      const risk = status === "at-risk";
      if (!risk && !waiting && endsIn === null) return "";
      const wrote = getMessages(client).at(-1);
      const why = [
        risk && `<span class="risk">At risk, ${avg}% over 7 days</span>`,
        waiting ? `Wrote ${ago(waiting.at).toLowerCase()}: "${esc(waiting.text)}"` : risk && wrote && `You wrote ${ago(wrote.at).toLowerCase()}`,
        endsIn !== null && (endsIn < 0 ? "Program finished" : `Program ends ${endsIn === 0 ? "today" : `in ${plural(endsIn, "day")}`}`)
      ].filter(Boolean).join(" · ");
      const label = (text) => `aria-label="${text}, ${esc(client.name)}"`;
      const action = waiting ? `<button class="outline" type="button" data-write="reply" data-id="${client.id}" ${label("Reply")}>Reply</button>`
        : risk ? `<button class="outline" type="button" data-write="nudge" data-id="${client.id}" ${label("Nudge")}>Nudge</button>`
        : `<a class="outline" href="client.html?id=${client.id}&amp;tab=program" ${label("Plan next")}>Plan next</a>`;
      return `<li>${avatar(client)}<button class="attention-name" type="button" data-client="${client.id}">${esc(client.name)}</button><p>${why}</p>${action}</li>`;
    };

    const redrawn = (all) => {
      // Say which day the numbers cover, and when they were last worked out.
      $("asOfDate").textContent = `Today, ${fmt(today(), { weekday: "long", month: "long", day: "numeric" })}`;
      $("asOfTime").textContent = `Updated ${new Date().toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}`;
      $("stats").innerHTML = [
        ["Active clients", all.length],
        ["Avg completion this week", `${average(all.map((r) => r.avg)) ?? 0}%`],
        ["At risk", all.filter((r) => r.status === "at-risk").length],
        ["Check-ins waiting", all.filter((r) => r.waiting).length]
      ].map(([label, value]) => `<div><dt>${label}</dt><dd>${value}</dd></div>`).join("");
      const urgency = (r) => (r.status === "at-risk" ? 2 : 0) + (r.waiting ? 1 : 0);
      const rows = [...all].sort((a, b) => urgency(b) - urgency(a)).map((r) => {
        const { start, weeks } = getProgram(r.client);
        const left = daysBetween(today(), addDays(start, weeks * 7 - 1));
        return attentionRow(r, left < 7 ? left : null);
      }).join("");
      $("attentionList").innerHTML = rows || `<li class="all-clear">${all.length ? "Nobody needs you right now. Everyone is on track and answered." : "No active clients right now."}</li>`;
    };

    const render = initRoster({ profiles: false, redrawn });
    const openClient = initPanel(render);

    // Reply and Nudge send a message without leaving the page.
    const write = (client, kind) => {
      const name = firstName(client);
      const waiting = waitingOn(client);
      openSheet({
        title: kind === "reply" ? `Reply to ${name}` : `Nudge ${name}`, submit: "Send", small: true,
        body: `${kind === "reply" && waiting ? `<blockquote>${esc(waiting.text)}<small>${ago(waiting.at)}</small></blockquote>` : ""}
          <div class="field"><label for="quickText">Message</label><textarea id="quickText" rows="4" maxlength="600">${kind === "nudge" ? `Hey ${esc(name)}, checking in. How is this week going? One small thing today still counts.` : ""}</textarea></div>`,
        onSubmit: () => {
          const text = $("quickText").value.trim();
          if (!text) return invalid($("quickText"), "Write a message first.");
          if (!sendMessage(client, text)) return "Couldn't save. This browser's storage is full or blocked.";
          render();
          showUnread();
          toast(`Message to ${name} sent`);
        }
      });
    };
    $("main").addEventListener("click", (e) => {
      const quick = e.target.closest("[data-write]");
      if (quick) { const client = findClient(quick.dataset.id); return client ? write(client, quick.dataset.write) : render(); }
      const button = e.target.closest("[data-client]");
      if (button) findClient(button.dataset.client) ? openClient(button.dataset.client) : render();
    });

    const asked = findClient(new URLSearchParams(location.search).get("client"));
    if (asked) openClient(asked.id);
  }

  /* ----- Client side panel ----- */

  function initPanel(refreshList) {
    const panel = $("clientPanel");
    let client;

    // Tasks, workout and meals the way the client sees them.
    const sections = () => {
      const day = dayOn(client, today());
      const meals = day?.meals?.items ?? [];
      return [
        { title: "Tasks", about: "", items: (day?.tasks?.tasks ?? []).map((t) => ({ id: `t:${t.id}`, title: t.text })) },
        { title: "Workout", about: day?.workout?.name ?? "", empty: day?.rest ? "Rest day" : "", items: (day?.workout?.exercises ?? []).map((x) => ({ id: `x:${x.id}`, title: x.exercise, detail: exerciseText(x) })) },
        { title: "Meals", about: `${mealTotals(meals).protein} g protein`, items: meals.map((m) => ({ id: `m:${m.id}`, title: mealTitle(m), detail: macroText(m) })) }
      ];
    };

    const drawProgress = () => {
      const { done, total, percent } = progress(client);
      const fill = panel.querySelector(".ring-fill");
      fill.style.strokeDashoffset = 100 - (percent ?? 0);
      fill.style.opacity = percent ? 1 : 0; // a round cap would leave a dot at 0%
      panel.querySelector(".ring-text").innerHTML = total
        ? `<strong>${percent}%</strong><span>${done === total ? "Day complete" : `${done} of ${total} done`}</span>`
        : "<span>Nothing<br>planned</span>";
      panel.querySelectorAll("details.fold").forEach((fold) => {
        const boxes = [...fold.querySelectorAll("input")];
        fold.querySelector("[data-count]").textContent = `${boxes.filter((b) => b.checked).length} of ${boxes.length}`;
      });
    };

    const dayHtml = () => {
      const checks = getChecks(client);
      const all = sections();
      if (!all.some((s) => s.items.length || s.empty)) return `<p class="hint">Nothing is planned for today. <a href="client.html?id=${client.id}&amp;tab=program">Plan it</a></p>`;
      return all.map((s) => !s.items.length
        ? `<div class="fold flat"><h3>${s.title}</h3><span>${s.empty || "Nothing planned"}</span></div>`
        : `<details class="fold"><summary>${icon("chevron")}<h3>${s.title}</h3><span><span data-count></span>${s.about ? `, ${esc(s.about)}` : ""}</span></summary>
          ${s.items.map((i) => `<label class="check"><input type="checkbox" value="${esc(i.id)}"${checks.includes(i.id) ? " checked" : ""}><span><b>${esc(i.title)}</b>${i.detail ? `<small>${esc(i.detail)}</small>` : ""}</span></label>`).join("")}</details>`).join("");
    };

    const weekly = () => client.weights.map((value, i, all) => ({ date: addDays(today(), (i - all.length + 1) * 7), value }));
    const drawWeight = () => trend(panel.querySelector(".trend"), weekly(), { name: "Weekly weight", say: pounds });

    const render = () => {
      const { status } = summarize(client);
      const now = client.weights.at(-1);
      const change = Math.round((now - client.weights[0]) * 10) / 10;
      const mood = getMood(client);
      panel.innerHTML = `
        <header class="panel-head">${avatar(client)}<div><h2 id="panelName">${esc(client.name)}</h2><small>${esc(programText(client))}</small></div>
          ${menuHtml(client)}
          <button class="icon-btn" type="button" data-close aria-label="Close">${icon("close")}</button></header>
        <div class="panel-body">
          <div class="panel-links">${isArchived(client) ? '<span class="status hint">Archived</span>' : statusTag(status)}<a class="outline" href="client.html?id=${client.id}">Open full profile</a></div>
          <div class="day-top">
            <div class="ring"><svg viewBox="0 0 200 200" aria-hidden="true"><circle class="ring-track" cx="100" cy="100" r="86"/><circle class="ring-fill" cx="100" cy="100" r="86" pathLength="100"/></svg><div class="ring-text" role="status"></div></div>
            <fieldset class="moods"><legend>Mood today</legend><div>${MOODS.map((m) => `<label class="mood"><input type="radio" name="mood" value="${m.id}"${m === mood ? " checked" : ""}>${face(m)}<span>${m.label}</span></label>`).join("")}</div></fieldset>
          </div>
          <div class="folds">${dayHtml()}</div>
          <section class="block"><div class="block-head"><h3>Weight</h3><p><strong>${now} lb</strong> <span class="hint">${change === 0 ? "no change" : `${change < 0 ? "down" : "up"} ${Math.abs(change)} lb`} since <span class="when">${shortDate(weekly()[0].date)}</span></span></p></div><div class="trend"></div></section>
          <section class="block"><div class="block-head"><h3>Messages</h3><a href="client.html?id=${client.id}&amp;tab=messages">Open conversation</a></div><ul class="thread"></ul></section>
        </div>
        ${composer(client)}`;
      drawThread();
      drawProgress();
    };
    const drawThread = () => { panel.querySelector(".thread").innerHTML = bubbles(client, getMessages(client).slice(-3)); };

    onSend(panel, () => client, () => {
      drawThread();
      const body = panel.querySelector(".panel-body");
      body.scrollTop = body.scrollHeight;
      refreshList();
    });
    panel.addEventListener("change", (e) => {
      if (e.target.name === "mood") {
        saveIn(KEYS.moods, dayKey(client.id), e.target.value);
      } else if (e.target.type === "checkbox") {
        const others = getChecks(client).filter((id) => id !== e.target.value && id !== SAMPLE);
        if (!saveIn(KEYS.log, dayKey(client.id), e.target.checked ? [...others, e.target.value] : others)) e.target.checked = !e.target.checked;
        drawProgress();
      } else return;
      refreshList();
    });
    // Closes the panel and brings the list, stats, attention cards and unread count up to date.
    const leave = () => {
      panel.close();
      refreshList();
      showUnread();
    };
    wireMenu(panel, () => client, {
      archived: (undone) => (undone ? refreshList() : leave()),
      deleted: (target) => { leave(); toast(`${target.name} deleted`); }
    });
    // The backdrop counts as the dialog itself; anything inside is a child element.
    panel.addEventListener("click", (e) => { if (e.target === panel || e.target.closest("[data-close]")) panel.close(); });
    panel.addEventListener("close", () => {
      history.replaceState(null, "", location.pathname);
      // The list was redrawn behind the panel, so put focus back on the matching row.
      (document.querySelector(`.row-open[data-client="${client.id}"]`) ?? $("filters").querySelector('[aria-pressed="true"]')).focus({ preventScroll: true });
    });
    window.addEventListener("resize", () => { if (panel.open) drawWeight(); });

    return (id) => {
      client = findClient(id);
      render();
      if (!panel.open) panel.showModal();
      panel.querySelector(".panel-body").scrollTop = 0;
      drawWeight();
      history.replaceState(null, "", `?client=${id}`);
    };
  }

  /* ================= Client profile ================= */

  const resultsHtml = (client, day, date, score) => {
    const checks = getChecks(client, date, day);
    const sampled = checks.includes(SAMPLE) || !load(KEYS.log, {})[dayKey(client.id, date)];
    // Sample clients sometimes go a little lighter than prescribed.
    const varies = (id, odds) => sampled && rand(`${client.id}|${date}|${id}|actual`) < odds;
    const line = (id, title, asked, got, missed) => {
      const done = checks.includes(id);
      const changed = done && got !== asked;
      return `<tr class="${done ? (changed ? "changed" : "done") : "missed"}"><td><b>${esc(title)}</b>${asked ? `<small>${esc(asked)}</small>` : ""}</td><td>${done ? `<b>${changed ? "Done, changed" : "Done"}</b>${got ? `<small>${esc(got)}</small>` : ""}` : `<b>${missed}</b>`}</td></tr>`;
    };
    const rows = {
      training: (day.workout?.exercises ?? []).map((x) => line(`x:${x.id}`, x.exercise, exerciseText(x), exerciseText(x.weight > 20 && varies(x.id, 0.3) ? { ...x, weight: x.weight - 5 } : x), "Missed")),
      nutrition: (day.meals?.items ?? []).map((m) => line(`m:${m.id}`, mealTitle(m), macroText(m), macroText(m.protein > 15 && varies(m.id, 0.25) ? { ...m, protein: m.protein - 8, carbs: m.carbs + 10 } : m), "Not logged")),
      tasks: (day.tasks?.tasks ?? []).map((t) => line(`t:${t.id}`, t.text, "", "", "Missed"))
    };
    return `<div class="editor-cols review">${PILLARS.map((x) => `<section><h4>${pillarBar(x, score[x[0]], true, x[0] === "training" && day.rest ? "Rest" : "None")}</h4>${rows[x[0]].length
        ? `<table><thead><tr><th scope="col">Prescribed</th><th scope="col">Completed</th></tr></thead><tbody>${rows[x[0]].join("")}</tbody></table>`
        : `<p class="hint">${x[0] === "training" && day.rest ? "Rest day." : "Nothing prescribed."}</p>`}</section>`).join("")}</div>`;
  };

  function initClient() {
    const asked = new URLSearchParams(location.search);
    const client = findClient(asked.get("id"));
    if (!client) {
      $("main").innerHTML = '<h1>Client not found</h1><p class="hint">This client was deleted, or the link is wrong. <a href="clients.html">See all clients</a></p>';
      return;
    }
    document.title = `${client.name} | RIUP Coach`;
    const TABS = [["overview", "Overview"], ["program", "Program"], ["checkins", "Check-ins"], ["messages", "Messages"]];
    let tab = null;
    let range = "program";
    let shownDays = 28;
    let openDate = null;    // the check-in that is unfolded
    let planner = false;    // the calendar is built the first time its tab opens

    const drawHead = () => {
      const p = getProgram(client);
      $("profileHead").innerHTML = `${avatar(client)}
        <div><div class="plan-title"><h1>${esc(client.name)}</h1>${isArchived(client) ? '<span class="info-tag">Archived</span>' : statusTag(summarize(client).status)}</div>
          <p><strong>${esc(p.name)}</strong> · ${placeOf(p)} · <span class="when">${shortDate(p.start)} to ${shortDate(addDays(p.start, p.weeks * 7 - 1))}</span></p></div>
        <div class="actions"><button class="btn${tab === "messages" ? " quiet" : ""}" type="button" data-go="messages">Message</button><button class="btn quiet" type="button" data-go="program">Edit program</button>${menuHtml(client)}</div>`;
      $("tabs").innerHTML = TABS.map(([id, label]) => `<button type="button" role="tab" id="for-${id}" data-go="${id}" aria-controls="tab-${id}" aria-selected="${id === tab}"${id === tab ? "" : ' tabindex="-1"'}>${label}${id === "messages" && isUnread(client) ? '<i class="dot"><span class="visually-hidden"> unread</span></i>' : ""}</button>`).join("");
    };

    /* ----- Overview ----- */

    const weekBars = (p) => Array.from({ length: p.weeks }, (_, w) => {
      const avg = averageScores(pastScores(client, p, w * 7, w * 7 + 7));
      const first = addDays(p.start, w * 7);
      const running = first <= today() && addDays(first, 6) >= today();
      const said = `Week ${w + 1}${running ? " so far" : ""}, ${shortDate(first)} to ${shortDate(addDays(first, 6))}: ${avg.overall === null ? (first > today() ? "upcoming" : "no results") : `${avg.overall}%. ${PILLARS.map(([key, label]) => `${label} ${avg[key] === null ? "none" : `${avg[key]}%`}`).join(", ")}`}`;
      return `<li class="${toneOf(avg.overall)}${running ? " running" : ""}" tabindex="0" role="img" aria-label="${said}"><b>${avg.overall === null ? "" : `${avg.overall}%`}</b><span><i style="height:${avg.overall ?? 0}%"></i></span><small>${w + 1}</small></li>`;
    }).join("");

    const drawWeight = () => {
      const box = $("weightChart");
      const p = getProgram(client);
      const from = { month: addDays(today(), -27), program: p.start, all: "" }[range];
      const points = weighIns(client, from);
      const values = points.map((x) => x.value);
      const [low, high] = [Math.min(...values), Math.max(...values)];
      trend(box, points, { name: "Weight", say: pounds, height: 210, ticks: points.length ? (low === high ? [low] : [low, high]).map((v) => [v, pounds(v)]) : [] });
      const change = points.length ? Math.round((values.at(-1) - values[0]) * 10) / 10 : 0;
      $("weightNow").innerHTML = points.length ? `<strong>${pounds(values.at(-1))}</strong> <span class="hint">${change === 0 ? "no change" : `${change < 0 ? "down" : "up"} ${Math.abs(change)} lb`} since <span class="when">${shortDate(points[0].date)}</span></span>` : "";
      $("ranges").querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", b.dataset.range === range));
    };
    const drawMood = () => {
      const days = checkIns(client).slice(0, 28).reverse();
      trend($("moodChart"), days.map((d) => ({ date: d.date, value: MOODS.indexOf(d.mood) })), { name: "Mood", say: (v) => MOODS[v].label, height: 210, dots: true, ticks: MOODS.map((m, i) => [i, m.label]) });
    };

    const drawOverview = () => {
      const p = getProgram(client);
      const avg = averageScores(pastScores(client, p));
      $("tab-overview").innerHTML = `<div class="overview">
        <section><h2>Program progress</h2>
          ${avg.overall === null ? `<p class="hint">${p.start > today() ? `${esc(p.name)} starts <span class="when">${shortDate(p.start)}</span>. ` : ""}Progress shows up after the first full day.</p>`
            : `<div class="since"><p><strong class="big">${avg.overall}%</strong><span class="hint">average since day 1, <span class="when">${shortDate(p.since > p.start ? p.since : p.start)}</span></span></p><div class="averages">${PILLARS.map((x) => pillarBar(x, avg[x[0]], true)).join("")}</div></div>`}
        </section>
        <section><h2>Week by week</h2><div class="week-chart"><ol>${weekBars(p)}</ol><div class="tip" hidden></div></div></section>
        <section><div class="section-head"><h2>Weight</h2><div class="segments small" id="ranges" role="group" aria-label="Period">${[["month", "4 weeks"], ["program", "Program"], ["all", "All"]].map(([id, label]) => `<button type="button" data-range="${id}">${label}</button>`).join("")}</div></div>
          <p id="weightNow"></p><div class="trend" id="weightChart"></div></section>
        <section><div class="section-head"><h2>Mood over time</h2></div><p class="hint">The last 4 weeks of check-ins</p><div class="trend" id="moodChart"></div></section>
      </div>`;
      drawWeight();
      drawMood();
    };
    // Week bars share one tooltip.
    const weekTip = (e) => {
      const chart = $("tab-overview").querySelector(".week-chart");
      if (!chart) return;
      const tip = chart.querySelector(".tip");
      const bar = ["pointerover", "focusin"].includes(e.type) && e.target.closest(".week-chart li");
      tip.hidden = !bar;
      if (!bar) return;
      tip.textContent = bar.getAttribute("aria-label");
      const half = tip.offsetWidth / 2;
      tip.style.left = `${Math.min(Math.max(bar.offsetLeft + bar.offsetWidth / 2, half), Math.max(chart.clientWidth - half, half))}px`;
    };
    ["pointerover", "pointerleave", "focusin", "focusout"].forEach((type) => $("tab-overview").addEventListener(type, weekTip));
    $("tab-overview").addEventListener("click", (e) => {
      const button = e.target.closest("[data-range]");
      if (!button) return;
      range = button.dataset.range;
      drawWeight();
    });

    /* ----- Check-ins ----- */

    const drawCheckIns = () => {
      const days = checkIns(client);
      const shown = days.slice(0, shownDays);
      const row = (d) => {
        const open = d.date === openDate;
        return `<li class="checkin${open ? " open" : ""}" data-date="${d.date}">
          <button type="button" aria-expanded="${open}">
            <span class="ci-day"><b class="when">${dayDate(d.date)}</b><small>${d.date === today() ? "Today, so far" : `${esc(d.program.name)}, week ${d.week}`}</small></span>
            <strong class="ci-score">${d.score.overall}%</strong>
            <span class="ci-pillars">${PILLARS.map((x) => pillarBar(x, d.score[x[0]], false, x[0] === "training" && d.day.rest ? "Rest" : "None")).join("")}</span>
            <span class="mood-cell">${face(d.mood)}${d.mood.label}</span>
            <span class="ci-weight">${d.weight === null ? '<span class="hint">No weight</span>' : pounds(d.weight)}</span>
            <span class="ci-note">${d.note ? `"${esc(d.note)}"` : `<span class="hint">${d.date === today() ? "No note yet" : "No note"}</span>`}</span>
            ${icon("chevron")}
          </button>${open ? `<div class="ci-results">${resultsHtml(client, d.day, d.date, d.score)}</div>` : ""}</li>`;
      };
      $("tab-checkins").innerHTML = days.length ? `<div class="checkin-head" aria-hidden="true"><span>Day</span><span>Score</span><span class="ci-pillars"><span>Training</span><span>Nutrition</span><span>Tasks</span></span><span>Mood</span><span>Weight</span><span>Note</span></div>
        <ul class="checkins">${shown.map(row).join("")}</ul>
        ${days.length > shown.length ? `<button class="link" type="button" data-more>Show ${Math.min(28, days.length - shown.length)} older days</button>` : ""}`
        : '<p class="hint">Check-ins show up here once the program starts.</p>';
    };
    $("tab-checkins").addEventListener("click", (e) => {
      if (e.target.closest("[data-more]")) {
        const next = shownDays;
        shownDays += 28;
        drawCheckIns();
        return $("tab-checkins").querySelectorAll(".checkin > button")[next].focus({ preventScroll: true });
      }
      const date = e.target.closest(".checkin > button")?.parentElement.dataset.date;
      if (!date) return;
      openDate = openDate === date ? null : date;
      drawCheckIns();
      $("tab-checkins").querySelector(`[data-date="${date}"] > button`).focus({ preventScroll: true });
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

    const drawProgram = () => {
      if (!planner) { planner = true; initPrograms({ fixed: client, changed: drawHead }); }
    };
    const DRAW = { overview: drawOverview, program: drawProgram, checkins: drawCheckIns, messages: drawMessages };
    const show = (next) => {
      tab = next;
      TABS.forEach(([id]) => { $(`tab-${id}`).hidden = id !== tab; });
      DRAW[tab](); // before the header, so opening Messages also clears its unread mark
      drawHead();
      history.replaceState(null, "", `?id=${client.id}${tab === "overview" ? "" : `&tab=${tab}`}`);
    };
    // Unsaved edits in the day editor get their question before the tab changes.
    const go = (next, then) => (next === tab ? then?.() : leaveGuard(() => { show(next); then?.(); }));

    $("main").addEventListener("click", (e) => {
      const button = e.target.closest("[data-go]");
      if (!button) return;
      const next = button.dataset.go;
      const fromTabs = button.getAttribute("role") === "tab";
      go(next, () => (next === "messages" && !fromTabs ? $("messageText") : $(`for-${next}`)).focus({ preventScroll: true }));
    });
    $("tabs").addEventListener("keydown", (e) => {
      const at = TABS.findIndex(([id]) => id === tab);
      const to = { ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: TABS.length - 1 }[e.key];
      if (to === undefined) return;
      e.preventDefault();
      const next = TABS[(to + TABS.length) % TABS.length][0];
      go(next, () => $(`for-${next}`).focus());
    });
    wireMenu($("profileHead"), () => client, { archived: drawHead, deleted: () => { location.href = "clients.html"; } });
    window.addEventListener("resize", () => { if (tab === "overview") { drawWeight(); drawMood(); } });

    show(TABS.some(([id]) => id === asked.get("tab")) ? asked.get("tab") : "overview");
    keepFresh(() => {
      if (!findClient(client.id)) { location.href = "clients.html"; return; } // deleted in another tab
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
  const row = (kind, item, main, cells = "") => `<li class="item-row ${kind}" data-id="${item?.id ?? newId()}"${item?.id ? "" : " data-new"}>
      <button class="grip" type="button" data-grip aria-label="Reorder. Drag, or use the up and down arrow keys" title="Drag to reorder">${icon("grip")}</button>
      <div class="row-main">${main}</div>${cells}
      <button class="icon-btn" type="button" data-remove aria-label="Remove">${icon("close")}</button></li>`;
  const text = (name, value, max, label) => `<input type="text" data-f="${name}" maxlength="${max}" aria-label="${label}" placeholder="${label}" value="${esc(value ?? "")}">`;

  // read() returns { item }, { error, input }, or null for a new row nobody has filled in.
  const ROWS = {
    exercises: {
      add: "Add exercise", none: "No exercises.",
      html: (x) => row("exercises", x, text("exercise", x?.exercise, 60, "Exercise"),
        cell("Sets", "sets", x ? x.sets : 3, 'type="number" min="1" max="20" inputmode="numeric"')
        + cell("Reps", "reps", x ? x.reps : 10, 'type="text" maxlength="12"')
        + cell("Weight, lb", "weight", x?.weight, 'type="number" min="0" max="2000" step="any" inputmode="decimal" placeholder="lb"')),
      read: (f, isNew, id) => {
        const item = { id, exercise: f("exercise").value.trim(), sets: numberIn(f("sets"), 1, 20), reps: f("reps").value.trim(), weight: numberIn(f("weight"), 0, 2000, false) };
        if (!item.exercise) return isNew && item.weight === null ? null : { error: "Every exercise needs a name.", input: f("exercise") };
        if (!item.sets) return { error: "Sets must be a whole number from 1 to 20.", input: f("sets") };
        if (!item.reps) return { error: "Add reps for every exercise.", input: f("reps") };
        if (Number.isNaN(item.weight)) return { error: "Weight must be from 0 to 2,000 lb, or blank.", input: f("weight") };
        return { item };
      }
    },
    meals: {
      add: "Add meal", none: "No meals.",
      html: (m) => row("meals", m, text("label", m ? m.label : "Meal", 24, "Meal name") + text("food", m?.food, 80, "Food"),
        MACROS.map(([key, label]) => cell(`${label}, g`, key, m?.[key], 'type="number" min="0" max="500" inputmode="numeric" placeholder="g"')).join("")),
      read: (f, isNew, id) => {
        const item = { id, label: f("label").value.trim(), food: f("food").value.trim() };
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
      add: "Add task", none: "No tasks.",
      html: (t) => row("tasks", t, text("text", t?.text, 80, "Task")),
      read: (f, isNew, id) => {
        const item = { id, text: f("text").value.trim() };
        return item.text ? { item } : isNew ? null : { error: "A task can't be blank. Use the X to remove it.", input: f("text") };
      }
    }
  };
  // Column names sit once above each list. The stylesheet hides them while the list is empty.
  const HEADS = { exercises: ["Sets", "Reps", "Weight"], meals: MACROS.map(([, label]) => label) };
  const rowList = (kind, items) => `<div class="row-table">${HEADS[kind] ? `<div class="col-heads ${kind}" aria-hidden="true">${HEADS[kind].map((label) => `<span>${label}</span>`).join("")}</div>` : ""}<ul class="rows" data-rows="${kind}">${items.map((x) => ROWS[kind].html(x)).join("")}</ul><button class="link add" type="button" data-add="${kind}">${ROWS[kind].add}</button></div>`;

  // Reads a list of rows. Rows with a mistake are left out and reported, unless flag is false.
  const readRows = (root, kind, flag = true) => {
    const items = [];
    let problem = null;
    root.querySelectorAll(`[data-rows="${kind}"] > .item-row`).forEach((el) => {
      if (flag) el.querySelectorAll("[aria-invalid]").forEach((input) => input.removeAttribute("aria-invalid"));
      const result = ROWS[kind].read((name) => el.querySelector(`[data-f="${name}"]`), "new" in el.dataset, el.dataset.id);
      if (!result) return;
      if (result.item) return items.push(result.item);
      if (flag) result.input.setAttribute("aria-invalid", "true");
      problem ??= result.error;
    });
    return { items, error: problem };
  };

  // Adding, removing and reordering rows anywhere inside root. changed(input) runs after every edit.
  const wireRows = (root, changed) => {
    root.addEventListener("click", (e) => {
      const add = e.target.closest("[data-add]");
      if (add) {
        const list = add.parentElement.querySelector(`[data-rows="${add.dataset.add}"]`);
        list.insertAdjacentHTML("beforeend", ROWS[add.dataset.add].html());
        const input = list.lastElementChild.querySelector(add.dataset.add === "meals" ? '[data-f="food"]' : "input");
        input.focus();
      } else if (e.target.closest("[data-remove]")) {
        const item = e.target.closest(".item-row");
        const button = item.parentElement.parentElement.querySelector("[data-add]");
        item.remove();
        changed();
        button.focus();
      }
    });
    root.addEventListener("input", (e) => { if (e.target.closest(".item-row")) changed(e.target); });
    root.addEventListener("keydown", (e) => {
      const grip = e.target.closest("[data-grip]");
      if (!grip || (e.key !== "ArrowUp" && e.key !== "ArrowDown")) return;
      e.preventDefault();
      const item = grip.closest(".item-row");
      const other = e.key === "ArrowUp" ? item.previousElementSibling : item.nextElementSibling;
      if (!other) return;
      e.key === "ArrowUp" ? other.before(item) : other.after(item);
      grip.focus();
      changed();
    });
    root.addEventListener("pointerdown", (e) => {
      const grip = e.target.closest("[data-grip]");
      if (!grip || e.button) return;
      e.preventDefault();
      const item = grip.closest(".item-row");
      const list = item.parentElement;
      const order = () => [...list.children].map((el) => el.dataset.id).join();
      const before = order();
      item.classList.add("moving");
      const move = (ev) => {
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
        if (order() !== before) changed();
      };
      document.addEventListener("pointermove", move);
      document.addEventListener("pointerup", stop);
      document.addEventListener("pointercancel", stop);
    });
  };

  /* ================= Template library ================= */

  const KINDS = [
    { id: "days", one: "day", label: "Days" },
    { id: "workouts", one: "workout", label: "Workouts" },
    { id: "meals", one: "meal plan", label: "Meals" },
    { id: "tasks", one: "task list", label: "Tasks" }
  ];

  const templateSummary = (kind, t, library) => {
    if (kind === "workouts") return `${plural(t.exercises.length, "exercise")}: ${t.exercises.map((x) => x.exercise).join(", ")}`;
    if (kind === "meals") return `${mealsLine(t.items)}, ${calories(mealTotals(t.items)).toLocaleString()} calories`;
    if (kind === "tasks") return `${plural(t.tasks.length, "task")}: ${t.tasks.map((x) => x.text).join(", ")}`;
    return [t.workout === "rest" ? "Rest" : find(library.workouts, t.workout)?.name, find(library.meals, t.meals)?.name, find(library.tasks, t.tasks)?.name].filter(Boolean).join(", ") || "Empty";
  };

  // Create, edit, duplicate and delete templates. changed() redraws whatever is showing them.
  function templateTools(changed) {
    const store = (kind, change) => {
      const library = getLibrary();
      change(library[kind]);
      const ok = save(KEYS.library, library);
      changed();
      return ok;
    };
    const select = (id, label, items, value, extra = "") => `<div class="field"><label for="${id}">${label}</label><select id="${id}"><option value="">None</option>${extra}${items.map((i) => `<option value="${i.id}"${i.id === value ? " selected" : ""}>${esc(i.name)}</option>`).join("")}</select></div>`;
    const blank = [undefined];

    const rowsForm = (kind, key, items, missing) => ({
      html: rowList(kind, items),
      read: (form) => {
        const { items: rows, error } = readRows(form, kind);
        return error ? { error } : rows.length ? { [key]: rows } : { error: missing };
      }
    });
    const FORMS = {
      workouts: (t) => {
        const form = rowsForm("exercises", "exercises", t?.exercises ?? blank, "Add at least one exercise.");
        return { ...form, html: `${form.html}<p class="hint">Reps can be a number, a range or a time, like 8, 8-10 or 45 sec. Leave weight blank for bodyweight.</p>` };
      },
      tasks: (t) => rowsForm("tasks", "tasks", t?.tasks ?? blank, "Add at least one task."),
      meals: (t) => {
        const form = rowsForm("meals", "items", t?.items ?? [], "Fill in at least one meal.");
        return {
          ...form,
          html: `${form.html}<p class="hint" data-total></p>`,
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
      },
      days: (t) => {
        const library = getLibrary();
        return {
          html: select("dayWorkout", "Workout", library.workouts, t?.workout, `<option value="rest"${t?.workout === "rest" ? " selected" : ""}>Rest day</option>`)
            + select("dayMeals", "Meals", library.meals, t?.meals) + select("dayTasks", "Tasks", library.tasks, t?.tasks),
          read: () => {
            const day = { workout: $("dayWorkout").value, meals: $("dayMeals").value, tasks: $("dayTasks").value };
            return Object.values(day).some(Boolean) ? day : { error: "Pick at least one thing for the day." };
          }
        };
      }
    };

    return {
      edit(kind, template) {
        const form = FORMS[kind](template);
        const one = find(KINDS, kind).one;
        openSheet({
          title: `${template ? "Edit" : "New"} ${one}`, submit: template ? "Save changes" : `Create ${one}`,
          body: `<div class="field"><label for="tplName">Name</label><input id="tplName" type="text" maxlength="40" autocomplete="off" value="${esc(template?.name ?? "")}"></div><div>${form.html}</div><p class="hint">Days already on a program keep the version they have.</p>`,
          setup: (el) => {
            form.setup?.(el);
            form.total?.(el);
            wireRows(el, () => form.total?.(el));
          },
          onSubmit: (el) => {
            const name = $("tplName").value.trim();
            if (!name) return invalid($("tplName"), "Give it a name.");
            const { error, ...data } = form.read(el);
            if (error) return error;
            const next = { id: template?.id ?? newId(), name, ...data };
            const ok = store(kind, (list) => {
              const i = list.findIndex((x) => x.id === next.id);
              if (i < 0) list.unshift(next);
              else list[i] = next;
            });
            if (!ok) return "Couldn't save. This browser's storage is full or blocked.";
            toast(`${name} saved`);
          }
        });
      },
      duplicate(kind, template) {
        const copy = { ...clone(template), id: newId(), name: `${template.name} copy`.slice(0, 40) };
        if (kind !== "days") (copy.exercises ?? copy.items ?? copy.tasks).forEach((x) => { x.id = newId(); });
        if (store(kind, (list) => list.splice(list.findIndex((x) => x.id === template.id) + 1, 0, copy))) toast(`${copy.name} created`);
      },
      remove(kind, template) {
        const index = getLibrary()[kind].findIndex((x) => x.id === template.id);
        if (store(kind, (list) => list.splice(index, 1))) toast(`${template.name} deleted`, () => store(kind, (list) => list.splice(index, 0, template)));
      }
    };
  }

  /* ================= Programs ================= */

  const plannerHtml = (fixed) => `<div class="plan-main">
          <div class="page-head">
${fixed ? '<h2 class="visually-hidden">Program</h2>' : `<div class="title-row">
              <h1>Programs</h1>
              <div class="segments small" id="planMode" role="group" aria-label="What to plan">
                <button type="button" data-mode="clients" aria-pressed="true">Client programs</button>
                <button type="button" data-mode="templates" aria-pressed="false">Templates</button>
              </div>
            </div>`}
            <div class="actions">
              <button class="btn quiet phone-only" id="drawerToggle" type="button" aria-expanded="false" aria-controls="drawer">Library</button>
              <button class="btn quiet" id="undo" type="button" disabled>Undo</button>
              <button class="btn quiet" id="saveTemplate" type="button">Save as template</button>
              <button class="btn" id="newProgram" type="button">New program</button>
              <button class="btn" id="assign" type="button" hidden>Assign to client</button>
            </div>
          </div>
          <section class="plan-card" id="planCard" aria-labelledby="planTitle">
            <div class="plan-who">
              <span id="planPhoto" hidden></span>
              <div>
                <div class="plan-title"><h2 id="planTitle"></h2><span class="info-tag" id="planTag"></span></div>
                <div id="planAbout"></div>
                <div class="plan-acts">
                  <label class="outline switch" id="planSwitchBox"><span aria-hidden="true">Switch</span><svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg><select id="planSwitch" aria-label="Switch client or template"></select></label>
                  <button class="outline" id="editDetails" type="button">Edit details</button>
                  <button class="link" id="deleteTemplate" type="button" hidden>Delete template</button>
                </div>
              </div>
            </div>
            <div class="plan-numbers" id="planNumbers">
              <p id="summary"></p>
              <div class="averages" id="averages" role="group" aria-label="Program averages so far"></div>
            </div>
          </section>
          <div class="weeks" id="weeks"></div>
        </div>
        <aside class="drawer" id="drawer" aria-labelledby="drawerTitle">
          <div class="drawer-head"><h2 id="drawerTitle">Library</h2><button class="icon-btn phone-only" id="drawerClose" type="button" aria-label="Close library"></button></div>
          <div class="segments small" id="sideTabs" role="group" aria-label="Template type"></div>
          <p class="hint">Drag onto a day, or select one and then pick days.</p>
          <button class="btn quiet" id="newTemplate" type="button"></button>
          <div class="tpl-list" id="sideList"></div>
        </aside>
        <div class="brush" id="brush" role="status" hidden></div>`;

  // fixed: the one client whose calendar this is, on their profile. changed: runs after every redraw there.
  function initPrograms({ fixed = null, changed } = {}) {
    $("planner").innerHTML = plannerHtml(!!fixed);
    // The calendar shows either a client's program or a template, which has no client and no dates.
    const asked = new URLSearchParams(location.search);
    const last = load(KEYS.planning, "");
    const lastTemplate = last.startsWith("template:") ? last.slice(9) : null;
    let client = fixed ?? findClient(asked.get("client")) ?? find(activeClients(), last);
    let templateId = asked.get("template") ?? lastTemplate;
    let mode = fixed || asked.has("client") ? "clients" : "templates"; // Programs opens on templates
    let tab = "workouts";
    let brush = null;      // what the next clicked days receive: { kind, id, name } or { kind: "copy", day, name }
    let clipboard = null;  // last copied day, kept after the brush is put away
    let closed = new Set();
    let showEarlier = false; // finished weeks before the last two
    let openDay = null;    // index of the day in the editor
    let editPast = false;  // a past day opens as a review; this switches it to editing
    let draftDay = null;   // the day the editor was last drawn from
    let baseline = "";     // what the editor held when it matched the saved day
    let dirty = false;     // the editor holds changes that aren't saved
    let dragging = null;
    const undoStack = [];
    const weeksBox = $("weeks");
    const narrow = matchMedia("(max-width: 720px)");

    $("drawerClose").innerHTML = icon("close");
    // Null when there is nothing to show: no active clients, or no templates.
    const program = () => (mode === "templates" ? find(getStarters(), templateId) : client && getProgram(client));
    const onScreen = () => (mode === "templates" ? `templates:${templateId}` : `clients:${client?.id}`); // its value in the Switch menu
    const saveCurrent = (next) => (mode === "templates" ? putTemplate(next) : saveProgram(client, next));
    // A template's days have no date, so they go by their place in the program.
    const dateIn = (p, i) => (p.start ? addDays(p.start, i) : null);
    const dayName = (p, i, options) => (p.start ? fmt(dateIn(p, i), options) : `Week ${Math.floor(i / 7) + 1} Day ${(i % 7) + 1}`);
    const SHORT_DAY = { weekday: "short", month: "short", day: "numeric" };
    const LONG_DAY = { weekday: "long", month: "long", day: "numeric" };

    // Falls back to the first client or template when the one on screen has been removed.
    const settle = () => {
      const was = mode === "templates" ? templateId : client?.id;
      client = (client && findClient(client.id)) ?? (fixed ? null : activeClients()[0]) ?? null;
      const templates = getStarters();
      if (!find(templates, templateId)) templateId = templates[0]?.id ?? null;
      if (was !== (mode === "templates" ? templateId : client?.id)) { dirty = false; resetView(); }
    };
    const remember = () => {
      if (fixed) return;
      if (mode === "templates") save(KEYS.planning, `template:${templateId}`);
      else if (client) save(KEYS.planning, client.id);
      history.replaceState(null, "", mode === "templates" ? `?template=${templateId}` : client ? `?client=${client.id}` : location.pathname);
    };
    const showProgram = (nextMode, next) => {
      mode = nextMode;
      if (mode === "templates") templateId = next ?? templateId;
      else client = next ?? client;
      settle();
      remember();
      resetView();
      render();
    };
    const emptyDay = () => ({ rest: false, workout: null, meals: null, tasks: null });

    /* ----- Editing: every change goes through commit, so it is saved and can be undone ----- */

    // Returns false only when the browser refused to save.
    const commit = (change, message) => {
      const before = clone(program());
      const next = clone(before);
      change(next);
      next.days = next.days.map((d) => (isBlank(d) ? null : d));
      if (JSON.stringify(before) === JSON.stringify(next)) return true;
      if (!saveCurrent(next)) { render(); return false; }
      undoStack.push({ mode, client, templateId, program: before });
      if (undoStack.length > 40) undoStack.shift();
      render();
      if (message) toast(message, undo);
      return true;
    };
    const undo = () => undoStack.length && guard(() => {
      const step = undoStack.pop();
      if (step.mode === "clients" && !findClient(step.client.id)) return render(); // deleted since
      const moved = step.mode !== mode || (mode === "templates" ? step.templateId !== templateId : step.client !== client) || step.program.start !== program()?.start;
      ({ mode, client, templateId } = step);
      saveCurrent(step.program);
      if (step.kept) dropKept(client);
      if (moved) { remember(); resetView(); }
      render();
    });

    // A day with an item from the library or the clipboard added to it.
    const withItem = (old, item) => {
      const library = getLibrary();
      if (item.kind === "copy") return clone(item.day);
      if (item.kind === "days") return buildDay(library, find(library.days, item.id));
      const day = clone(old) ?? emptyDay();
      if (item.kind === "rest") { day.rest = true; day.workout = null; }
      else if (item.kind === "workouts") { day.rest = false; day.workout = clone(find(library.workouts, item.id)); }
      else day[item.kind] = clone(find(library[item.kind], item.id));
      return day;
    };
    const apply = (i, item) => {
      // The day in the editor only changes through its draft.
      if (i === openDay) {
        const draft = readDraft();
        if (draft) drawDraft(withItem(draft.day, item));
        return;
      }
      commit((p) => { p.days[i] = withItem(p.days[i], item); });
      focusDay(i);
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
      const draft = dirty && i === openDay ? readDraft() : { day: program().days[i] };
      if (!draft) return;
      const { day } = draft;
      if (isBlank(day)) return toast("That day is empty, so there's nothing to copy.");
      clipboard = { kind: "copy", day: clone(day), name: dayName(program(), i, SHORT_DAY) };
      setBrush(clipboard);
      focusDay(i);
    };

    /* ----- Drawing ----- */

    const isPast = (p, i) => !!p.start && dateIn(p, i) < today();

    const dayCell = (p, i) => {
      const day = p.days[i];
      const date = dateIn(p, i);
      const isToday = date === today();
      const past = isPast(p, i);
      const name = dayName(p, i, SHORT_DAY);
      const score = past ? scoreDay(client, date, p) : null;
      const training = day?.workout && [day.workout.name, plural(day.workout.exercises.length, "exercise")];
      const meals = day?.meals?.items ?? [];
      const tasks = day?.tasks?.tasks ?? [];
      const lines = [
        training && ["train", `<b>${esc(training[0])}</b> <span>${training[1]}</span>`, training.join(", ")],
        meals.length && ["eat", `<span>${mealsLine(meals)}</span>`, mealsLine(meals)],
        tasks.length && ["tasks", `<span>${plural(tasks.length, "task")}</span>`, plural(tasks.length, "task")]
      ].filter(Boolean);
      const spoken = [day?.rest && "Rest day", ...lines.map((l) => l[2]), score?.overall != null && `${score.overall}% done`].filter(Boolean).join(", ") || "nothing planned";
      const results = score && score.overall !== null;
      const classes = ["day", !day && "blank", day?.rest && "rest", isToday && "today", past && "past", i === openDay && "open"].filter(Boolean).join(" ");
      return `<div class="${classes}" data-i="${i}">
        <button class="day-main" type="button" aria-expanded="${i === openDay}" aria-label="${name}${isToday ? ", today" : ""}: ${esc(spoken)}">
          <span class="day-date">${date ? `${fmt(date, { weekday: "short" })} ${toDate(date).getDate()}` : `Day ${(i % 7) + 1}`}${isToday ? ' <span class="today-tag">Today</span>' : ""}</span>
          ${day?.rest ? '<span class="rest-mark">Rest</span>' : ""}
          ${results ? `${day.workout ? `<b class="past-name">${esc(day.workout.name)}</b>` : ""}<span class="overall">${score.overall}%</span>${PILLARS.map((x) => pillarBar(x, score[x[0]], false, x[0] === "training" && day.rest ? "Rest" : "None")).join("")}`
            : lines.map(([symbol, html]) => `<span class="line">${icon(symbol)}<span>${html}</span></span>`).join("") + (past && day ? '<span class="hint">No results</span>' : "")}
        </button>
        <div class="day-tools"><button type="button" data-act="copy" aria-label="Copy ${name}" title="Copy day">${icon("copy")}</button></div>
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
        ${open && w < p.weeks - 1 ? `<button class="outline" type="button" data-dup aria-label="Duplicate week ${w + 1} to week ${w + 2}">Duplicate to week ${w + 2}</button>` : ""}
      </div>`;
    };

    // The card at the top: who or what is on screen, where it is in its run, and its numbers.
    const renderCard = (p) => {
      const isTemplate = mode === "templates";
      $("planPhoto").innerHTML = isTemplate || fixed ? "" : avatar(client);
      $("planPhoto").hidden = !$("planPhoto").innerHTML;
      $("planTitle").textContent = isTemplate || fixed ? p.name : client.name;
      $("planTag").hidden = !isTemplate && (fixed || !isArchived(client));
      $("planTag").textContent = isTemplate ? "Template" : "Archived";
      if (isTemplate) $("planAbout").innerHTML = `<p>${p.weeks} weeks</p>`;
      else {
        const end = addDays(p.start, p.weeks * 7 - 1);
        $("planAbout").innerHTML = `${fixed ? "" : `<p class="plan-program">${esc(p.name)}</p>`}<p>${placeOf(p)} · <span class="when">${shortDate(p.start)} to ${shortDate(end)}</span></p>`;
      }
      const counts = Array.from({ length: p.weeks }, (_, w) => p.days.slice(w * 7, w * 7 + 7).filter((d) => d?.workout).length);
      const [low, high] = [Math.min(...counts), Math.max(...counts)];
      const unplanned = p.days.filter((d) => !d).length;
      $("summary").innerHTML = [
        `${low === high ? low : `${low} to ${high}`} ${high === 1 ? "workout" : "workouts"} per week`,
        `${p.weeks} weeks`,
        plural(p.days.filter((d) => d?.rest).length, "rest day"),
        unplanned && `${plural(unplanned, "day")} not planned`
      ].filter(Boolean).map((part) => `<span>${part}</span>`).join(" · ");
      if (!p.start) { $("averages").innerHTML = ""; return; }
      const avg = averageScores(pastScores(client, p));
      $("averages").innerHTML = avg.overall === null ? '<span class="hint">Averages show up after the first day.</span>'
        : `<span class="averages-label">Average so far</span>${PILLARS.map((x) => pillarBar(x, avg[x[0]], true)).join("")}`;
    };

    // How many finished weeks come before the two most recent ones.
    const earlierWeeks = (p) => Math.max(0, Array.from({ length: p.weeks }, (_, w) => w).filter((w) => isPast(p, w * 7 + 6)).length - 2);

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
      if (follow) section.scrollIntoView({ block: "nearest", behavior: still ? "auto" : "smooth" });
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

    const setOptions = (select, html, value) => {
      if (select.dataset.html !== html) { select.innerHTML = html; select.dataset.html = html; }
      select.value = value;
    };

    function render() {
      draw();
      changed?.();
    }
    function draw() {
      settle();
      const p = program();
      const isTemplate = mode === "templates";
      weeksBox.style.minHeight = "";
      const editing = dirty ? $("dayEditor") : null; // unsaved edits stay on screen, exactly as typed
      if (openDay !== null && openDay >= (p?.days.length ?? 0)) openDay = null;

      $("planMode")?.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", b.dataset.mode === mode));
      const group = (label, options) => (options ? `<optgroup label="${label}">${options}</optgroup>` : "");
      const choices = group("Clients", listedClients(client).map((c) => `<option value="clients:${c.id}">${esc(c.name)}${isArchived(c) ? " (archived)" : ""}</option>`).join(""))
        + group("Templates", getStarters().map((t) => `<option value="templates:${t.id}">${esc(t.name)}</option>`).join(""));
      setOptions($("planSwitch"), choices, p ? onScreen() : null);
      $("planSwitchBox").hidden = !choices || !!fixed;
      $("editDetails").hidden = $("planNumbers").hidden = !p;
      $("saveTemplate").hidden = isTemplate || !p;
      $("assign").hidden = $("deleteTemplate").hidden = !isTemplate || !p;
      $("newProgram").classList.toggle("quiet", !!fixed || (isTemplate && !!p)); // one main action per screen
      $("undo").disabled = !undoStack.length;
      if (!p) {
        dirty = false;
        $("planPhoto").hidden = $("planTag").hidden = true;
        $("planTitle").textContent = isTemplate ? "No templates" : "No active clients";
        $("planAbout").textContent = "";
        weeksBox.innerHTML = `<p class="hint">${isTemplate ? "No templates yet. Use New program to start one." : "No active clients. Invite someone, restore an archived client, or work on a template."}</p>`;
        return;
      }
      renderCard(p);
      const earlier = earlierWeeks(p);
      weeksBox.innerHTML = (earlier ? `<button class="link earlier" type="button" data-earlier aria-expanded="${showEarlier}">${showEarlier ? "Hide" : "Show"} earlier weeks</button>` : "")
        + Array.from({ length: p.weeks }, (_, w) => {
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
    }
    // Only the current week starts open. A template, or a program that hasn't started, opens on week 1.
    const resetView = () => {
      const p = program();
      openDay = null;
      editPast = false;
      showEarlier = false;
      const weeks = Array.from({ length: p?.weeks ?? 0 }, (_, w) => w);
      const start = weeks.find((w) => isCurrent(p, w)) ?? (p && (!p.start || p.start > today()) ? 0 : null);
      closed = new Set(weeks.filter((w) => w !== start));
    };

    /* ----- Day editor ----- */

    const editorHtml = (p, i, day = p.days[i]) => {
      const date = dateIn(p, i);
      const past = isPast(p, i);
      const review = past && !editPast && day;
      const button = (act, label) => `<button class="link" type="button" data-do="${act}">${esc(label)}</button>`;
      return `<section class="editor" id="dayEditor" data-i="${i}" data-rest="${!!day?.rest}" tabindex="-1" aria-label="${dayName(p, i, SHORT_DAY)}">
        <header><h3>${dayName(p, i, LONG_DAY)}</h3>
          <div class="editor-actions">
            ${review ? button("edit", "Edit prescribed") : past && day ? button("review", "Show results") : ""}
            ${day ? button("copy", "Copy day") : ""}${clipboard ? button("paste", `Paste ${clipboard.name}`) : ""}
            ${day?.rest ? button("unrest", "Remove rest day") : button("rest", "Mark as rest day")}${day ? button("clear", "Clear day") : ""}
            <button class="icon-btn" type="button" data-do="close" aria-label="Close day editor">${icon("close")}</button>
          </div></header>
        ${review ? reviewHtml(p, day, date) : `${formHtml(day)}
          <footer class="editor-foot"><span class="draft-state" role="status"></span><button class="btn quiet" type="button" data-do="cancel">Cancel</button><button class="btn" type="button" data-do="save" disabled>Save changes</button></footer>`}
      </section>`;
    };

    const formHtml = (day) => `<div class="editor-cols">
        <section><h4>${icon("train")}Workout</h4>${day?.rest ? '<p class="hint">Rest day. Adding an exercise turns it into a training day.</p>' : ""}
          <input class="workout-name" type="text" data-name maxlength="40" aria-label="Workout name" placeholder="Workout name" value="${esc(day?.workout?.name ?? "")}"${day?.workout ? "" : " hidden"}>
          ${rowList("exercises", day?.workout?.exercises ?? [])}</section>
        <section><h4>${icon("eat")}Meals <span class="hint" data-macros></span></h4>${rowList("meals", day?.meals?.items ?? [])}</section>
        <section><h4>${icon("tasks")}Tasks</h4>${rowList("tasks", day?.tasks?.tasks ?? [])}</section>
      </div><p class="error" role="alert"></p>`.replace("data-macros></span>", `data-macros>${day?.meals ? macroText(mealTotals(day.meals.items)) : ""}</span>`);

    const reviewHtml = (p, day, date) => {
      const score = scoreDay(client, date, p);
      if (!score) return '<p class="hint">No results for this day. It was planned after the date had passed.</p>';
      const mood = moodOn(client, date, score);
      const note = noteOn(client, date, score);
      return `<div class="feedback"><strong class="overall">${score.overall ?? 0}%</strong><span class="mood-cell">${face(mood)}${mood.label}</span><p>${note ? `"${esc(note)}"` : '<span class="hint">No note from the client.</span>'}</p></div>
        ${resultsHtml(client, day, date, score)}`;
    };

    /* The form is the draft. Nothing reaches the program until Save. */

    const isForm = () => !!$("dayEditor")?.querySelector(".editor-foot");

    // Everything the editor would save, as text, so an edit that is typed back no longer counts as a change.
    const fingerprint = () => {
      if (!isForm()) return "";
      const box = $("dayEditor");
      const rows = ["exercises", "meals", "tasks"].map((kind) => [...box.querySelectorAll(`[data-rows="${kind}"] > .item-row`)]
        .filter((el) => ROWS[kind].read((name) => el.querySelector(`[data-f="${name}"]`), "new" in el.dataset, el.dataset.id))
        .map((el) => [el.dataset.id, ...[...el.querySelectorAll("input")].map((input) => (input.validity.badInput ? "?" : input.value.trim()))]));
      const training = rows[0].length > 0;
      return JSON.stringify([!training && box.dataset.rest === "true", training && box.querySelector("[data-name]").value.trim(), rows]);
    };

    // Reads the form into a day. Returns null, with the problem shown, if something needs fixing.
    const readDraft = () => {
      if (!isForm()) return { day: clone(program().days[openDay]) };
      const box = $("dayEditor");
      const [exercises, meals, tasks] = ["exercises", "meals", "tasks"].map((kind) => readRows(box, kind));
      const error = exercises.error ?? meals.error ?? tasks.error;
      box.querySelector(".error").textContent = error ?? "";
      if (error) { box.querySelector("[aria-invalid]").focus(); return null; }
      const name = box.querySelector("[data-name]").value.trim();
      const day = {
        rest: !exercises.items.length && box.dataset.rest === "true",
        workout: exercises.items.length ? { id: draftDay?.workout?.id ?? newId(), name: name || "Workout", exercises: exercises.items } : null,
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
      box.querySelector("[data-name]").hidden = !box.querySelector(".item-row.exercises");
      const meals = readRows(box, "meals", false).items;
      box.querySelector("[data-macros]").textContent = meals.length ? macroText(mealTotals(meals)) : "";
      // Once a mistake has been pointed out, clear it as soon as it's fixed.
      if (box.querySelector(".error").textContent) box.querySelector(".error").textContent = ["exercises", "meals", "tasks"].map((kind) => readRows(box, kind).error).find(Boolean) ?? "";
    };

    // Redraws the form around a changed draft, such as a pasted day, without saving it.
    const drawDraft = (day) => {
      if (!isForm()) {
        // A past day was showing results. Switch to its form first, so there is something to compare with.
        editPast = true;
        render();
      }
      draftDay = isBlank(day) ? null : day;
      $("dayEditor").outerHTML = editorHtml(program(), openDay, draftDay);
      // An emptied past day has no results to show, so the form is always what gets drawn here.
      draftChanged();
      $("dayEditor").focus({ preventScroll: true });
    };

    const saveDraft = () => {
      const draft = readDraft();
      if (!draft || !commit((p) => { p.days[openDay] = draft.day; })) return;
      dirty = false;
      if (isPast(program(), openDay)) editPast = true;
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
    leaveGuard = guard;
    // Links in the app get the same question. A click that opens a new tab doesn't leave the page.
    document.addEventListener("click", (e) => {
      const link = e.target.closest("a[href]");
      if (!dirty || !link || link.getAttribute("href").startsWith("#") || e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
      e.preventDefault();
      guard(() => { location.href = link.href; });
    });
    // Closing the tab, reloading and the back button only allow the browser's own warning.
    window.addEventListener("beforeunload", (e) => { if (dirty) e.preventDefault(); });

    wireRows(weeksBox, draftChanged);
    weeksBox.addEventListener("input", (e) => { if (e.target.matches("[data-name]")) draftChanged(); });

    const showDay = (i) => {
      openDay = i;
      editPast = false;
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
      guard(() => { editPast = act === "edit"; render(); focusDay(i); });
    };

    /* ----- Program details ----- */

    $("planSwitch").addEventListener("change", (e) => {
      const [kind, id] = e.target.value.split(":");
      e.target.value = onScreen();
      guard(() => showProgram(kind, kind === "clients" ? findClient(id) : id));
    });
    $("planMode")?.addEventListener("click", (e) => {
      const next = e.target.closest("button")?.dataset.mode;
      if (next && next !== mode) guard(() => showProgram(next));
    });
    $("undo").addEventListener("click", undo);

    const weekOptions = (weeks = 8) => [4, 8, 12].map((n) => `<option value="${n}"${n === weeks ? " selected" : ""}>${n} weeks</option>`).join("");
    const nameField = (id, value = "") => `<div class="field"><label for="${id}">Name</label><input id="${id}" type="text" maxlength="40" autocomplete="off" value="${esc(value)}"></div>`;
    const startField = (id, value = addDays(monday(), 7)) => `<div class="field"><label for="${id}">Start date</label><input id="${id}" type="date" min="2020-01-01" max="2099-12-31" value="${value}"></div>`;
    const clientOptions = () => activeClients().map((c) => `<option value="${c.id}">${esc(c.name)}</option>`).join("");
    const replaces = (id) => { const c = findClient(id); return c ? `This replaces ${getProgram(c).name}, ${firstName(c)}'s current program.` : ""; };
    const badDate = (input) => (!input.value || !input.validity.valid ? invalid(input, "Pick a start date.") : "");
    // Puts a copy of some days on a client's calendar, with real dates from start on.
    const giveTo = (target, { name, weeks, days, start }, message) => {
      showProgram("clients", target);
      freezeWeek(target);
      const old = getProgram(target);
      const steps = undoStack.length;
      const saved = commit((p) => Object.assign(p, { name, weeks, start, days: clone(days), since: today() }), message);
      // The replaced program stays in the client's check-in history, up to the day the new one takes over.
      if (saved && undoStack.length > steps && (old.since ?? old.start) < today() && old.start < today()) {
        const until = [start > today() ? addDays(today(), 1) : today(), addDays(old.start, old.days.length)].sort()[0];
        undoStack.at(-1).kept = keepProgram(target, old, until);
      }
      resetView();
      render();
    };

    $("editDetails").addEventListener("click", () => guard(() => {
      const { name: oldName, start: oldStart, weeks: oldWeeks, days } = program();
      const isTemplate = mode === "templates";
      openSheet({
        title: "Edit details", submit: "Save details", small: true,
        body: `${nameField("edName", oldName).replace(">Name<", `>${isTemplate ? "Template" : "Program"} name<`)}
          ${isTemplate ? "" : startField("edStart", oldStart)}
          <div class="field"><label for="edWeeks">Length</label><select id="edWeeks">${weekOptions(oldWeeks)}</select></div>`,
        onSubmit: () => {
          const name = $("edName").value.trim();
          const weeks = Number($("edWeeks").value);
          if (!name) return invalid($("edName"), `Name the ${isTemplate ? "template" : "program"}.`);
          if (isTemplate && templateNameTaken(name, templateId)) return invalid($("edName"), "Another template already has that name.");
          const wrong = isTemplate ? "" : badDate($("edStart"));
          if (wrong) return wrong;
          const start = isTemplate ? undefined : $("edStart").value;
          const moved = start !== oldStart;
          const lost = days.slice(weeks * 7).filter(Boolean).length;
          if (!isTemplate && (moved || lost)) freezeWeek(client);
          for (let w = oldWeeks; w < weeks; w++) closed.add(w); // added weeks start folded
          const saved = commit((p) => {
            p.name = name;
            if (moved) p.start = start;
            if (weeks !== oldWeeks) {
              p.weeks = weeks;
              p.days = Array.from({ length: weeks * 7 }, (_, i) => p.days[i] ?? null);
            }
          }, lost ? `Shortened to ${weeks} weeks. ${plural(lost, "planned day")} removed` : "Details saved");
          if (!saved) return "Couldn't save. This browser's storage is full or blocked.";
          if (moved) { resetView(); render(); }
        }
      });
    }));

    // Starts a blank template, or a program for one client when a client is picked.
    $("newProgram").addEventListener("click", () => guard(() => {
      const starters = getStarters();
      openSheet({
        title: fixed ? `New program for ${firstName(fixed)}` : "New program", submit: "Create template",
        body: `<div class="field"><label for="npClient">Client</label><select id="npClient"><option value="">No client (template)</option>${fixed ? `<option value="${fixed.id}">${esc(fixed.name)}</option>` : clientOptions()}</select></div>
          <p class="hint" id="npReplaces" hidden></p>
          <div class="field" data-for-client hidden><label for="npFrom">Start from</label><select id="npFrom"><option value="">Blank program</option>${starters.map((s) => `<option value="${s.id}">${esc(s.name)} (${s.weeks} weeks)</option>`).join("")}</select></div>
          ${nameField("npName")}
          <div class="two"><div class="field"><label for="npWeeks">Length</label><select id="npWeeks">${weekOptions()}</select></div>
          ${startField("npStart").replace('class="field"', 'class="field" data-for-client hidden')}</div>`,
        setup: (form) => {
          $("npClient").addEventListener("change", (e) => {
            const id = e.target.value;
            form.querySelectorAll("[data-for-client]").forEach((el) => { el.hidden = !id; });
            $("npReplaces").hidden = !id;
            $("npReplaces").textContent = replaces(id);
            form.querySelector('[type="submit"]').textContent = id ? "Create program" : "Create template";
          });
          if (fixed) {
            $("npClient").value = fixed.id;
            $("npClient").dispatchEvent(new Event("change"));
            $("npClient").parentElement.hidden = true;
          }
          $("npFrom").addEventListener("change", (e) => {
            const chosen = find(starters, e.target.value);
            if (chosen) { $("npName").value = chosen.name; $("npWeeks").value = chosen.weeks; }
          });
        },
        onSubmit: () => {
          const name = $("npName").value.trim();
          const weeks = Number($("npWeeks").value);
          const target = findClient($("npClient").value);
          if (!name) return invalid($("npName"), "Name the program.");
          if (!target) {
            if (templateNameTaken(name)) return invalid($("npName"), "Another template already has that name.");
            const template = { id: newId(), name, weeks, days: Array(weeks * 7).fill(null) };
            if (!putTemplate(template)) return "Couldn't save. This browser's storage is full or blocked.";
            showProgram("templates", template.id);
            return toast(`${name} created. Add days from the library.`);
          }
          const wrong = badDate($("npStart"));
          if (wrong) return wrong;
          const from = find(starters, $("npFrom").value);
          giveTo(target, { name, weeks, start: $("npStart").value, days: from ? fitDays(from.days, weeks) : Array(weeks * 7).fill(null) }, `${name} created for ${firstName(target)}`);
        }
      });
    }));

    $("assign").addEventListener("click", () => guard(() => {
      if (!activeClients().length) return toast("There are no active clients to assign this to.");
      const template = program();
      openSheet({
        title: `Assign ${template.name}`, submit: "Assign to client", small: true,
        body: `<div class="field"><label for="asClient">Client</label><select id="asClient"><option value="">Pick a client</option>${clientOptions()}</select></div>
          ${startField("asStart")}<p class="hint" id="asReplaces"></p><p class="hint">The client gets a copy. Changing it won't change this template.</p>`,
        setup: () => $("asClient").addEventListener("change", (e) => { $("asReplaces").textContent = replaces(e.target.value); }),
        onSubmit: () => {
          const target = findClient($("asClient").value);
          if (!target) return invalid($("asClient"), "Pick a client.");
          const wrong = badDate($("asStart"));
          if (wrong) return wrong;
          giveTo(target, { ...template, start: $("asStart").value }, `${template.name} assigned to ${firstName(target)}`);
        }
      });
    }));

    $("deleteTemplate").addEventListener("click", () => guard(() => {
      const template = program();
      if (!dropTemplate(template.id)) return;
      for (let i = undoStack.length - 1; i >= 0; i--) if (undoStack[i].mode === "templates" && undoStack[i].templateId === template.id) undoStack.splice(i, 1);
      showProgram("templates");
      toast(`${template.name} deleted`, () => guard(() => { putTemplate(template); showProgram("templates", template.id); }));
    }));

    $("saveTemplate").addEventListener("click", () => guard(() => openSheet({
      title: "Save as template", submit: "Save template", small: true,
      body: `<p class="hint">Saves a copy without the client or dates, to assign to others or pick in an invite.</p>${nameField("stName", program().name)}`,
      onSubmit: () => {
        const name = $("stName").value.trim();
        if (!name) return invalid($("stName"), "Name the template.");
        if (templateNameTaken(name)) return invalid($("stName"), "Another template already has that name.");
        const { weeks, days } = program();
        if (!putTemplate({ id: newId(), name, weeks, days })) return "Couldn't save. This browser's storage is full or blocked.";
        toast(`${name} saved. Find it under Programs.`);
      }
    })));

    /* ----- Library drawer: drag, or select then pick days ----- */

    const tools = templateTools(() => renderLibrary());
    function renderLibrary() {
      const library = getLibrary();
      $("sideTabs").innerHTML = KINDS.map((k) => `<button type="button" data-tab="${k.id}" aria-pressed="${k.id === tab}">${k.label}</button>`).join("");
      $("newTemplate").textContent = `New ${find(KINDS, tab).one}`;
      const tile = (kind, id, name, about) => `<div class="tpl${brush?.kind === kind && brush.id === id ? " picked" : ""}" draggable="true" data-kind="${kind}" data-id="${id}" data-name="${esc(name)}">
        <div class="tpl-main" role="button" tabindex="0" aria-pressed="${brush?.kind === kind && brush.id === id}"><b>${esc(name)}</b><small>${esc(about)}</small></div>
        ${kind === "rest" ? "" : `<div class="tpl-acts">${[["edit", "Edit", "edit"], ["duplicate", "Duplicate", "copy"], ["remove", "Delete", "trash"]].map(([act, label, symbol]) => `<button type="button" data-tool="${act}" aria-label="${label} ${esc(name)}" title="${label}">${icon(symbol)}</button>`).join("")}</div>`}</div>`;
      $("sideList").innerHTML = (tab === "workouts" ? tile("rest", "rest", "Rest day", "No training") : "")
        + (library[tab].map((t) => tile(tab, t.id, t.name, templateSummary(tab, t, library))).join("") || '<p class="hint">Nothing here yet.</p>');
    }
    // The library is always on screen, except on a phone, where the Library button opens it over the page.
    const setDrawer = (open) => {
      $("drawer").classList.toggle("open", open);
      $("drawerToggle").setAttribute("aria-expanded", open);
    };
    $("drawerToggle").addEventListener("click", () => {
      setDrawer(true);
      $("sideTabs").querySelector('[aria-pressed="true"]').focus({ preventScroll: true });
    });
    $("drawerClose").addEventListener("click", () => { setDrawer(false); $("drawerToggle").focus({ preventScroll: true }); });
    $("newTemplate").addEventListener("click", () => tools.edit(tab, null));

    const itemOf = (el) => ({ kind: el.dataset.kind, id: el.dataset.id, name: el.dataset.name });
    $("sideTabs").addEventListener("click", (e) => {
      const button = e.target.closest("button");
      if (!button) return;
      tab = button.dataset.tab;
      renderLibrary();
      $("sideTabs").querySelector(`[data-tab="${tab}"]`).focus();
    });
    const pick = (el) => {
      const item = itemOf(el);
      setBrush(brush?.kind === item.kind && brush.id === item.id ? null : item);
      if (narrow.matches && brush) return setDrawer(false); // the drawer covers the days on a phone
      $("sideList").querySelector(`[data-kind="${item.kind}"][data-id="${item.id}"] .tpl-main`)?.focus({ preventScroll: true });
    };
    $("sideList").addEventListener("click", (e) => {
      const el = e.target.closest(".tpl");
      if (!el) return;
      const tool = e.target.closest("[data-tool]")?.dataset.tool;
      if (!tool) return pick(el);
      const template = find(getLibrary()[tab], el.dataset.id);
      if (template) tools[tool](tab, template);
      else renderLibrary(); // deleted in another tab
    });
    $("sideList").addEventListener("keydown", (e) => {
      if ((e.key === "Enter" || e.key === " ") && e.target.matches(".tpl-main")) { e.preventDefault(); pick(e.target.parentElement); }
    });
    $("sideList").addEventListener("dragstart", (e) => {
      const el = e.target.closest(".tpl");
      if (!el) return;
      dragging = itemOf(el);
      e.dataTransfer.effectAllowed = "copy";
      e.dataTransfer.setData("text/plain", dragging.name);
    });
    const clearOver = () => weeksBox.querySelectorAll(".over").forEach((el) => el.classList.remove("over"));
    document.addEventListener("dragend", () => { dragging = null; clearOver(); });
    weeksBox.addEventListener("dragover", (e) => {
      const day = dragging && e.target.closest(".day");
      if (!day?.classList.contains("over")) clearOver();
      if (!day) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = "copy";
      day.classList.add("over");
    });
    weeksBox.addEventListener("dragleave", (e) => { if (!weeksBox.contains(e.relatedTarget)) clearOver(); });
    weeksBox.addEventListener("drop", (e) => {
      const day = dragging && e.target.closest(".day");
      if (!day) return;
      e.preventDefault();
      apply(Number(day.dataset.i), dragging);
      dragging = null;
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
      if (!day) return;
      const i = Number(day.dataset.i);
      if (e.target.closest('[data-act="copy"]')) copyDay(i);
      else if (brush) apply(i, brush);
      else if (i === openDay) closeEditor();
      else guard(() => showDay(i));
    });

    $("brush").addEventListener("click", (e) => { if (e.target.closest("button")) setBrush(null); });
    document.addEventListener("keydown", (e) => {
      if (document.querySelector("dialog[open]") || !weeksBox.getClientRects().length) return; // another tab of the profile is showing
      if (e.key === "Escape" && !e.target.closest(".search")) {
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

    settle();
    resetView();
    render();
    renderLibrary();
    keepFresh(() => { render(); renderLibrary(); });
  }

  /* ================= Invite ================= */

  function initInvite() {
    const name = $("inviteName");
    const email = $("inviteEmail");
    const program = $("inviteProgram");
    const DAY = 864e5;
    const SAMPLES = [
      { name: "Theo Grant", email: "theo@example.com", program: "Strength Base", sentAt: Date.now() - 2 * DAY },
      { name: "Alicia Moreno", email: "alicia@example.com", program: "First 5K", sentAt: Date.now() - 5 * DAY }
    ];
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
    const getInvites = () => load(KEYS.invites, SAMPLES);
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
    const sameEmail = (a, b) => a.toLowerCase() === b.toLowerCase();

    program.innerHTML = `<option value="">Decide later</option>${getStarters().map((s) => `<option value="${esc(s.name)}">${esc(s.name)} (${s.weeks} weeks)</option>`).join("")}`;

    const setError = (id, message, input) => {
      $(id).textContent = message;
      message ? input.setAttribute("aria-invalid", "true") : input.removeAttribute("aria-invalid");
    };
    const validEmail = (value) =>
      /^[a-z0-9_%+'-]+(\.[a-z0-9_%+'-]+)*@([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/i.test(value);
    const emailError = (value) => {
      if (!value) return "Enter an email address.";
      if (!validEmail(value)) return "Enter a full email address, like name@example.com.";
      if (getInvites().some((i) => sameEmail(i.email, value))) return "That email already has a pending invite.";
      const known = allClients().find((c) => sameEmail(c.email, value));
      if (known) return isArchived(known) ? "That email belongs to an archived client. Restore them from the Clients page." : "That email belongs to a client you already coach.";
      return "";
    };

    const render = () => {
      renderHistory();
      const invites = getInvites();
      $("inviteCount").textContent = invites.length || "";
      $("inviteList").innerHTML = invites.map((i) => `<li class="invite-card" data-email="${esc(i.email)}">
        <div class="who"><div><strong>${esc(i.name)}</strong><small>${esc(i.email)}</small></div></div>
        <p>${i.program ? `Starts on ${esc(i.program)}` : "Program not picked yet"}<span>${i.sentAt ? `${i.resent ? "Resent" : "Invited"} ${ago(i.sentAt).toLowerCase()}` : "Invited earlier"}</span></p>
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
      if (!save(KEYS.invites, [person, ...getInvites()])) return;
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
  ({ dashboard: initDashboard, clients: initClients, client: initClient, programs: initPrograms, messages: initMessages, invite: initInvite })[document.body.dataset.page]();
})();
