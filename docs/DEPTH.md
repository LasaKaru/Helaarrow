# Depth of play (0.11.0)

Five systems that make fights, shots and story decisions matter more. The rules for each live in `shared/` so they can be tested; the game code applies them.

## D1 · Smarter enemies (`shared/squad.ts`, `src/ai/EnemyManager.ts`)

Yakshas fighting the same player form a squad.

- **Attacking and flanking:** two (or three) hold attack tokens and press in. The rest take flanking slots around the sides or behind the player instead of queueing in front. When a token frees up, a flanker closes in from where it stands.
- **Throwers:** they duck behind cover between throws (they pick hidden spots 14–26 m from you) and step out until they can see you. They aim where you will be, not where you are, missing a little on purpose. Rival archers lead their shots too.
- **Falling back:** the badly hurt retreat once, bind their wounds (+25% health) and return.
- **Calls:** a squad member shouts the move ("Surround them!", "Fall back!"). These are voiced.

Each family fights its own way:

| Family | Fighting style |
| --- | --- |
| Sanni Yakshas (Lanka, the Margin) | A warband: two press in, the others circle to your sides, throwers keep to cover |
| Oni (Yamato) | Berserkers: they always run, crowd in three at a time, and never retreat |
| Dokkaebi (Joseon) | Tricksters: they surround you and blink round to your back |
| Ghuls (Silk Road) | Pack hunters: they ring you at a distance, then all pounce at once |
| Naga (Angkor) | Ambushers: spitters stay hidden, biters slip round behind you |
| Bilu (Bagan) | A shield wall: they advance abreast at a walk and never flank |
| Migoi (Himalaya) | Hit and run: they strike, back off into the snow, and strike again |

## D2 · Warden set pieces (`shared/setpiece.ts`, `src/ai/Boss.ts`)

Every Warden fight has three phases.

**Weak points.** Each phase has its own weak point, which glows on the Warden:

| Weak point | How to hit it | Hit it | Hit elsewhere |
| --- | --- | --- | --- |
| Head | Aim high | ×1.6 | ×0.75 |
| Back | Get behind it | ×2 | ×0.65 |
| Ink heart | Strike in the 2.6 s after each big attack | ×2.5 | ×0.6 |

**The arena turns** in phases two and three. Each Warden has its own pair:

- a ring of fire closing in to a duelling circle, which burns anyone outside it;
- a flood of ink pools;
- a gale, which pushes arrows across the arena;
- darkness, in which only the weak point glows.

**The finish.** At 6% health in phase three, the Warden kneels for seven seconds.

- Only a headshot or a blade finishes it. Other hits glance off.
- Missing the window lets it rise with 12% health back.
- The finishing blow plays in slow motion with its own closing line, and long shots get the arrow cam.

Co-op players see all of this too: phase events are relayed, and the gale and darkness are derived from the phase on each player's machine.

## D3 · Skill archery (`shared/trickshots.ts`, `src/combat/Arrows.ts`)

| Trick | How | Bonus |
| --- | --- | --- |
| Ricochet | A shallow, full-draw shot glances once off stone or wood, keeping 72% of its speed, and hits a Yaksha | ×1.5 |
| Pinned | A strong shot banishes a Yakka or thrower with a wall within 3.5 m behind it, and the body stays nailed there | — |
| Split shot | A perfect, full-draw release in mid-air splits into three arrows | — |
| Long shot | Hit from 45 m or more | ×1.2 |
| Wind reader | A headshot from 25 m or more through a strong wind | ×1.25 |
| Skewer | One piercing arrow banishes two Yakshas | — |
| Focus | Headshots in a row: +5% each, up to +30%. Any miss or body shot breaks it | up to ×1.3 |

- Each trick has bronze, silver and gold tiers, with shards at each tier and a title for gold. Progress is shown on the skills screen.
- A wind gauge under the reticle shows which way the wind will carry your arrow while you draw.

## D4 · Choices change the world (`shared/choices.ts`, `shared/consequences.ts`, `shared/endings.ts`)

There are now six story choices. The three new ones change the world:

| Choice | Option | What it does |
| --- | --- | --- |
| The Harbour Fire (Galle) | Lead the people out | Everyone lives, but Galle struggles: prices are dearer |
| | Save the spice stores | Galle thrives, but one of its regulars is lost |
| The Last Militia (the magistrate) | Ravensmoor or Kingsbridge | The chosen city thrives. The other struggles and loses a regular |
| Lord Ashgrave (the finale) | End him | Red Quill patrols thin in every city |
| | Let him unwrite it | He lives, and the cult stands down while you are only "noticed" |

How a city's fortune shows:

- **A thriving city:** 30% more townsfolk and shop prices down 12%.
- **A struggling city:** 45% fewer townsfolk and prices up 18%.
- **Walking in:** a toast says what happened there.

**Endings.** When the Scribe's brush is kept or broken, the Scribe tells one of five endings, decided by the brush and by how many of four merciful choices you made:

- The Many Hands
- The Gentle Scribe
- The Balanced Page
- The Unwritten Road
- The Iron Page

Afterwords follow, saying what became of those you spared and the cities you helped. The ending is voiced and saved.

**The grand ending (END, `src/game/Ending.ts`, `src/ui/EndCredits.ts`).** When the last chapter is paid, the game saves, goes back to the title and plays the ending:

1. **The colours come home.** On the Margin's white page, bursts of every ink colour flood back.
2. **The tour.** The Scribe tells what became of each land, shown in colour: the sun on the Lion Rock at Sigiriya, the lanterns of Yamato's castle, the stone faces of Angkor, the tide around Mont-Saint-Michel, the pyramids over the Nile, and the fishing boats of Hạ Long Bay.
3. **The feast.** Fireworks rise over the keep in the Bone Meadows.
4. **The archer at rest.** A last close shot of your hero, with the bow lowered.
5. **THE END.** The words are painted in ink on the paper of the scroll: "Here ends the scroll of Hela. But ink never dries."
6. **The credits roll.** About 90 s: the cast, all 29 heroes, the 25 lands, who made the game (one list, `src/ui/creditsList.ts`, shared with the Credits screen), and a thank-you.
7. **The last card.** The Scribe's last line, the ending your choices earned (for example "The Gentle Scribe · Ending 2 of 5"), and a note that New Game+ is open.

The Scribe voices every line (`ENDING_NARRATION` and `ENDING_CODA` in `shared/narration.ts`). The ending's own theme, `cue_ending`, is a 170 s piece for flute, harp, strings and choir. It plays once from the first shot to the last card.

Holding any key or button for 1 s skips to the next part. Once a story is finished, **Watch the ending** on the title screen plays it again.

## D5 · Tales (`shared/tales.ts`, `src/game/Tales.ts`)

There are six hand-written stories, one in each of six secret cities. Each has its own cast and four to six steps (talking, travelling, finding something, fighting off an ambush), with a twist partway through and a two-way choice with its own ending and reward.

| Tale | City | Twist |
| --- | --- | --- |
| The Bell That Rang Twice | Ravensmoor | The ghost ringing the bell is a lost boy, keeping the Yakshas from the town |
| Salt in the Ledger | Galle | The thief is the clerk, feeding the widows of the drowned |
| The Fox's Wedding | Kyōhana | The "fox" is a ronin protecting the bride from a Red Quill agent |
| The Examination Thief | Hanyang | The scholar's own father stole his essay |
| Two Wells | Marakanda | Neither caravan fouled the well: a ghul lives in the cistern |
| The Mask Without a Face | Senkadagala | The apprentice stole the mask to dance it, and painted it better than his master could |

- Givers have a gold mark over them and show on the map.
- The current step shows as the HUD objective and as a map target.
- Progress is kept per tale.
- Tales run in the campaign when you play offline.

## Tests

- **Unit tests:** `tests/squad.test.ts`, `tests/setpiece.test.ts`, `tests/trickshots.test.ts`, `tests/consequences.test.ts` and `tests/tales.test.ts`.
- **Browser suite (`npm run test:browser`)** checks that:
  - a warband spreads round the player;
  - a Warden's arena turns, it kneels and it falls to a headshot;
  - a ricochet glances off a wall, and a pinned Yakka stays on the wall;
  - every tale's places are clear and one tale plays to its ending.
- **Story bot (`npm run test:story`)** answers all six choices.
