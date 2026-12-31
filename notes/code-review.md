# Code review

Line numbers are for commit `09a09ba`. If the code changes, they may shift.

## Flags

For the tests, open the live site or `programs.html` in Chrome. Open the console with Cmd+Option+J. If Chrome blocks pasting, type `allow pasting` and press Enter first.

### 1. sessionStorage: remembering searches

`js/api.js` never uses `sessionStorage` directly. It calls two functions, `getKeptSearch` and `keepSearch`, and those are in `js/data.js`, because our rule is that all saving happens there.

**`js/api.js`, lines 47-60**

```js
47    const searchExercises = async (text) => {
48      const term = text.trim().toLowerCase();
49      const kept = RIUP.data.getKeptSearch(term);
50      if (kept) return kept;
51      if (!running.has(term)) running.set(term, askWger(term).finally(() => running.delete(term)));
52      return running.get(term);
53    };
54    const askWger = async (term) => {
55      const query = new URLSearchParams({ name__search: term, language__code: "en", limit: MOST });
56      const data = await getJson(`${WGER}/exerciseinfo/?${query}`);
57      const answer = { total: data.count, exercises: data.results.map(asExercise) };
58      RIUP.data.keepSearch(term, answer);
59      return answer;
60    };
```

**`js/data.js`, lines 308-314**

```js
308    const SEARCHES = "riup.searches";
309    const MOST_SEARCHES = 20;
310    const keptSearches = () => { try { return JSON.parse(sessionStorage.getItem(SEARCHES)) ?? []; } catch { return []; } };
311    const getKeptSearch = (term) => keptSearches().find((s) => s.term === term)?.answer ?? null;
312    const keepSearch = (term, answer) => {
313      try { sessionStorage.setItem(SEARCHES, JSON.stringify([{ term, answer }, ...keptSearches().filter((s) => s.term !== term)].slice(0, MOST_SEARCHES))); } catch { /* no room: the search is just sent again next time */ }
314    };
```

**In plain words:** it's like a sticky note for the browser tab. The first time I search "squat", the app asks wger and writes the answer on the note (line 58). If I search "squat" again, it reads the note (lines 49-50) and doesn't ask wger. That is faster, and kinder to a free service.

- Storage can only hold text. `JSON.stringify` turns the answer into text, and `JSON.parse` turns it back.
- Only the last 20 searches are kept (`slice` on line 313).
- `try` and `catch` mean that if the browser refuses to save, the app keeps working and just asks wger again.

**How it's different from localStorage:**

| | sessionStorage | localStorage |
|---|---|---|
| How long it lasts | Until the tab is closed. A page reload keeps it | Until it's deleted, even after closing the browser |
| Who can see it | Only that tab | Every tab of this site |
| What we keep in it | Recent wger searches | The coach's work: programs, messages, invites, saved exercises |

Searches can be looked up again, so it's fine to lose them. The coach's work can't.

**Quick test:**

1. On the Programming page, click **Exercise database** and search for `squat`.
2. Paste this in the console. It lists the searches the tab remembers, so `squat` is in there:
   ```js
   JSON.parse(sessionStorage.getItem("riup.searches")).map((s) => s.term)
   ```
3. Reload the page and run it again. `squat` is still there.
4. Open a new empty tab, type the address of the same page, and run `sessionStorage.getItem("riup.searches")`. It says `null`, because each tab has its own note.

### 2. replaceChildren: swapping the old rows for new ones

**`js/main.js`, lines 3208-3213**

```js
3208      function drawDatabase() {
3209        const saved = new Set(getExercises().map((x) => x.wgerId));
3210        $("libMessage").textContent = database.message;
3211        $("sideList").replaceChildren(...database.exercises.map((x) => exerciseRow(`wger-${x.wgerId}`, { ...x, saved: saved.has(x.wgerId) })), ...(database.exercises.length ? [makeCredit()] : []));
3212        if (database.failed) $("sideList").innerHTML = '<div class="no-match"><div class="actions"><button class="btn quiet" type="button" data-retry>Try again</button></div></div>';
3213      }
```

**In plain words:** `sideList` is the box that holds the rows. The things inside a box are called its children. `replaceChildren` empties the box and puts new things in, in one step. Without it, the results for "row" would be added under the results for "squat".

Line 3211, piece by piece:

- `database.exercises.map(...)` makes one row for each exercise.
- `...` takes the rows out of their list, because `replaceChildren` wants them one by one.
- The last part adds the wger credit at the bottom, but only if there are results.

Line 3209 makes a list of the exercises I already saved, so their rows can show that. Line 3212 shows a **Try again** button if the search failed.

**Quick test:**

1. Search for `squat` in the exercise database, so there are rows.
2. Paste this in the console. All the rows disappear and only the text is left:
   ```js
   document.getElementById("sideList").replaceChildren("All gone!")
   ```
3. Search for `row`. The app uses `replaceChildren` too, so "All gone!" is swapped for new rows. Nothing saved was changed.

### 3. Ignoring late search answers

**`js/main.js`, lines 3215-3224**

```js
3215      const searchDatabase = async () => {
3216        const term = $("libSearch").value.trim();
3217        if (!inDatabase() || (term === database.term && !database.failed)) return;
3218        Object.assign(database, { term, exercises: [], message: "Searching...", failed: false });
3219        changeList();
3220        const answer = await findExercises(term);
3221        if (term !== database.term) return; // something else was typed meanwhile
3222        Object.assign(database, { failed: false }, answer);
3223        if (inDatabase()) changeList();
3224      };
```

The check is line 3221.

**In plain words:** answers from the internet don't always come back in the order I asked. Say I search "bench", then quickly change it to "squat". If "bench" is slow, its answer could arrive last and replace the squat results, while the search box says "squat".

There are two values to compare:

- `term` is what *this* search asked for. Each search has its own, and it never changes.
- `database.term` is what was asked for *most recently*. Line 3218 updates it with every new search.

Line 3220 waits for the answer. After waiting, line 3221 asks: "Is this still what the person wants?" If not, `return` stops here and the late answer isn't shown. This kind of problem is called a **race condition**.

The "Add exercise" window has the same check on line 3267: `if (asked !== term) return;`

**Quick test:** this makes only "bench" 8 seconds slower, until the page is reloaded.

1. On the Programming page, click **Exercise database**, then paste this in the console:
   ```js
   const realSearch = RIUP.api.searchExercises;
   RIUP.api.searchExercises = async (term) => {
     const answer = await realSearch(term);
     if (term === "bench") await new Promise((done) => setTimeout(done, 8000));
     console.log(term, "arrived");
     return answer;
   };
   ```
2. Search for `bench` and wait until it says "Searching...". Then change it to `squat`.
3. The squat results show up. A few seconds later the console says `bench arrived`, but the list still shows squats. That is line 3221 at work.
4. Reload the page to put everything back to normal.
