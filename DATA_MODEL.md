# Data model

What the app remembers, and how it fits together. `js/data.js` is the only code that reads or saves it. **When data changes, change this file in the same commit.**

There will be two apps on one backend: the **coach app** (this one) and a **client app** (not built yet). The "Written by" columns say who fills in what.

## Rules for every record

| Field | What it is |
|---|---|
| `id` | Text, unique across the whole app, never reused |
| `createdAt` | When it was made, as ISO text in UTC: `2026-12-16T14:20:00.000Z` |
| `updatedAt` | When it, or anything inside it, last changed |
| `sourceId` | Only on copies: the id of the record it was first copied from |

`js/data.js` fills these in when something is saved. Pages don't have to.

- **Copies are real copies.** Putting a workout on a day copies it. The copy gets its own ids, so editing the library never changes a client's plan.
- **Days** are local dates as text, `2026-12-16`, with no time zone.
- **`at`, `sentAt`, `canceledAt` and "last read"** are moments in milliseconds. A database should store them as timestamps.
- **Weeks run Monday to Sunday.**

## How it links

```
coach
├── client ............ client.coachId
│   ├── program ....... program.clientId, program.templateId (where it came from)
│   │   └── week ...... in program.weekList
│   │       └── day ... day.weekId, in program.days
│   │           ├── session ── exercise, group    (exercise.group = group.id)
│   │           ├── meal plan ── meal
│   │           └── task list ── task
│   ├── check-in ...... checkIn.clientId + date; done[] holds exercise, meal and task ids
│   └── message ....... message.clientId
├── template .......... template.coachId; same weeks and days as a program, without dates
├── library ........... workouts, meal plans and task lists to build days with
├── saved exercise .... savedExercise.coachId, savedExercise.wgerId (at wger, outside the app)
├── favorite exercise . favorite.coachId, favorite.wgerId (at wger, outside the app)
└── invite ............ invite.coachId, invite.templateId
```

Records below a program or template are saved *inside* their parent, so the nesting is the link. In a database each becomes a table with a parent id: `day.weekId`, `session.dayId`, `exercise.sessionId` and so on, plus a `position` for the order.

## Entities

### Coach
`getCoach`. One fixed coach until there are accounts. The name in the page menus is still written in the HTML.

| Field | Meaning |
|---|---|
| `name` | Shown in the greeting |

### Client
`getClients`, `getClient`, `saveClient`, `setArchived`, `deleteClient`

| Field | Meaning | Written by |
|---|---|---|
| `coachId` | Their coach | coach app |
| `name`, `email`, `goal` | Contact details and goal | coach app |
| `photo` | Address of a picture, or empty | client app, later |
| `their` | Optional, "her" or "his" for a sentence. "their" when missing | coach app |
| `archivedAt` | When archived, or null | coach app |
| `deletedAt` | When deleted, or null. Everything else about them is removed | coach app |
| `lastSeenAt` | Not saved. Worked out for sample clients; the backend should keep it | client app |

### Program
`getPrograms`, `getProgramOn`, `saveProgram`, `savePrograms`. Written by the coach app. A client's programs never overlap.

| Field | Meaning |
|---|---|
| `clientId` | Whose program it is |
| `templateId` | The template it was made from, or null |
| `name` | |
| `weeks` | How many weeks, 1 to 52 |
| `start` | The Monday of week 1 |
| `first` | The real first day, only when it begins mid-week |
| `end` | The last day, only when it made way for another program |
| `since` | The day it was added. Earlier days have no results |
| `weekList` | One **week** per week |
| `days` | `weeks × 7` entries, in order. Day `i` falls on `start + i`. Null means not planned |

### Template
`getTemplates`, `saveTemplate`, `deleteTemplate`. Written by the coach app. A program without a client or dates: `coachId`, `name`, `weeks`, `weekList`, `days`. A deleted built-in template leaves only its id and `deletedAt`.

### Week
Inside `weekList`: `number`, counted from 1. A week keeps its id when an earlier week is removed.

### Day

| Field | Meaning |
|---|---|
| `weekId` | Its week |
| `rest` | True on a rest day |
| `sessions` | List of **sessions**, may be empty |
| `meals` | One meal plan, `{ name, items: [meal] }`, or null |
| `tasks` | One task list, `{ name, tasks: [task] }`, or null |

### Session
A workout on a day: `name`, `exercises` in order, and `groups`.
A **group** is a superset or circuit: `type` (`superset`, `circuit`), `rounds` (circuits only), `rest` in seconds.

### Exercise
What is prescribed. What was really done goes in the check-in.

| Field | Meaning |
|---|---|
| `exercise` | Its name, as text |
| `sets` | 1 to 20 |
| `reps`, `unit` | Text and what it counts: `reps`, `range` ("8-10"), `sec`, `min`, `m`, `mi` |
| `load`, `loadUnit` | Number or null, in `lb`, `kg`, `rpe`, `rir`, `pct` (of one-rep max) or `body` |
| `rest` | Seconds, or null |
| `note` | Cues |
| `block` | `warmup`, `main` or `cooldown` |
| `group` | Id of its group in the same session, or null |
| `source` | `wger` when it was picked from the exercise database. Missing when the coach typed it |
| `wgerId` | With `source`: its number at wger. Both go away when the coach renames the exercise |

### Meal
`label` ("Breakfast"), `food`, and `protein`, `carbs`, `fat` in grams.

### Task
`text`.

### Library item
`getLibrary`, `saveLibrary`. Written by the coach app. Three kinds, each with `name` and `tags`:
**workouts** (`exercises`, `groups`), **meals** (`items`), **tasks** (`tasks`).

### Saved exercise
`getExercises`, `saveExercise`, `deleteExercise`, `restoreExercise`. Written by the coach app, with "Save to my library" on the Programming page. A single exercise in the coach's library, copied from the exercise database. It says what an exercise *is*. The exercise on a day says how much of it to do.

| Field | Meaning |
|---|---|
| `coachId` | Whose library it is in |
| `name`, `category`, `image` | As at wger. `image` is a web address, or empty |
| `description`, `muscles`, `otherMuscles` | Text, and two lists of muscle names |
| `source` | Where it came from. Always `wger` for now, shown as "From database" |
| `wgerId` | Its number at wger. A coach has each one at most once |

An exercise on a day and a saved exercise belong together when their `wgerId` is the same.

### Favorite exercise
`getFavoriteExercises`, `toggleFavoriteExercise`. Written by the coach app, on the Exercise Finder page. An exercise starred there. It is separate from saved exercises; when the page goes away, turn these into saved exercises.

| Field | Meaning |
|---|---|
| `coachId` | Whose favorite it is |
| `wgerId` | The exercise's number at wger. A coach has each one at most once |
| `name`, `category`, `image` | Copied from wger, so the card shows without a request. `image` is a web address, or empty |

Description and muscles are not saved. `getExercise` in `js/api.js` fetches them.

### Check-in
`getCheckIns`, `getCheckIn`, `saveCheckIn`. **The client app will write this.** One per client per day. Its id is `checkin-<clientId>-<date>`, so both apps always mean the same one.

| Field | Meaning | Written by | Today |
|---|---|---|---|
| `clientId`, `date` | Whose day it is | client app | saved |
| `done` | What was checked off: `x:`, `m:` or `t:` and the id of the exercise, meal or task | **client app** | saved |
| `mood` | `rough`, `low`, `okay`, `good` or `fired-up` | **client app** | read when present |
| `weight` | Body weight in lb | **client app** | read when present |
| `note` | A line to the coach | **client app** | read when present |
| `loggedSets` | See below | **client app** | not built yet |
| `sample` | True when `done` was made up for the demo | sample data | saved |
| `score` | The day's percentage, kept when its program was moved to other dates | coach app | saved |

**Logged sets** are planned: `{ id, exerciseId, set, reps, load, loadUnit, createdAt, updatedAt }`, one per set. `exerciseId` is the exercise on that day. Until then `getLoggedLoad` makes weights up.

Where a sample client has no saved value, `js/data.js` fills in a made-up one from `js/sample-data.js`. `getCheckIns` returns only what was really saved.

### Message
`getMessages`, `addMessage`: `clientId`, `from` (`coach` or `client`), `text`, `at`. **Both apps write these.**

### Invite
`getInvites`, `getInviteHistory`, `addInvite`, `resendInvite`, `cancelInvite`, `restoreInvite`. Written by the coach app.

| Field | Meaning |
|---|---|
| `coachId`, `name`, `email` | Who invites whom |
| `program`, `templateId` | The starting program's name, and its template when there is one |
| `start`, `plan` | Only when a program was built for them: first day, and a copy of its weeks and days |
| `status` | `Pending`, `Accepted`, `Expired` or `Canceled` |
| `sentAt`, `resent`, `canceledAt` | |

Accepting one doesn't work yet. It should create the client, and put a `clientId` on the invite.

## Settings, not records
Small preferences of the coach, without ids or dates of their own: favorite library items, own tags per kind, how often each item was used, and when each conversation was last read. In a database they get a coach id.

Light or dark mode (`getTheme`, `saveTheme`) is `light`, `dark`, or missing when the coach follows the computer's setting. It belongs to the device, so it can stay in the browser. "Reset sample data" keeps it.

The last 20 searches in the exercise database are kept in sessionStorage until the browser tab closes, so the same search isn't sent twice. They are not records and don't move to a database.

## Where it is saved now
In the browser's localStorage, under keys that start with `riup.`, listed at the top of `js/data.js`. `riup.schema` is the version of this model, now **2**. When saved data changes shape, raise it and add a step to `upgrade()`.

## Moving to a database: what to know
1. **Waiting.** Functions in `js/data.js` answer at once. A server doesn't, so pages will need to wait and show loading. This is the biggest job.
2. **Whole programs are saved at once.** Two people editing one program would overwrite each other. Save by day or by record instead.
3. **Demo results are mixed into the reading functions.** Delete `js/sample-data.js` and the parts of `js/data.js` that use it.
4. **Accounts.** Nothing checks who is asking. The backend must: a coach sees only their clients, a client only themselves.
5. **`done` ids** have a prefix. In tables this is a type and an id.
6. **Most exercises are plain text.** Progress on one lift over time needs a shared exercise list with ids. Exercises from the database already have one in `wgerId`; typed ones don't.
