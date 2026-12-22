# Robot Quest

A browser game that teaches coding and robotics. **So far (Phases 1, 2 and 4):** eight worlds with 48 missions, from picture blocks to real Python. Each world has a Free Play area. There is also a Robot Garage with badges. Classes and the teacher dashboard (Phase 3) are still to come.

| World | Robot | Ages | Main ideas |
|---|---|---|---|
| 1 Toy Workshop | Jojo | 5–7 | Steps, turns, bugs |
| 2 Robot Farm | Clover | 5–7 | Loops, carrying |
| 3 Ocean Explorer | Bubbles | 8–10 | Repeat until, sensors, nested loops |
| 4 Recycling City | Rusty | 8–10 | If and else, sorting |
| 5 Smart Factory | Cog | 11–13 | Measuring, variables, functions, line following. Blocks beside Python |
| 6 Rescue Mission | Ember | 11–13 | `while`, and/or/not, debugging, a maze. Blocks beside Python, then Python |
| 7 Space Station | Nova | 14–17 | Motor power, wheel encoders, calibration, noisy sensors, lists |
| 8 Robotics Championship | Vector | 14–17 | Proportional control, laser scan, state machines, mapping |

## Run it on your computer

1. Install [Node.js](https://nodejs.org) (the LTS version).
2. Open a terminal in this folder and run `npm install` (first time only).
3. Run `npm run dev` and open the address it prints.

**On a tablet, without publishing:** run `npm run build`, then `npm run share`. Open the "Network" address on a tablet on the same Wi-Fi. If it does not load, allow Node.js through the Windows firewall.

## Test it

- `npm test` checks the rules and every mission (seconds).
- `npm run test:e2e` plays every mission in a real browser at three screen sizes (a few minutes). If a dev server is already running, set `DEV_URL` to its address first. The first time, run `npx playwright install chromium`.

## Publish it with GitHub Pages

1. Create an empty repository on GitHub, for example `robot-quest`.
2. Push this folder to its `main` branch.
3. In the repository, open **Settings → Pages** and set **Source** to **GitHub Actions**.
4. Open the **Actions** tab. When "Publish" is green, the game is at `https://<username>.github.io/robot-quest/`.

Every later push to `main` tests and republishes the game. The site address is public: anyone with it can play.

## Good to know while testing with children

- **Settings → Open all missions** unlocks everything. **Erase progress** gives the next child a fresh start.
- The first Python mission downloads about 13 MB (Python itself). After that the browser usually keeps it.
- Progress is saved only on that device, in that browser.

## Known problems

- Read-aloud needs a voice installed on the device. If there is none, the game says so in Settings and shows text only. Then a child who cannot read has only the pictures and the pointing hand.
- Tested automatically in Chromium only. Safari (iPad) and Firefox have not been tried.
- An accessibility checker reports one issue inside Blockly's own block palette (a list without list items). Screen reader use of the block editor has not been tried by a person.
- Python has been played through automatically on this laptop. Its speed on a Chromebook or an older tablet has not been measured.
- The private preview on claude.ai has its own page rules. Python missions have not been confirmed to work there.
- Worlds 5–8 have not been tried by teenagers yet, so how hard they feel is an estimate.
- On an upright tablet, the longest programs (World 4) need scrolling. Holding the tablet sideways shows more.
- If a program ever hangs while the device is offline, Run may not work again until the connection returns.

See `PLAN.md` for what comes next and `DECISIONS.md` for why things are built this way.
