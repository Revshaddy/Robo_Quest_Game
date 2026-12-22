# Decisions

| # | Decision | Why |
|---|---|---|
| 1 | Addresses use `#` names, assets use relative paths | Works from any GitHub Pages subfolder and on refresh with no server rules |
| 2 | The same worker is reused and is ended only when a program hangs | Keeps Run instant and lets missions keep working if the connection drops |
| 3 | A bump ends the run | The brief says the robot stops where the problem happened. So `noCollisions` is always earned on success; it is used only in mission 1, as in the brief's example |
| 4 | Stars add up across attempts | A player can earn the short-program star and the bonus star with two different programs. That rewards trying another way |
| 5 | The robot must *finish* on the charger | Driving past it is a different result from stopping on it, and the feedback says so |
| 6 | Tapping a block adds it to the program (see 21 for where); dragging also works | Five-year-olds find tapping easier than precise dragging |
| 7 | Only blocks joined to the start flag run | Loose blocks would otherwise run in an order the player cannot see |
| 8 | Mission text lives in the mission file (as in the brief's example); interface text is in `src/i18n/en.json`. A language file may override mission text by ID | Keeps missions easy to add and still translatable |
| 9 | Read-aloud uses only voices installed on the device | Some browser voices send text to another company's server. If a device has no local voice, the text stays on screen and a note says so |
| 10 | Sound effects and music are generated in code | Original, tiny and nothing to license |
| 11 | Hints and stars were built in Phase 1, ahead of Phase 2 | They are part of the mission screen, so testing with children is more useful with them in |
| 12 | Python generation from blocks waits for Phase 4 | Worlds 1–4 never show Python, and it can only be tested properly once Pyodide is in |
| 13 | Blockly's API was checked against the installed 13.5 package | Its documentation pages returned "not found" on the day of the build |
| 14 | A content security policy is added to built pages | Blocks any request to another site, as a backstop for the privacy rules |
| 15 | A private preview is hosted on claude.ai for the Phase 1 review (`npx vite build --mode preview-link --outDir dist-preview`) | No GitHub account was available during the build. GitHub Pages remains the plan for the public site |
| 16 | World 1's robot is called Jojo, and the program is written "STEM Enrichment" to match the logo | Owner's decision after the Phase 1 review |
| 17 | Missions can have several rounds with different layouts, and one program must pass them all. Playback shows every round | Otherwise a sensor or `if` mission could be passed by counting squares, and the sensor would teach nothing |
| 18 | `color()` looks straight down. `distance()` counts clear squares ahead. `touching()` means the next square is blocked | One simple rule each, the same in blocks and in Python later |
| 19 | Picking up nothing, picking up with full hands, or dropping nothing stops the run | Same rule as a bump: stop where the problem happened and explain it |
| 20 | Worlds 1 and 3 are open from the start; Worlds 2 and 4 open when the world before is finished | These are the starting worlds for ages 5-7 and 8-10. No age needs to be asked or stored |
| 21 | A tapped block goes after the selected block, or inside a selected loop. A button leads out of the loop, and another removes the selected block | Makes loops and bug fixing possible without precise dragging |
| 22 | Every sortable color also has its own shape, on items, bins, floor pads and blocks | Color is never the only clue |
| 23 | Worlds 3 and 4 give the coding side more room than the robot's world, and block size follows the screen width | Word blocks with a question inside are wide and ran out of view on a tablet |
| 24 | The distance block shows `<` and `>` | Shorter than words, so it fits, and it matches real code. A hint explains it |
| 25 | Phase 4 was built before Phase 3 | Owner's choice. Phase 3 needs a Supabase project first |
| 26 | Worlds 5–8 use centimeters, seconds and compass degrees (0 is up, 90 is right). Floor squares are 20 cm | Players can measure on the screen, and the numbers match real robots |
| 27 | Block missions in Worlds 5–6 are written as Python in the mission file and turned into blocks | One source for both. A test proves that blocks and Python move the robot in exactly the same way |
| 28 | In blocks beside Python, blocks run as JavaScript and Python is only shown | As in the brief: players do not wait for Python to download |
| 29 | All sensors are read at the same moment. Asking the same one again waits 0.02 seconds for a new value | Reading left and then right wheel encoders one after the other made the robot seem to turn when it did not |
| 30 | Python code is stopped in three ways: simulated time, a count of loop jumps, and 6 seconds of real time | Covers loops that drive, loops that do nothing, and endless work inside one built-in function |
| 31 | Python code cannot use names such as `__class__` or `getattr`, and may import only math, random and similar libraries | Those names lead to the parts of Python around the player's code. The worker also has its network and storage functions removed, as a second wall |
| 32 | The graph gives each value its own small strip, and shows at most three. Logged values come first | Distances and wheel degrees do not fit on one scale |
| 33 | Long runs play back faster by default, and a Speed button changes it | A maze run takes more than a minute at real speed |
| 34 | The story and results are not read aloud by themselves in Worlds 5–8. The button is still there | Suits older players better |
| 35 | Worlds 5 and 7 are also open from the start | They are the first worlds for ages 11–13 and 14–17 |
| 36 | The rescue robot and kit use a white cross on green or a green cross on white | A red cross on white is a protected emblem |
| 37 | Students do not get database accounts. They call four server functions with a random token. Teachers use Supabase sign-in | A student has no way to ask for a table at all, so there is less to get wrong |
| 38 | Tables are in a schema that Supabase does not offer on the web, and also have row-level security | Two separate walls |
| 39 | To return, a student picks the parts of their nickname from lists. The game does not show who is in a class | A class code alone should not reveal other students |
| 40 | After 5 wrong picture secrets, that student waits 5 minutes, then longer each time, up to an hour. After 40 wrong codes in 10 minutes, that network waits | There are only 20,736 picture secrets. A whole school may share one network address |
| 41 | Class codes have no vowels and no look-alike characters | No accidental words, fewer typing mistakes |
| 42 | A student on a shared device has a separate record from Try It, removed at sign-out | The next child should not see it, and Try It progress is not mixed into a class |
| 43 | When two devices disagree, stars add up and the newest program wins | Nobody loses a star |
| 44 | No Supabase library: a small file sends the few requests needed | Keeps the first mission fast, and the tests can use the very same requests |
| 45 | The database tests run the real setup file in PGlite, a real Postgres engine | The rules are tested, not imitated |
| 46 | Old classes are deleted every night, and also whenever a teacher opens the dashboard | A free project may be asleep at night |
