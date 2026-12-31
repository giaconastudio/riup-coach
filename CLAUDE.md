# RIUP Coach

A coach app for programs, check-ins and messages. Plain HTML, CSS and JavaScript: no build step, no dependencies. It must keep working when the pages are opened straight from disk, so use ordinary `<script>` tags, not modules.

It will grow into a coach app and a client app that share one backend and database.

## Rules

1. **All data goes through `js/data.js`.** Pages never touch `localStorage`. If a page needs something new, add a clearly named function there.
2. **Follow `DATA_MODEL.md`, and update it whenever data changes**, in the same change. If the shape of saved data changes, also raise `SCHEMA` and add a step to `upgrade()` in `js/data.js`, so nobody loses saved work.
3. **Every record has a unique `id`, `createdAt` and `updatedAt`.** `js/data.js` adds them when saving. Link records by id, never by name.
4. **All calls to outside services go in `js/api.js`.** No `fetch` anywhere else, and no secret keys in the code.
5. **Shared CSS lives in `css/styles.css`.** Colors come from the variables at the top of that file. No color codes elsewhere, and no `<style>` blocks in pages.
   - **Core colors:** `--background`, `--text`, `--accent` (yellow), `--success` (green), `--amber` and `--error` (red). Any other color must be a lighter or darker shade of one of these, set as a variable in the same block.
   - **Light and dark mode:** the first block is dark, the second is light. Check every change in both. Use `--accent` only for solid yellow, with `--ink` for the text on it. Decoration, selected borders and dots are bright yellow in both modes. Only yellow text that has to be readable, such as links, uses `--accent-text`, which is a deep gold in light mode. Small yellow shapes get an edge of `--accent-edge`. Text on blue, red or a pillar color uses `--on-color`.
   - **Focus:** what the keyboard is on gets a 2px outline of `--focus`, 2px outside it: yellow in dark mode, deep gold in light mode. It goes inside (`outline-offset: -2px`) only where a scrolling box would cut it off. Never remove it without a replacement.
   - **Red text** uses `--error-light`, because `--error` is hard to read on cards. `--error` is for bars, borders and solid red.
   - **Progress:** bars and dots that show how good a score is are colored by value: below 60% `--error`, 60 to 79% `--amber`, 80% and up `--success`, on a gray track. Use `levelOf` in `js/main.js`. The limits, `LOW_BELOW` and `GOOD_FROM`, are only there, and At risk uses the same one. Sparkline lines stay gray. Bars for one pillar keep the pillar color, and time passed stays blue.
   - **Exceptions:** the pillar colors (`--training`, `--nutrition`, `--tasks`) and `--blue` are only for charts, tags and pillar labels. Never use them for links, buttons, dates or borders.
6. **No duplicate code across pages.** Look for an existing function or class first. Share it when a second place needs it.
7. **Say so if a change would make the move to a database harder**, before making it, and suggest an easier way. Examples: linking by name, saving something only on a page, needing all data at once, two apps writing the same field.

## Files

| File | Job |
|---|---|
| `js/utils.js` | Helpers without data: ids, dates, the shape of a program |
| `js/sample-data.js` | Demo clients, library and results. Only `js/data.js` uses it |
| `js/data.js` | Reads and saves everything |
| `js/theme.js` | Light or dark mode, before the page is drawn |
| `js/api.js` | Calls to outside services: exercise search at wger |
| `js/exercises.js` | Shared parts for the exercise database: search messages, thumbnails, details. Only on pages that use it |
| `js/main.js` | The side menu and footer on every page, and the five main pages |
| `js/exercise-finder.js` | The Exercise Finder page |
| `css/styles.css` | All styling |

Pages load the scripts in that order: the first four in the `<head>`, the rest at the end of the page.

## Accessibility

- Every page has a `header` with the side menu (`nav`), a `main` and a `footer`, and one `h1`. Headings go down one level at a time. `initShell` in `js/main.js` adds the footer.
- Pictures: exercises are "Bench Press demonstration", clients are "Photo of Maya Torres". Icons get `aria-hidden="true"`.
- Text has a contrast of at least 4.5 to 1 in both modes, also on hover.
- Everything you can click is a real button, link or field. Dialogs open with `showModal()`, keep Tab inside, close with Escape and put you back where you were.

## Good to know

- Functions that save return `false` when the browser refuses. Check it, and keep what the person typed.
- To see whether two plans are the same, use `planText`. Comparing them as JSON fails, because copies have their own ids and dates.
- **Phones:** up to 768px wide, the side menu is a bar at the top with a menu button, everything is one column, and tables are cards (`data-label` holds the column name). Text is at least 16px and anything you tap at least 44px tall. Check changes at 375px. The width is in `css/styles.css` and as `PHONE` in `js/main.js`.
- The side menu is still repeated in all six HTML files. Change them in all six, or move them into one place first.
- Test with fresh data (Reset sample data) and with data that was already saved.
