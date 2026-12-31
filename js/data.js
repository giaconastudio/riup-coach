/* The only file that reads or saves data. Pages call these functions and never touch localStorage.
   What each record looks like is written down in DATA_MODEL.md. Keep the two in step.

   Everything a page gets is its own copy: changing it does nothing until it is saved again.
   Saving gives every record what it needs: a unique id, createdAt and updatedAt. Pages don't have to.
   Functions that save return false when the browser refuses, after telling the page through onSaveError. */
(() => {
  "use strict";

  const { clone, newId, find, sameEmail, today, addDays, daysBetween, SLOTS, DAY_TAGS, asWorkout, allIn, originOf, checkables, isBlank, dayOne, endOf } = RIUP.utils;
  const { sample } = RIUP;

  /* ================= Reading and writing ================= */

  const KEYS = {
    schema: "riup.schema", clients: "riup.clients", programs: "riup.programs", templates: "riup.starters", library: "riup.library", checkIns: "riup.checkIns",
    messages: "riup.messages", read: "riup.read", invites: "riup.invites", inviteHistory: "riup.inviteHistory", tags: "riup.tags", favorites: "riup.favorites", favoriteExercises: "riup.favoriteExercises", exercises: "riup.exercises", use: "riup.use", theme: "riup.theme"
  };
  const SCHEMA = 2; // goes up when the shape of saved data changes, with a step in upgrade() below

  let saveFailed = () => {};
  let held = null; // upgraded data that didn't fit in storage. The app still shows it, but can't save.
  const parsed = {}; // what each key held last time, so the same text isn't parsed over and over

  // Shared by everyone who asks, so never change what this returns. Functions pages can call hand out copies.
  const read = (key, fallback) => {
    if (held && key in held) return held[key] ?? fallback;
    try {
      const text = localStorage.getItem(key);
      if (parsed[key]?.text !== text) parsed[key] = { text, value: JSON.parse(text) };
      return parsed[key].value ?? fallback;
    } catch {
      return fallback;
    }
  };
  // Saves several keys, all of them or none. null removes a key.
  const writeAll = (entries) => {
    const before = {};
    const put = (key, text) => (text === null ? localStorage.removeItem(key) : localStorage.setItem(key, text));
    try {
      if (held) throw new Error("Storage is full");
      for (const [key, value] of Object.entries(entries)) {
        before[key] = localStorage.getItem(key);
        put(key, value === null ? null : JSON.stringify(value));
      }
      return true;
    } catch {
      try {
        Object.keys(before).forEach((key) => localStorage.removeItem(key)); // first make room
        Object.entries(before).forEach(([key, text]) => put(key, text));
      } catch { /* storage is blocked altogether, so nothing was changed */ }
      saveFailed();
      return false;
    }
  };
  const write = (key, value) => writeAll({ [key]: value });
  const writeIn = (key, id, value) => write(key, { ...read(key, {}), [id]: value });

  /* ================= Ids and dates for every record ================= */

  const now = () => new Date().toISOString();
  const withoutDates = (v) => (Array.isArray(v) ? v.map(withoutDates) : !v || typeof v !== "object" ? v
    : Object.fromEntries(Object.keys(v).filter((key) => key !== "createdAt" && key !== "updatedAt").sort().map((key) => [key, withoutDates(v[key])])));
  const sameRecord = (a, b) => JSON.stringify(withoutDates(a)) === JSON.stringify(withoutDates(b));

  // Dates one record. old: how it was saved before, if it was.
  const stamp = (record, old, time = now()) => {
    const same = old && sameRecord(old, record);
    record.createdAt = old?.createdAt ?? record.createdAt ?? time;
    record.updatedAt = same ? old.updatedAt : time;
    return record;
  };
  // Dates a record and everything in it. A change inside a record also counts as a change to it.
  const everything = (r) => (r ? [r, ...(r.weekList ?? []), ...(r.days ?? []).filter(Boolean).flatMap((d) => [d, ...allIn(d)]), ...allIn(r)] : []);
  const stampAll = (record, old, time = now()) => {
    const before = new Map(everything(old).map((r) => [r.id, r]));
    everything(record).forEach((r) => stamp(r, before.get(r.id), time));
    return record;
  };

  /* Pages copy whole workouts, days and weeks around, ids included. Here each copy gets ids of its own:
     - a record that was already in this place keeps its id
     - a copy of what was already in this place takes over that id, so check-offs stay with it
     - anything else keeps its id only if no other record has it
     places: [{ owner, old }], a day or library item now, and how it was saved before.
     elsewhere: Map of every id in use outside of these, with what that record was copied from. origins: the same for the rest of what is being saved. */
  const giveIds = (owners, elsewhere, origins = []) => {
    const places = owners.map(({ owner, old }) => ({ owner, records: allIn(owner), old: allIn(old ?? {}) }));
    const links = places.flatMap(({ owner, records }) => [owner, ...records].filter((r) => r.exercises).flatMap((w) => w.exercises.filter((x) => x.group).map((x) => [x, find(w.groups, x.group)])));
    const known = new Map([...elsewhere, ...origins, ...places.flatMap(({ old }) => old.map((r) => [r.id, originOf(r)]))]);
    const used = new Set();
    const open = [];
    places.forEach(({ records, old }) => {
      const ids = new Set(old.map((r) => r.id));
      records.forEach((r) => {
        if (ids.has(r.id) && !used.has(r.id)) used.add(r.id);
        else open.push([r, old]);
        r.origin = r.sourceId ?? known.get(r.id) ?? r.id;
      });
    });
    const rest = open.filter(([r, old]) => {
      const match = old.find((o) => originOf(o) === r.origin && !used.has(o.id));
      if (!match) return true;
      r.id = match.id;
      used.add(r.id);
    });
    rest.forEach(([r]) => {
      if (!r.id || used.has(r.id) || elsewhere.has(r.id)) {
        r.id = newId();
        delete r.createdAt;
      }
      used.add(r.id);
    });
    places.forEach(({ records }) => records.forEach((r) => {
      if (r.origin && r.origin !== r.id) r.sourceId = r.origin;
      else delete r.sourceId;
      delete r.origin;
    }));
    links.forEach(([x, group]) => { x.group = group?.id ?? null; });
  };

  // Gives a program or template, its weeks, its days and everything in them ids and dates.
  const settle = (program, old, elsewhere, time) => {
    const days = old?.days ?? [];
    const place = new Map(days.flatMap((d, i) => (d ? [[d.id, i]] : [])));
    const used = new Set();
    const claim = (id) => id && !used.has(id) && used.add(id);
    program.days = program.days.map((d) => (isBlank(d) ? null : d));
    const from = []; // where each day was before
    const each = (go) => program.days.forEach((d, i) => { if (d && from[i] === undefined) go(d, i); });
    each((d, i) => { if (d.id && days[i]?.id === d.id && claim(d.id)) from[i] = i; });
    each((d, i) => { if (place.has(d.id) && claim(d.id)) from[i] = place.get(d.id); });
    each((d, i) => {
      if (claim(days[i]?.id)) { d.id = days[i].id; from[i] = i; return; }
      if (!elsewhere.has(d.id) && claim(d.id)) { from[i] = null; return; }
      d.id = newId();
      delete d.createdAt;
      used.add(d.id);
      from[i] = null;
    });
    giveIds(program.days.flatMap((d, i) => (d ? [{ owner: d, old: days[from[i]] }] : [])), elsewhere, everything(old).map((r) => [r.id, originOf(r)]));

    // A week keeps its id as long as its days do, also when a week before it is removed.
    const weeks = Array(program.weeks).fill(null);
    const saved = old?.weekList ?? [];
    const take = (w, id) => { if (!weeks[w] && !elsewhere.has(id) && claim(id)) weeks[w] = id; };
    program.days.forEach((d, i) => { if (d && from[i] !== null) take(Math.floor(i / 7), saved[Math.floor(from[i] / 7)]?.id); });
    weeks.forEach((_, w) => { take(w, saved[w]?.id); take(w, program.weekList?.[w]?.id); });
    program.weekList = weeks.map((id, w) => ({ id: id ?? newId(), number: w + 1 }));
    program.days.forEach((d, i) => { if (d) d.weekId = program.weekList[Math.floor(i / 7)].id; });
    return stampAll(program, old, time);
  };

  // Every id in use, except in the library items, templates, programs and invites that skip names.
  const idsInUse = (skip = new Set()) => {
    const owners = [...Object.values(savedLibrary()).flat(), ...currentTemplates(), ...getClients().flatMap((c) => programsOf(c.id)), ...savedInvites().flatMap((i) => (i.plan ? [i.plan] : []))];
    return new Map(owners.filter((o) => !skip.has(o.id)).flatMap(everything).map((r) => [r.id, originOf(r)]));
  };

  /* ================= Coach and clients ================= */

  const getCoach = () => clone(sample.coach); // one coach until there are accounts

  // A client is the same object every time, so a page can hold on to it. It is brought up to date whenever clients are read.
  const clients = new Map();
  const profileOf = (clientId) => find(sample.profiles, clientId); // what a sample client's made-up history is based on
  // Every client who wasn't deleted, archived ones too.
  const getClients = () => {
    const saved = read(KEYS.clients, []);
    return [...sample.clients, ...saved.filter((c) => !find(sample.clients, c.id))].map((base) => {
      if (!clients.has(base.id)) clients.set(base.id, {});
      const seen = profileOf(base.id)?.seen;
      return Object.assign(clients.get(base.id), { lastSeenAt: seen === undefined ? 0 : Date.now() - seen * 36e5 }, base, find(saved, base.id));
    }).filter((c) => !c.deletedAt);
  };
  const getClient = (clientId) => find(getClients(), clientId);
  // changes: an id and the fields to change. A client who isn't there yet is added.
  const saveClient = (changes) => {
    const { lastSeenAt, ...old } = getClient(changes.id) ?? {};
    const next = stamp({ coachId: sample.coach.id, archivedAt: null, deletedAt: null, ...old, ...changes, id: changes.id ?? newId() }, old.id && old);
    const saved = read(KEYS.clients, []);
    const ok = write(KEYS.clients, find(saved, next.id) ? saved.map((c) => (c.id === next.id ? next : c)) : [...saved, next]);
    getClients(); // puts the new details on the client
    return ok;
  };
  const setArchived = (clientId, away) => saveClient({ id: clientId, archivedAt: away ? now() : null });
  // Removes the client and everything saved about them. What stays is a mark, so a sample client doesn't come back.
  const deleteClient = (clientId) => {
    const without = (key) => { const { [clientId]: gone, ...rest } = read(key, {}); return rest; };
    const time = now();
    return writeAll({
      [KEYS.clients]: [...read(KEYS.clients, []).filter((c) => c.id !== clientId), { id: clientId, deletedAt: time, createdAt: getClient(clientId)?.createdAt ?? time, updatedAt: time }],
      [KEYS.programs]: without(KEYS.programs), [KEYS.messages]: without(KEYS.messages), [KEYS.read]: without(KEYS.read),
      [KEYS.checkIns]: read(KEYS.checkIns, []).filter((c) => c.clientId !== clientId)
    });
  };

  /* ================= Programs ================= */

  const programsOf = (clientId) => {
    const saved = read(KEYS.programs, {})[clientId];
    if (saved) return saved;
    const profile = profileOf(clientId);
    if (!profile) return [];
    const { before, now: running } = sample.programsFor(profile);
    return [before, running].filter(Boolean);
  };
  const running = (clientId, date) => programsOf(clientId).find((p) => dayOne(p) <= date && endOf(p) >= date);
  // Every program a client has had or will have, by start date. They never overlap.
  const getPrograms = (clientId) => clone(programsOf(clientId));
  // The program a client is on at a date, if any.
  const getProgramOn = (clientId, date) => clone(running(clientId, date)) ?? undefined;

  // The whole list with ids and dates, ready to save.
  const settled = (clientId, list) => {
    const before = programsOf(clientId);
    const others = idsInUse(new Set(before.map((p) => p.id)));
    const next = [...list].sort((a, b) => (dayOne(a) < dayOne(b) ? -1 : 1));
    return next.map((p) => {
      const old = find(before, p.id);
      if (old && sameRecord(old, p)) return old;
      const siblings = [...before, ...next].filter((o) => o.id !== p.id).flatMap(everything).map((r) => [r.id, originOf(r)]);
      return settle({ ...clone(p), clientId }, old, new Map([...others, ...siblings]));
    });
  };
  // Replaces a client's list of programs, to add or remove one or to change several at once.
  const savePrograms = (clientId, list) => writeIn(KEYS.programs, clientId, settled(clientId, list));
  // Saves one program that is already on a client's list.
  const saveProgram = (clientId, program) => {
    const before = find(programsOf(clientId), program.id);
    const list = settled(clientId, programsOf(clientId).map((p) => (p.id === program.id ? program : p)));
    const after = find(list, program.id);
    // Record what was already done on any day this edit touches, so changing a plan can't change the past.
    const dates = [today()];
    if (before.start === after.start) {
      const past = Math.min(daysBetween(before.start, today()), before.days.length);
      for (let i = 0; i < past; i++) if (!sameRecord(before.days[i], after.days[i])) dates.push(addDays(before.start, i));
    }
    const pins = dates.filter((date) => !savedCheckIn(clientId, date)?.done).map((date) => ({ clientId, date, done: getCheckIn(clientId, date).done, sample: true }));
    return writeAll({ [KEYS.checkIns]: withCheckIns(pins), [KEYS.programs]: { ...read(KEYS.programs, {}), [clientId]: list } });
  };

  /* ================= Program templates ================= */

  // The built-in ones, unless a coach edited or deleted them, then the coach's own.
  // Sample clients are always built from the built-in ones, so editing a template never touches them.
  const currentTemplates = () => {
    const saved = read(KEYS.templates, []);
    return [...sample.templates.map((t) => find(saved, t.id) ?? t), ...saved.filter((t) => !find(sample.templates, t.id))].filter((t) => !t.deletedAt);
  };
  const getTemplates = () => clone(currentTemplates());
  const putTemplate = (template) => {
    const saved = read(KEYS.templates, []);
    return write(KEYS.templates, find(saved, template.id) ? saved.map((t) => (t.id === template.id ? template : t)) : [...saved, template]);
  };
  const saveTemplate = (template) => putTemplate(settle({ coachId: sample.coach.id, ...clone(template) }, find(currentTemplates(), template.id), idsInUse(new Set([template.id]))));
  const deleteTemplate = (templateId) => {
    const time = now();
    return find(sample.templates, templateId) ? putTemplate({ id: templateId, deletedAt: time, createdAt: find(sample.templates, templateId).createdAt, updatedAt: time })
      : write(KEYS.templates, read(KEYS.templates, []).filter((t) => t.id !== templateId));
  };

  /* ================= Library: workouts, meals and tasks to build days with ================= */

  // The tags that are always there, in groups. A coach can add more.
  const TAG_GROUPS = {
    workouts: [["Strength", "Hypertrophy", "Cardio", "Mobility"], ["Upper", "Lower", "Full body"]],
    meals: [["Breakfast", "Lunch", "Dinner", "Snack"], ["High protein"]],
    tasks: [["Habits", "Recovery", "Check-in"]]
  };
  // Tags a coach made, kept per kind: { workouts: ["Travel"], ... }.
  const getTags = (kind) => [...(read(KEYS.tags, {})[kind] ?? [])];
  const savedLibrary = () => read(KEYS.library, sample.library);
  // An item only ever shows tags that still exist.
  const getLibrary = () => Object.fromEntries(Object.entries(savedLibrary()).map(([kind, items]) => {
    const known = [...TAG_GROUPS[kind].flat(), ...getTags(kind)];
    return [kind, clone(items).map((t) => ({ ...t, tags: t.tags.filter((tag) => known.includes(tag)) }))];
  }));
  // Saves the items of one kind, and the coach's own tags for it when they change too. Either both are saved or neither.
  const saveLibrary = (kind, items, tags) => {
    const before = savedLibrary()[kind];
    const next = clone(items);
    giveIds(next.map((t) => ({ owner: t, old: find(before, t.id) })), idsInUse(new Set(before.map((t) => t.id))));
    next.forEach((t) => stampAll(t, find(before, t.id)));
    return writeAll({ [KEYS.library]: { ...savedLibrary(), [kind]: next }, ...(tags && { [KEYS.tags]: { ...read(KEYS.tags, {}), [kind]: tags } }) });
  };

  const getFavorites = () => [...read(KEYS.favorites, [])];
  const toggleFavorite = (itemId) => {
    const list = getFavorites();
    return write(KEYS.favorites, list.includes(itemId) ? list.filter((id) => id !== itemId) : [...list, itemId]);
  };
  // Single exercises a coach saved to their library, newest first.
  const getExercises = () => clone(read(KEYS.exercises, []));
  // exercise: from js/api.js. Everything about it is copied, so it stays the same when the database changes. Saving one twice does nothing.
  const saveExercise = ({ wgerId, name, category, image, description, muscles, otherMuscles }) => {
    const list = read(KEYS.exercises, []);
    return list.some((x) => x.wgerId === wgerId) || write(KEYS.exercises, [stamp({ id: newId(), coachId: sample.coach.id, name, category, image, description, muscles, otherMuscles, source: "wger", wgerId }), ...list]);
  };
  const deleteExercise = (exerciseId) => write(KEYS.exercises, read(KEYS.exercises, []).filter((x) => x.id !== exerciseId));
  // Takes back a delete. index: the place it had in the list.
  const restoreExercise = (exercise, index) => {
    const list = read(KEYS.exercises, []).filter((x) => x.wgerId !== exercise.wgerId);
    return write(KEYS.exercises, [...list.slice(0, index), stamp(clone(exercise), {}), ...list.slice(index)]);
  };

  // The last searches in the exercise database, kept until the browser tab is closed. Not records: they can go at any time.
  const SEARCHES = "riup.searches";
  const MOST_SEARCHES = 20;
  const keptSearches = () => { try { return JSON.parse(sessionStorage.getItem(SEARCHES)) ?? []; } catch { return []; } };
  const getKeptSearch = (term) => keptSearches().find((s) => s.term === term)?.answer ?? null;
  const keepSearch = (term, answer) => {
    try { sessionStorage.setItem(SEARCHES, JSON.stringify([{ term, answer }, ...keptSearches().filter((s) => s.term !== term)].slice(0, MOST_SEARCHES))); } catch { /* no room: the search is just sent again next time */ }
  };

  // Exercises from wger, starred in the Exercise Finder. Newest first.
  const getFavoriteExercises = () => clone(read(KEYS.favoriteExercises, []));
  // Adds the exercise, or removes it when it is already there. Only what a card shows is kept.
  const toggleFavoriteExercise = ({ wgerId, name, category, image }) => {
    const list = read(KEYS.favoriteExercises, []);
    const others = list.filter((f) => f.wgerId !== wgerId);
    return write(KEYS.favoriteExercises, others.length < list.length ? others : [stamp({ id: newId(), coachId: sample.coach.id, wgerId, name, category, image }), ...list]);
  };
  // Per library item: [times used, when it was last used]
  const getUse = () => ({ ...Object.fromEntries(Object.entries(sample.use).map(([id, [times, days]]) => [id, [times, Date.now() - (days + .2) * 864e5]])), ...read(KEYS.use, {}) });
  const countUse = (itemId) => writeIn(KEYS.use, itemId, [(getUse()[itemId]?.[0] ?? 0) + 1, Date.now()]);

  /* ================= Check-ins: one per client per day. The client app will write these. ================= */

  const checkInId = (clientId, date) => `checkin-${clientId}-${date}`; // the same for both apps, so a day never gets two
  const savedCheckIn = (clientId, date) => find(read(KEYS.checkIns, []), checkInId(clientId, date));
  // The saved list with changes merged in. Each change names its clientId and date.
  const withCheckIns = (changes) => {
    const list = [...read(KEYS.checkIns, [])];
    changes.forEach((change) => {
      const id = checkInId(change.clientId, change.date);
      const at = list.findIndex((c) => c.id === id);
      const next = stamp({ id, ...list[at], ...change }, list[at]);
      if (at < 0) list.push(next);
      else list[at] = next;
    });
    return list;
  };
  const saveCheckIn = (clientId, date, changes) => write(KEYS.checkIns, withCheckIns([{ ...changes, clientId, date }]));
  // What the client really saved, newest first. Days that only have sample results aren't in here.
  const getCheckIns = (clientId) => clone(read(KEYS.checkIns, []).filter((c) => c.clientId === clientId)).sort((a, b) => (a.date < b.date ? 1 : -1));
  // What was checked off on a day: { done, sample }. sample: nobody really did, it is made up or was carried over from that.
  const getCheckIn = (clientId, date = today(), day = running(clientId, date)?.days[daysBetween(running(clientId, date).start, date)] ?? null) => {
    const saved = savedCheckIn(clientId, date);
    if (saved?.done) return { ...clone(saved), sample: !!saved.sample };
    const profile = profileOf(clientId);
    return { ...clone(saved), clientId, date, done: profile ? sample.doneOn(profile, date, day) : [], sample: true };
  };

  // The rest of a check-in: what the client saved, or else something made up for a sample client. score: how the day went.
  const getMood = (clientId, date = today(), score) => savedCheckIn(clientId, date)?.mood ?? (date === today() ? profileOf(clientId)?.mood : score && sample.moodFor(score));
  const getNote = (clientId, date, score) => savedCheckIn(clientId, date)?.note ?? (profileOf(clientId) ? sample.noteFor(profileOf(clientId), date, score) : "");
  const getWeight = (clientId, date) => savedCheckIn(clientId, date)?.weight ?? (profileOf(clientId) ? sample.weightOn(profileOf(clientId), date) : null);
  // The weight a client used for an exercise they checked off: { load, loadUnit }, or null when none belongs to it. week: of the program, from 1.
  const getLoggedLoad = (clientId, date, week, exercise) => (profileOf(clientId) ? sample.loadFor(profileOf(clientId), date, week, exercise, getCheckIn(clientId, date)) : null);
  // Whether a client ate something else than the meal they checked off.
  const ateOtherwise = (clientId, date, meal) => !!profileOf(clientId) && getCheckIn(clientId, date).sample && sample.ateOtherwise(profileOf(clientId), date, meal);

  // A day's score as it was when its program moved away from it, or null.
  const getKeptScore = (clientId, date) => {
    const back = daysBetween(date, today());
    return savedCheckIn(clientId, date)?.score ?? (back >= 1 && back <= 6 && !read(KEYS.programs, {})[clientId] ? profileOf(clientId)?.past[6 - back] ?? null : null);
  };
  // scores: { date: percent }
  const keepScores = (clientId, scores) => write(KEYS.checkIns, withCheckIns(Object.entries(scores).map(([date, score]) => ({ clientId, date, score }))));

  /* ================= Messages ================= */

  const getMessages = (clientId) => clone(read(KEYS.messages, {})[clientId]) ?? (profileOf(clientId) ? sample.messagesFor(profileOf(clientId)) : []);
  // from: "coach" or "client"
  const addMessage = (clientId, from, text) => writeIn(KEYS.messages, clientId, [...getMessages(clientId), stamp({ id: newId(), clientId, from, text, at: Date.now() })]);
  // When the coach last opened a conversation, in milliseconds, or 0.
  const getReadAt = (clientId) => read(KEYS.read, {})[clientId] ?? 0;
  const markRead = (clientId) => writeIn(KEYS.read, clientId, Date.now());

  /* ================= Invites ================= */

  const savedInvites = () => read(KEYS.invites, sample.invites);
  const getInvites = () => clone(savedInvites()); // the pending ones, newest first
  const getInviteHistory = () => clone(read(KEYS.inviteHistory, sample.inviteHistory)); // accepted, expired and canceled
  // person: { name, email, program, sentAt } and, when a program was built for them, start and plan
  const addInvite = (person) => {
    const template = currentTemplates().find((t) => t.name === person.program);
    const invite = { id: newId(), coachId: sample.coach.id, status: "Pending", templateId: template?.id ?? null, ...clone(person) };
    if (invite.plan) invite.plan = settle({ ...invite.plan, id: newId() }, undefined, idsInUse());
    return write(KEYS.invites, [stamp(invite), ...savedInvites()]);
  };
  const resendInvite = (inviteId) => write(KEYS.invites, savedInvites().map((i) => (i.id === inviteId ? stamp({ ...i, sentAt: Date.now(), resent: true }, i) : i)));
  const cancelInvite = (inviteId) => {
    const invite = find(savedInvites(), inviteId);
    return writeAll({
      [KEYS.inviteHistory]: [stamp({ ...invite, status: "Canceled", canceledAt: Date.now() }, invite), ...read(KEYS.inviteHistory, sample.inviteHistory)],
      [KEYS.invites]: savedInvites().filter((i) => i !== invite)
    });
  };
  // Takes back a cancel. index: the place the invite had in the list.
  const restoreInvite = (invite, index) => {
    const list = [...savedInvites()];
    if (!list.some((i) => sameEmail(i.email, invite.email))) list.splice(index, 0, stamp(clone(invite), {}));
    return writeAll({ [KEYS.invites]: list, [KEYS.inviteHistory]: read(KEYS.inviteHistory, sample.inviteHistory).filter((i) => i.id !== invite.id) });
  };

  /* ================= Everything ================= */

  // Light or dark mode: "light", "dark", or null when the coach hasn't picked one.
  const getTheme = () => { const theme = read(KEYS.theme, null); return ["light", "dark"].includes(theme) ? theme : null; };
  const saveTheme = (theme) => write(KEYS.theme, theme);

  // Keeps light or dark mode, which says nothing about clients.
  const resetAll = () => Object.keys(localStorage).filter((key) => key.startsWith("riup.") && key !== KEYS.theme).forEach((key) => localStorage.removeItem(key));

  /* Brings data saved by an earlier version of the app up to date, once.
     Version 1 had no version number, copies that shared their ids, and check-offs, moods, scores and client details each in a place of their own. */
  const upgrade = () => {
    let keys = [];
    try { keys = Object.keys(localStorage).filter((key) => key.startsWith("riup.")); } catch { return; }
    if (read(KEYS.schema, 1) >= SCHEMA) return;
    const OLD = { info: "riup.clientInfo", archived: "riup.archived", deleted: "riup.deleted", log: "riup.log", moods: "riup.moods", scores: "riup.scores", past: "riup.pastPrograms" };
    const old = (key, fallback) => clone(read(key, fallback));
    const next = Object.fromEntries(Object.values(OLD).filter((key) => keys.includes(key)).map((key) => [key, null]));
    const time = now();
    const inUse = new Map(); // grows as records get their ids
    const settleNew = (record) => {
      settle(record, undefined, inUse, time);
      everything(record).forEach((r) => inUse.set(r.id, originOf(r)));
      return record;
    };

    // Meals used to be four fixed slots, days held a single workout, and workouts had no blocks, groups or units.
    const asMealList = (plan) => (!plan || plan.items ? plan : {
      id: plan.id, name: plan.name,
      items: SLOTS.filter(([slot]) => plan[slot]?.food || plan[slot]?.protein || plan[slot]?.carbs || plan[slot]?.fat)
        .map(([slot, label]) => ({ id: `${plan.id}:${slot}`, label, ...plan[slot] }))
    });
    const asDay = (d) => d && { rest: !!d.rest, sessions: d.sessions ?? (d.workout ? [asWorkout(d.workout)] : []), meals: asMealList(d.meals) ?? null, tasks: d.tasks ?? null };
    const updateDays = (program) => ({ ...program, days: program.days.map(asDay) });

    const library = old(KEYS.library, null);
    if (library) {
      // Items saved before tags existed get them from their sample or, for meals, from what they contain.
      const tagsFor = (kind, item) => item.tags ?? find(sample.library[kind], item.id)?.tags ?? (kind === "meals" ? DAY_TAGS.filter((label) => item.items.some((m) => m.label === label)) : []);
      // Samples that gained supersets, circuits and the rest are swapped in once, unless the coach had edited them.
      const dressed = (t) => (!(library.version >= 3) && sample.plain[t.id] === JSON.stringify(t.exercises) ? { ...clone(find(sample.library.workouts, t.id)), name: t.name, tags: t.tags } : t);
      const shape = { workouts: (t) => dressed(asWorkout(t)), meals: asMealList, tasks: (t) => t };
      next[KEYS.library] = Object.fromEntries(Object.keys(shape).map((kind) => {
        // A library saved before the extra samples were added gets them once; after that, deleted ones stay deleted.
        const items = [...library[kind], ...(library.version ? [] : clone(sample.addedLibrary[kind]))].map(shape[kind]).map((t) => ({ ...t, tags: tagsFor(kind, t) }));
        giveIds(items.map((t) => ({ owner: t })), inUse);
        items.forEach((t) => stampAll(t, undefined, time));
        return [kind, items];
      }));
    }
    Object.values(next[KEYS.library] ?? sample.library).flat().flatMap(everything).forEach((r) => inUse.set(r.id, originOf(r)));
    sample.templates.flatMap(everything).forEach((r) => inUse.set(r.id, originOf(r)));

    if (keys.includes(KEYS.templates)) next[KEYS.templates] = old(KEYS.templates, []).map((t) => (t.deleted ? { id: t.id, deletedAt: time, createdAt: time, updatedAt: time } : settleNew({ coachId: sample.coach.id, ...updateDays(t) })));

    const programs = {};
    Object.entries(old(KEYS.programs, {})).forEach(([clientId, saved]) => {
      let list = saved;
      if (!Array.isArray(saved)) {
        // Before there was a list, a client had one program, with the ones it replaced kept apart.
        const before = profileOf(clientId) && sample.programsFor(profileOf(clientId)).before;
        const replaced = (old(OLD.past, {})[clientId] ?? []).map(({ until, ...p }, i) => ({ ...p, id: `old-${i}`, end: addDays(until, -1) }));
        const current = { ...saved, id: "now" };
        if (replaced.length && current.since > dayOne(current)) current.first = current.since;
        if (!replaced.length && before && endOf(before) < dayOne(current)) replaced.push({ ...clone(before), id: "before" });
        list = [...replaced, current];
      }
      // These ids were the same for every client.
      programs[clientId] = list.map((p) => settleNew({ ...updateDays(p), id: /^(now|before|old-\d+)$/.test(p.id) ? `${clientId}-${p.id}` : p.id, clientId, templateId: p.templateId ?? null }));
    });
    if (keys.includes(KEYS.programs)) next[KEYS.programs] = programs;

    // Check-offs, moods and kept scores were saved per "date|client". Check-offs follow the new ids of what they are about.
    const checkIns = {};
    const collect = (key, make) => Object.entries(old(key, {})).forEach(([at, value]) => {
      const [date, clientId] = [at.slice(0, 10), at.slice(11)];
      checkIns[at] = { ...(checkIns[at] ?? { id: checkInId(clientId, date), clientId, date }), ...make(value, clientId, date) };
    });
    collect(OLD.log, (ids, clientId, date) => {
      const list = programs[clientId] ?? (profileOf(clientId) ? Object.values(sample.programsFor(profileOf(clientId))).filter((p) => p?.days) : []);
      const program = list.find((p) => dayOne(p) <= date && endOf(p) >= date);
      const day = program?.days[daysBetween(program.start, date)] ?? null;
      const moved = new Map(Object.values(checkables(day)).flat().map(([mark, r]) => [`${mark}:${originOf(r)}`, `${mark}:${r.id}`]));
      return { done: ids.filter((id) => id !== "sample").map((id) => moved.get(id) ?? id), sample: ids.includes("sample") };
    });
    collect(OLD.moods, (mood) => ({ mood }));
    collect(OLD.scores, (score) => ({ score }));
    if (Object.keys(checkIns).length) next[KEYS.checkIns] = Object.values(checkIns).map((c) => stamp(c, undefined, time));

    const [info, archived, deleted] = [old(OLD.info, {}), old(OLD.archived, []), old(OLD.deleted, [])];
    const changed = [...new Set([...Object.keys(info), ...archived, ...deleted])];
    if (changed.length) {
      next[KEYS.clients] = changed.map((id) => (deleted.includes(id) ? { id, deletedAt: time, createdAt: time, updatedAt: time }
        : { ...clone(find(sample.clients, id)), ...info[id], id, archivedAt: archived.includes(id) ? time : null, updatedAt: time }));
    }

    const iso = (at) => (at ? new Date(at).toISOString() : time);
    if (keys.includes(KEYS.messages)) next[KEYS.messages] = Object.fromEntries(Object.entries(old(KEYS.messages, {})).map(([clientId, list]) => [clientId, list.map((m) => stamp({ id: newId(), clientId, ...m }, undefined, iso(m.at)))]));
    const invite = (status) => (i) => {
      const time = iso(i.sentAt);
      const templateId = [...(next[KEYS.templates] ?? []), ...sample.templates].find((t) => t.name === i.program)?.id ?? null;
      return stamp({ id: newId(), coachId: sample.coach.id, templateId, status, ...i, ...(i.plan && { plan: settleNew({ ...updateDays(i.plan), id: newId() }) }) }, undefined, time);
    };
    if (keys.includes(KEYS.invites)) next[KEYS.invites] = old(KEYS.invites, []).map(invite("Pending"));
    if (keys.includes(KEYS.inviteHistory)) next[KEYS.inviteHistory] = old(KEYS.inviteHistory, []).map(invite("Canceled"));

    if (!writeAll({ ...next, [KEYS.schema]: SCHEMA }) && Object.keys(next).length) held = next;
  };
  upgrade();

  RIUP.data = {
    onSaveError: (go) => { saveFailed = go; },
    getCoach,
    getClients, getClient, saveClient, setArchived, deleteClient,
    getPrograms, getProgramOn, saveProgram, savePrograms,
    getTemplates, saveTemplate, deleteTemplate,
    TAG_GROUPS, getTags, getLibrary, saveLibrary, getFavorites, toggleFavorite, getFavoriteExercises, toggleFavoriteExercise, getExercises, saveExercise, deleteExercise, restoreExercise, getKeptSearch, keepSearch, getUse, countUse,
    getCheckIns, getCheckIn, saveCheckIn, getMood, getNote, getWeight, getLoggedLoad, ateOtherwise, getKeptScore, keepScores,
    getMessages, addMessage, getReadAt, markRead,
    getInvites, getInviteHistory, addInvite, resendInvite, cancelInvite, restoreInvite,
    getTheme, saveTheme, resetAll
  };
})();
