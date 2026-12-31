# RIUP Coach

A coach app for programs, check-ins and messages. Plain HTML, CSS and JavaScript: no build step, no dependencies. It must keep working when the pages are opened straight from disk, so use ordinary `<script>` tags, not modules.

It will grow into a coach app and a client app that share one backend and database.

## Rules

1. **All data goes through `js/data.js`.** Pages never touch `localStorage`. If a page needs something new, add a clearly named function there.
2. **Follow `DATA_MODEL.md`, and update it whenever data changes**, in the same change. If the shape of saved data changes, also raise `SCHEMA` and add a step to `upgrade()` in `js/data.js`, so nobody loses saved work.
3. **Every record has a unique `id`, `createdAt` and `updatedAt`.** `js/data.js` adds them when saving. Link records by id, never by name.
4. **All calls to outside services go in `js/api.js`.** No `fetch` anywhere else, and no secret keys in the code.
5. **Shared CSS lives in `css/styles.css`.** Colors come from the variables at the top of that file. No color codes elsewhere, and no `<style>` blocks in pages.
6. **No duplicate code across pages.** Look for an existing function or class first. Share it when a second place needs it.
7. **Say so if a change would make the move to a database harder**, before making it, and suggest an easier way. Examples: linking by name, saving something only on a page, needing all data at once, two apps writing the same field.

## Files

| File | Job |
|---|---|
| `js/utils.js` | Helpers without data: ids, dates, the shape of a program |
| `js/sample-data.js` | Demo clients, library and results. Only `js/data.js` uses it |
| `js/data.js` | Reads and saves everything |
| `js/api.js` | Calls to outside services: exercise search at wger |
| `js/exercises.js` | Shared parts for the exercise database: search messages, thumbnails, details. Only on pages that use it |
| `js/main.js` | The side menu on every page, and the five main pages |
| `js/exercise-finder.js` | The Exercise Finder page |
| `css/styles.css` | All styling |

Pages load the scripts in that order.

## Good to know

- Functions that save return `false` when the browser refuses. Check it, and keep what the person typed.
- To see whether two plans are the same, use `planText`. Comparing them as JSON fails, because copies have their own ids and dates.
- The side menu and top bar are still repeated in all six HTML files. Change them in all six, or move them into one place first.
- Test with fresh data (Reset sample data) and with data that was already saved.
