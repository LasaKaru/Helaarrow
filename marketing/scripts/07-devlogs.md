# 07 · Devlogs and behind the scenes (M061–M070)

Devlogs build trust: a real person making a real game. 2–5 min, 16:9, YouTube (with chapters), cut
into 30–60 s clips for Shorts, X and Reddit (r/IndieGaming, r/indiegames, r/gamedev on its weekly
threads, r/SriLanka for the local ones).

- **Voice:** **your own voice** is best (record it, or make a voice clone of yourself in ElevenLabs);
  otherwise the "Developer" voice · Multilingual v2 (steady over long takes). Talk like to a friend.
- **Picture:** gameplay, before/after splits, the in-game menus, quick screen recordings of the level
  editor-style views you have (debug cameras, wireframes) and photos of your desk or notebook.
- **Keep private:** the studio has chosen not to name its technology. **Never name the engine,
  libraries, frameworks or tools** in a devlog; say "our engine", "our tools", "the build".
- **Structure (every devlog):** hook (10 s) · the problem · what we tried · what we did · before/after ·
  what's next · ask a question for comments · wishlist line.
- **Script style below:** the lines in quotes are ready to read; the bullets are talking points to say
  in your own words.

---

## M061 · Devlog #1: Why ink? (3 min)

- **Hook (0:00):** "A world drawn in ink, and an enemy that steals its colour. Here's why Helarrow looks the way it does."
- **0:10 The idea:** we wanted the art style to *be* the story. When the Yakshas take a land, it goes back to ink; when you plant a banner, colour returns. Show: ink → colour wipe (shot `halong`).
- **0:45 Inspirations (no other games named):** ink paintings, temple murals, scroll paintings, Sri Lankan and Asian brushwork, paper textures.
- **1:15 How it works, simply:** "Every surface can be drawn two ways, as ink lines on paper, or painted in colour. The banner blends between them." Show the Look setting with Ink / Painted / Realistic / Anime.
- **2:00 What was hard:** making characters readable in pure black-and-white; we added outlines and a paper-coloured fill.
- **2:30 Ask:** "Which look would you play in: ink, painted, realistic or anime?"
- **2:45 End:** "Helarrow. If you like what you see, a wishlist on Steam helps a small studio more than you'd think."
- **Clips:** 0:45–1:15 (ink → colour) as a Short; the four-looks comparison as a carousel.

---

## M062 · Devlog #2: We made our trailer *inside* the game (4 min)

- **Hook:** "Every frame of our trailer was rendered by the game itself, one frame at a time. Here's why."
- **The problem:** screen-recording gives dropped frames and HUD clutter; a trailer must be perfect.
- **What we did:** a capture mode that stages each shot (where the hero stands, where the camera flies,
  which enemies appear), steps the game exactly one frame, saves a perfect image, and repeats. Some
  frames took 15 seconds each to draw; the whole trailer took hours.
- **Show:** a shot's frames as a flip-book, the same shot in ink and colour, the contact sheets.
- **Surprises:** the season followed the real clock, so snow melted halfway through a shot ("we pin the
  season now"); a daily-reward banner appeared over the HUD shot; the demon lion froze every time it
  growled (that one was a real bug, and fixing it fixed the game too).
- **Music and narration:** "the score was composed for the edit, so every drum hit lands on a cut".
- **Ask:** "Want a full breakdown of one shot?"
- **Clips:** the "snow melted mid-shot" story as a 45 s Short.

---

## M063 · Devlog #3: Building Sri Lanka in a game (4 min) · make Sinhala and Tamil versions

- **Hook:** "The first land you fly to in Helarrow is home. Here's how we drew Sri Lanka."
- **Sigiriya:** reference photos, scale, the lion's paws, how high the summit is versus how high it feels.
- **The Nine Arch Bridge and the train:** "you have to wave at the train".
- **Galle Fort's market:** crowds, lanterns, the clock tower; living-town systems.
- **The people:** villagers, fishermen, saffron-robed monks, musicians, grandmothers: everyone is a 3D
  character now.
- **The words:** the kastane, the Knuckles range, the Sinhala tag on the logo, Sinhala and Tamil in the
  language menu.
- **Ask:** "Sri Lankans: what should we add next? A place, a food stall, a festival?"
- **Clips:** Sigiriya before/after (early blockout vs now).

---

## M064 · Devlog #4: From blocky figures to 3D heroes (3 min)

- **Hook:** "Our heroes used to be blocks. Now they're this." (turntable of Kumara)
- **Then:** the first trailer (November 2026): chunky figures in a world of ink. Show a clip from
  `2026-11-12-first`.
- **Now:** four heroes modelled in full 3D: Kumara, Mei, Elowen, Arun; then the townsfolk, the monks,
  the city watch, the old villagers; then the lion and the warhorse.
- **Problems:** colours went missing in one build (fixed), textures got blurry (we brought back sharp
  textures and normal maps), models loaded late (we made them half the size and load ahead).
- **Ask:** "Which hero should get a new outfit first?"
- **Clips:** side-by-side "first trailer vs now".

---

## M065 · Devlog #5: Twenty-five lands that load fast (3 min)

- **Hook:** "Twenty-five lands, hundreds of models, and you shouldn't wait. Here's how."
- **Talking points:** models compressed to about half their size; a land opens with its own people ready
  and the rest download while you play; shaders warmed up so the first fight doesn't stutter; spawns
  spread over several frames; the boot screen with its bar and the bowstring sound.
- **Show:** loading bar 0→100, before/after load timing on screen (use your own measured numbers).
- **Ask:** "What's your PC or Steam Deck? We test on a lot of them."
- **Clips:** the boot screen with sound as a 15 s Short.

---

## M066 · Devlog #6: You told us, we fixed it: progress and the level map (2 min)

- **Hook:** "Players told us the progress bar never reached a hundred percent. They were right."
- **What was wrong:** the story moved to the next mission the moment you finished, so the bar jumped
  to the next mission's zero.
- **What we changed:** the finished mission now holds at 100% through its ending and the Level Complete
  card, which says "Progress 100%". The level map is now a menu you can play from: the open level plays,
  any finished level replays for stars while your story waits, locked levels tell you what opens them.
- **Show:** before/after of the bar, the level map clicks (see M043).
- **Thank:** name the community channel where the feedback came from (never a person without asking).
- **Ask:** "What should we fix next?"

---

## M067 · Devlog #7: Enemies that think (4 min)

- **Hook:** "Some of our enemies surrender. Some run for help. Some search for you."
- **Talking points:** Yakshas versus human warbands (raiders, samurai, sellswords); morale (they break
  and run), surrender, alarms that bring friends, searching where they last saw you, interrogation and
  disguise; forts and camps with a warlord in every land; Wardens and their moving weak point.
- **Show:** one encounter played three ways: loud, quiet, disguised.
- **Ask:** "Do you play loud or quiet?"
- **Clips:** "they called for help and I hid in the hay" as a Short.

---

## M068 · Devlog #8: Twenty languages, including Sinhala and Tamil (3 min)

- **Hook:** "Helarrow speaks twenty languages. The hardest two were the closest to home."
- **Talking points:** why Sinhala and Tamil first; fonts that can draw every script; text that grows
  longer in German and shorter in Japanese (layouts must breathe); Spain's Spanish versus Latin American
  Spanish; story voice-overs in several languages; volunteer translators welcome.
- **Show:** the same menu cycling through scripts.
- **Ask:** "Spot a translation we could do better? Tell us."
- **Clip:** the language cycle as a satisfying 10 s Short.

---

## M069 · Devlog #9: The sound of an arrow (3 min)

- **Hook:** "Close your eyes. This is a bow." (play the draw and release)
- **Talking points:** layering a draw (creak), the release (twang), the flight (whoosh) and the hit (thunk);
  the boot screen's sound (a bow loosed, the arrow's rush, a temple bell blooming); making the master
  volume calmer after players said it was too loud; the trailer score with taiko and flute.
- **Show:** waveforms lining up with the picture.
- **Ask:** "Headphones or speakers?"
- **Clips:** M060 is the Short version.

---

## M070 · Devlog #10: Steam Deck and smooth play (3 min)

- **Hook:** "Here's Helarrow on a Steam Deck."
- **Talking points:** bigger text and button prompts for the Deck's screen; the lag guard that lowers
  graphics a notch when a fight gets heavy, giving up the realistic look first; sharp-picture settings;
  controller glyphs that match your pad; gyro aiming.
- **Show:** Deck footage (filmed or captured), the Graphics settings.
- **Never claim** "Steam Deck Verified" unless Valve has verified it; say "built for Steam Deck".
- **Ask:** "Handheld or desk?"
