# From script to finished video

## Once, at the start

1. **Make the voices** in `voices.md` with Voice Design and save them with those exact names.
2. **Upload the dictionary** `pronunciation.pls` (Pronunciation dictionaries) and attach it to the
   projects you create.
3. **Make a sound-effects folder**: generate the SFX in `sound-effects.md` you will use most
   (SFX-01 to SFX-08, SFX-11, SFX-17, SFX-36, SFX-37) and download them as WAV.
4. **Capture a footage library** from the game (below), so most scripts need no new capture.

## Capturing the game

- **Clean shots (no HUD):** the trailer pipeline in `scripts/trailer/` stages and records shots frame
  by frame at 1080p (see its README; `shots.mjs` has 24 ready shots: sigiriya, inkcity, horde,
  hero, release, step, frost, vortex, ride, city, angkor, castle, halong, mont, village, musket,
  coop, warden, heroes, lion, warband, market, forest, hud; copy one to stage your own). Frames land in `build/trailer/frames/<shot>/`; join them with ffmpeg at 30 fps.
- **Live play:** record the game window with OBS at 1080p60. Turn on photo mode for stills.
  For a clean picture turn off damage numbers and the minimap in Settings.
- **Vertical (9:16):** capture at 1920×1080 and crop the centre third, or set the window to
  1080×1920 in the browser build (`npm run dev`, then resize the window) for a true vertical frame.
- **The finished videos** are already in `desktop/steam/trailer/` (trailer, intro, gameplay, first
  trailer): cut them up for Shorts and posts.

## For each script

1. **Voice.** Studio (or Text to Speech) › choose the voice and model from the script › paste the
   lines from the **Voice** column one at a time (one line = one clip, easier to time). Generate 2–3
   takes, keep the best. Export WAV, 44.1 or 48 kHz.
2. **Sound.** Generate or pick the effects named in the **Sound** column.
3. **Edit.** In your editor (DaVinci Resolve is free), lay the footage to the shot list's timings,
   then the voice clips, music, effects. Put the big lines in Bangers (see `brand-voice.md`).
4. **Mix.** Voice at about −6 dB under full scale peaks, music bed about 12–15 dB below the voice
   (duck it under speech), effects between. Aim for **−14 LUFS** for YouTube, Steam and social,
   −16 LUFS for podcasts, peaks under −1 dBTP.
5. **Captions.** Burn captions into every vertical video (most people watch muted). The voice text
   in the script is the caption text.
6. **Export.** H.264, 1080p, 30 or 60 fps, 8–12 Mb/s, AAC 320 kb/s. Vertical: 1080×1920.
7. **Post** with the caption and hashtags in the script. Pin the Steam link.

## Credits (plan your month)

Character-based credits: roughly **one credit per character** of text on the standard models
(cheaper on Flash). A 60 s trailer narration is about 600–900 characters; with three takes,
about 2,000–3,000 credits. Sound effects and dubbing use credits too (shown before you generate).
Check your remaining credits in the dashboard; a Creator month comfortably covers the 100 scripts
here if you generate takes sensibly (draft on Flash, final on v3).

## Rules worth knowing

- **Commercial use:** paid plans allow commercial use of the audio you generate; keep your
  subscription active while you publish, and read ElevenLabs' current terms for your plan.
- **No real-person clones without consent.** The cast here is all Voice Design (invented voices).
  Cloning yourself is fine; cloning anyone else needs their written permission.
- **Disclose AI voices where the platform asks.** YouTube and TikTok ask you to label realistic
  synthetic content; a narrator for a fantasy game is usually fine to label as "AI-generated voice"
  in the description. Steam asks developers to disclose AI-generated content used in the game and
  its store page in the Content Survey: if store trailers use AI voices, mention it there.
- **Music:** only use music you made (the trailer score), generated with a tool that grants you the
  rights, or licensed stock. Never use a song from another game or film.
- **Footage:** only HELARROW footage. Never show another game, even for a comparison.
