# Robot Quest: plan

## Architecture

```
 blocks (Blockly) ──► generated JavaScript ─┐
                                            ├─► Web Worker ─► simulator ─► timeline + result
 Python (Pyodide) ──────────────────────────┘                                    │
                                                                                 ▼
 page: canvas animates the timeline · highlights blocks · shows feedback · saves progress
```

- **The simulator decides everything.** Player code calls `robot.*`. The simulator works out what happens and records each step. Passing means the final simulator state meets the mission's checks. Code is never compared with a model answer.
- **The page only plays back.** Run, Step and Replay move through the recorded timeline.
- **Two simulators.** Worlds 1–4 move on squares (`sim.ts`). Worlds 5–8 move freely in centimeters with two driven wheels (`course.ts`), with small motor and sensor errors from a fixed seed.
- **Missions are data.** JSON files are checked against a schema. Adding one needs no engine change.
- **Static site.** Relative asset paths and `#` addresses work from any subfolder and survive a refresh.

## Folders

| Path | Contents |
|---|---|
| `brand/` | Original logo files, untouched |
| `public/` | Web-sized logos, browser icon, Blockly's own images |
| `src/engine/` | Mission schema, robot parts, simulator, scoring. No screen code |
| `src/worker/` | Web Worker that runs player code, and the page's side of it |
| `src/blocks/` | Custom blocks, JavaScript and Python generators, conversion to and from saved programs |
| `src/python/` | The Python side that runs player code safely, and plain-language error messages |
| `src/missions/` | One JSON file per mission |
| `src/render/` | Canvas art and animation |
| `src/audio/` | Sound effects, music and read-aloud |
| `src/store/` | Progress and settings saved on the device |
| `src/i18n/` | All interface text |
| `src/ui/` | React screens |
| `tests/` | Vitest (engine and missions) and Playwright (real browser) |

## Data model

**On the device**, one localStorage record:

- `settings`: voice, effects, music, reduced motion, all missions open
- `look`: chosen robot color and extra
- `missions[id]`: goal / blocks / bonus stars, attempts, failed runs in a row, latest program, chosen parts, Python text, and the Free Play floor

**In Supabase (Phase 3)**, with row-level security on every table:

| Table | Main fields |
|---|---|
| `approved_teachers` | email |
| `classes` | id, teacher_id, code, age_band, closed, last_activity |
| `students` | id, class_id, nickname, secret_hash, unlocked_worlds, last_activity |
| `progress` | student_id, mission_id, stars, attempts, fail_streak, latest_code, updated_at |
| `join_attempts` | class code or student, count, window (for limiting guesses) |

Class codes and picture secrets are checked only by server functions. The device record is the working copy; sync uploads it when a connection is available.

## Tasks

### Phase 1: First playable (stop for review)
- [x] Mission schema, grid simulator, checks, stars
- [x] Worker with simulated-time and real-time limits
- [x] Picture blocks: tap to add, drag, keyboard
- [x] Mission screen: goal, read-aloud, Run, Step, Stop, Reset, feedback, hints, stars
- [x] World 1: six missions, simple Build Bay (wheels), Jojo, workshop art, sound
- [x] Unit, mission and browser tests
- [ ] Live web link: private preview made; GitHub Pages waits for a repository
- [ ] Tried by hand on a real tablet and laptop (owner)

### Phase 2: Block worlds
- [x] Repeat, nested loops, `if`, `if/else`, repeat-until; `pick_up`, `drop`, `distance`, `touching`, `color`
- [x] Worlds 2–4 (18 missions), full Build Bay, badges, robot colors and accessories, Free Play
- [x] Color-sorting world uses shapes and labels as well as color

### Phase 3: Classes
- [ ] Needs from the owner: a Supabase project and the first teacher's email
- [ ] Student sign-in, sync, teacher dashboard, deletion and 12-month clean-up, privacy page, `PRIVACY-REVIEW.md`
- [ ] Data-access tests and both full journeys

### Phase 4: Python worlds
- [x] Continuous two-wheel simulator with seeded noise, sensors, encoders, scan
- [x] Pyodide worker, CodeMirror, plain-language errors, live graph
- [x] Python generated from blocks, tested against the JavaScript for the same actions
- [x] Worlds 5–8 (24 missions), four robots, Free Play, new badges and rewards
- [ ] Tried by teenagers, and on a Chromebook (owner)

### Phase 5: Finish and launch
- [ ] Hands-On Cards for all 8 worlds, accessibility review, Chromebook speed, offline cache
- [ ] `TEACHER-GUIDE.md`, `ADDING-MISSIONS.md`, final README and known-problems list
