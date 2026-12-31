# Code trace: the wger exercise database

Line numbers are for commit `e4be2c6`. If the code changes, they may shift.

**The whole trip in one line:** I type "bench" → `searchDatabase` → `findExercises` → `searchExercises` → `fetch` → `.map()` → rows on the page.

## 1. The fetch call

**File:** `js/api.js`. The project rule is that all calls to outside services live in this file.

**The URL** is put together on lines 55-56. For "bench" it is:

```
https://wger.de/api/v2/exerciseinfo/?name__search=bench&language__code=en&limit=100
```

- `name__search`: the text to look for
- `language__code=en`: search English names
- `limit=100`: send back at most 100 exercises

**The method** is GET, which means "give me data, change nothing". The code never says GET, because `fetch` uses it by default. wger needs no key for this.

**The response** is handled in `getJson`, lines 9-13:

1. Line 10 sends the request and waits. It gives up after 20 seconds.
2. Line 11 checks `response.ok`. `fetch` doesn't treat a 404 or 500 as an error, so we throw one ourselves.
3. Line 12 turns the JSON text into a JavaScript object.

**The cache:** before sending anything, `searchExercises` (lines 47-53) looks for a kept answer to the same search. New answers are kept on line 58, in `sessionStorage`, until the browser tab closes.

**If it fails:** `findExercises` in `js/exercises.js` (lines 23-26) catches the error and returns a friendly message instead.

## 2. The .map() step

**File:** `js/api.js`, line 57: `data.results.map(asExercise)`

`.map()` runs one function on every item in a list and gives back a new list of the same length. Here the function is `asExercise`, lines 30-42.

**Before:** one raw exercise from wger, shortened. The real one has 17 fields.

```js
{
  id: 73,
  category: { id: 11, name: "Chest" },
  muscles: [{ id: 4, name: "Pectoralis major", name_en: "Chest", ... }],
  muscles_secondary: [{ name_en: "Shoulders", ... }, { name_en: "Triceps", ... }],
  images: [{ is_main: true, thumbnails: { medium: "https://wger.de/...png" }, ... }, ...],
  translations: [
    { language: 1, name: "Bankdrücken LH", ... },
    { language: 2, name: "Bench Press", description: "<p>Lay down on a bench...</p>", ... },
    ...
  ],
  equipment: [...], license: {...}, ...
}
```

**After:** seven simple fields.

```js
{
  wgerId: 73,
  name: "Bench Press",
  category: "Chest",
  image: "https://wger.de/...png",
  description: "Lay down on a bench...",
  muscles: ["Chest"],
  otherMuscles: ["Shoulders", "Triceps"]
}
```

What `asExercise` does:

- Line 31 picks the English translation (language 2), or the first one if there is no English.
- Line 32 picks the main picture, or the first one.
- Line 38 turns the HTML description into plain text, so code from outside can't run on our page.
- `??` means "if this is missing, use the next thing". `?.` means "don't crash if this is missing".

## 3. From exercises to rows

**File:** `js/main.js`

1. **Typing:** line 3212 listens to the search box. After a short pause it runs `searchDatabase` (lines 3104-3113). Enter searches right away.
2. **Loading:** line 3107 sets the message to "Searching...", and line 3109 waits for the answer.
3. **Late answers:** line 3110 ignores an answer if I have searched for something else since.
4. **Storing:** line 3111 puts the answer in the `database` object, and line 3112 redraws the list.
5. **Drawing:** `drawDatabase` (lines 3097-3102) shows the message. On line 3100 a second `.map()` turns each exercise into a row, and `replaceChildren` swaps the old rows for the new ones. The wger credit goes last.
6. **One row:** `exerciseRow` (lines 3078-3096) builds the name, category tag, Save button and "+". `esc()` makes text from wger safe to put in HTML.
7. **The picture:** line 3088 adds the result of `makeThumb` (`js/exercises.js`, lines 42-51): a barbell icon, with the photo on top if there is one.

If the search failed, line 3101 shows the **Try again** button instead of rows.

## Questions I might get

- **Why two `.map()` calls?** The first turns wger's data into our shape. The second turns our data into rows. If wger changes its format, only `js/api.js` should need changing.
- **Why `wgerId` and not `id`?** `id` is for our own records. `wgerId` is the exercise's number at wger.
- **What if there are more than 100 results?** Only the first 100 show, and the message says so (`js/exercises.js`, line 21).
