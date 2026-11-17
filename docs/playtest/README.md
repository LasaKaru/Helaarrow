# Think-aloud playtest kit

What a scripted bot can't tell you: whether a new player understands the game,
enjoys it, and wants to keep playing. This kit is for running that with real
people before the Gold Master. Five to eight players per round find most of
the big problems; run a round, fix, run another.

| File | What it's for |
|---|---|
| this page | Who to recruit, the facilitator's script, the tasks, what to watch |
| [`observation-sheet.csv`](observation-sheet.csv) | One row per thing you see or hear, filled in live |
| [`survey.md`](survey.md) | Five minutes of questions after the session |
| [`sample-observations.csv`](sample-observations.csv) | A filled-in example, to see the format |
| `scripts/triage.mjs` | Turns every sheet into bug, balance, performance and usability tickets |

## Who to recruit

Aim for a mix, and write the setup in the `hardware` column:

- **2 who have never seen the game** and play action games now and then. They
  are the first-impression test, and the most valuable.
- **1 on a Steam Deck** (or a controller on a TV), never touching a keyboard.
- **1 on a low-end laptop** (integrated graphics, 8 GB, 1366×768 if possible).
- **1 action/shooter fan**, **1 story/exploration player**.
- **1 who plays in a language other than English** (the game has 18).
- Not: the team, friends who've watched it being made, or anyone who has
  played a build before (they can be in later rounds, not the first).

## Before the session

1. Fresh install of the release-candidate build from the Steam beta branch
   (not `npm run dev`), on the player's own machine where possible. Note the
   build number from the title screen.
2. Clear saves: Steam → Properties → turn Steam Cloud off for the test, and
   delete `%APPDATA%/Helarrow` (Windows), `~/.config/Helarrow` (Linux/Deck).
3. Record the screen and the voice (OBS, or Steam's game recording). Ask
   permission first and say what it's for.
4. One facilitator, sitting slightly behind the player. One note-taker if you
   can, filling in the observation sheet live. The time column is the time in
   the recording (mm:ss).

## The script (read it out; keep to it)

> "Thanks for helping. We're testing the game, not you — if something is
> confusing, that's the game's fault and exactly what we want to find.
>
> Please think aloud while you play: say what you're looking at, what you're
> trying to do, what you expect to happen, and anything that surprises,
> annoys or pleases you. If you go quiet I'll remind you.
>
> I can't help or answer questions while you play — I want to see what
> happens when I'm not there. If you are truly stuck for a few minutes I'll
> step in. You can stop at any time."

While they play, say only:

- "What are you thinking now?" — after ~20 seconds of silence.
- "What do you expect that to do?" — before they press something new.
- "What are you looking for?" — when they wander or open menus.
- Never: "try the …", "it's over there", "you need to press …". If they are
  stuck for **3 minutes**, help with the smallest hint and note the row as
  `severity 2` (a real player would have quit there).

## The tasks (about 60 minutes)

Give these one at a time, on a card, without explaining how:

1. **Start the game and play until you're told to stop.** (Up to 20 minutes.
   Don't mention the tutorial; watch whether it teaches them.)
2. **Change something in the settings you'd like different.** (Watch what
   they look for first: sensitivity, volume, graphics, language.)
3. **Find out what your next goal is.**
4. **Make your hero stronger in any way you can find.**
5. **Fight the warlord of this land.** (Load the prepared save if needed.)
6. **Quit, and come back to where you were.** (Save/load, as a player sees it.)
7. **Free play: do whatever you like for 10 minutes.** (What do they choose?)

## What to watch for, and how to write it down

One row per moment. Write what you **saw**, not what you think it means:
"Pressed right mouse three times, then Esc" beats "doesn't understand
controls". Put their words in `quote`.

Fill `type` and `severity` if you're sure; leave them empty otherwise and the
triage tool will guess from the words.

| Watch for | Usually |
|---|---|
| Crash, freeze, black screen, lost save, can't continue | bug, S1 |
| Fell through the world, stuck in geometry, a quest that won't finish | bug, S2 |
| Stutter, long load, fan noise, the frame rate falling in a fight | performance |
| "Too hard", "unfair", "pointless", dying the same way three times, never using a system | balance |
| Long pauses, wrong buttons, reading the same text twice, missing a prompt, asking "where?" | usability |
| Laughing, leaning in, "oh nice", replaying something for fun | praise (kept out of tickets, but read them) |

Severity: **S1** blocks release · **S2** a player would quit or lose real
progress · **S3** annoying, slows them down · **S4** polish.

Also note the **first time** they: draw the bow, hit something, die, open the
map, find the next goal. Those times, compared across players, are the
first-impression score.

## After the session

1. The survey ([`survey.md`](survey.md)), on paper or a form, before you talk
   about the game with them.
2. Two open questions, out loud: "What would you tell a friend about this
   game?" and "What was the most frustrating moment?" Note the answers.
3. Save the sheet as `P<nn>.csv` (one per session, same columns).

## Triage, before the Gold Master

```
node scripts/triage.mjs playtests/round1/*.csv playtests/round1/out
```

It merges every sheet, joins the same problem reported by different players
into one ticket, sorts tickets into **bug, balance, performance and usability**
by severity, and raises a ticket's priority when three or more players hit it.
It writes `tickets.md` to read, and `tickets.csv` to import into the issue
tracker (labels included). It ends by printing the **Gold Master gate**: no
open S1 or S2 bug, and no S1 performance ticket. The command exits 1 while
the gate is blocked, so it can stand in a release checklist.

In the triage meeting (the team, 30–60 minutes):

1. Read `tickets.md` top to bottom. Merge what the tool missed; split what it
   merged wrongly.
2. For each bug: reproduce on the RC build, attach the recording time, assign.
3. For balance: check against the numbers in `shared/` and the balance tests
   (`tests/balance.test.ts`) before changing anything — one player's "too
   hard" is a data point; three is a change.
4. For performance: note the hardware; compare with `npm run
   test:release:profile` on the same land.
5. Decide for each S1/S2: fix before Gold Master, or knowingly ship with it
   (write down why). Nothing S1 ships.
