# Chroma Awards · Season 2 · HELARROW entry

Everything for the submission form, ready to paste or upload.

| Field | File | Notes |
| --- | --- | --- |
| Logline (max 250) | [`logline.txt`](logline.txt) | 227 characters |
| Description (max 5000) | [`description.txt`](description.txt) | 4,301 characters, plain text with section headings in capitals |
| Gameplay trailer (about 30 s) | `helarrow-chroma-s2-trailer-30s-1080p.mp4` | 30.0 s, 1920×1080, 30 fps, H.264 High + AAC 320k, −14 LUFS. Cinematic letterbox, narration, game-style labels, end card |
| Montage version | `helarrow-chroma-s2-montage-clean-30s-1080p.mp4` | Same cut, full-frame 16:9, **no narration and no labels** (music and sound effects only) so it can be cut into montages freely. Ends on the same logo card |
| **Gallery thumbnail (the one to upload)** | `gallery-thumbnail/helarrow-chroma-s2-gallery-thumbnail-4k.jpg` (and `-1080p.jpg`) | 3840×2160 (16:9) composite key art made only from real in-game renders: Hạ Long Bay split into ink and colour, the Warden in the ink struck by Kumara's arrow, Rakta mauling a Yaksha, Kumara with Arun, Mei and Elowen loosing into the ink, logo and tagline. Rebuild: `tools/keyart/` |
| Thumbnails (10) | `thumbnails/helarrow-thumb-01…10-*.jpg` | 1920×1080 JPEG (already 16:9, so the gallery crop changes nothing). Logo top-left (top-right on 06), one big line, real gameplay frames |
| Audio stems | `stems/helarrow-chroma-s2-stem-{voice,music,sfx}.wav` | 48 kHz stereo, aligned to the trailer, for anyone recutting it |

## The trailer, shot by shot

| Time | Picture | Narration (ElevenLabs) |
| --- | --- | --- |
| 0:00 | Sigiriya's Lion Rock, drawn in ink | "The scribes of Hela drew the world in ink…" |
| 0:03.5 | The city of Kyōhana from the air, in ink | |
| 0:05.5 | The Yaksha horde over the archer's shoulder | "Then the Yakshas bled it dry." |
| 0:08 | **The drop:** Kumara draws his grandfather's bow | "Rise, archer of Hela." |
| 0:10 | The slow arrow, the hit, colour bursting out | "Draw the line. Loose the arrow." |
| 0:12.5 | Ink Step · Winter Brush · Ink Vortex + Thunder Sigil | |
| 0:16 | The four heroes · Rakta the demon lion · riding · co-op for four | |
| 0:22 | The samurai warband · a Warden | |
| 0:24.3 | Dawn at Hạ Long Bay: the ink brushed away, colour returns | "Write the world back in." |
| 0:27 | HELARROW end card · Coming soon on Steam | "Helarrow." |

Cuts follow the score's beat grid (120 bpm; the drop on 8.0 s, lifts at 14.5 s and 24.3 s).

## How it was made

- **Picture:** 100% real gameplay. Shots come from the game's own trailer and intro renders and from
  fresh, clean in-game captures (the trailer pipeline in `scripts/trailer/`: step, frost, vortex, ride,
  co-op). Nothing is AI-generated video. The end card says "All footage captured in-game."
- **Sound, all ElevenLabs** (flow "HELARROW · Chroma Awards S2 · 30s gameplay trailer" in the account):
  - Score: Eleven Music v2.5, 32 s instrumental, take 4 of 4 (chosen for its quiet opening, the drop on
    8.0 s and its 120 bpm grid).
  - Narration: Eleven v4, voice "Huw" (warm storyteller baritone), one read with audio tags, cut by its
    word timings onto the shots.
  - Effects: Sound Effects v3: bow draw, release and impact; ink whooshes; a colour-returning swell;
    cinematic booms.
  - Mix: voice ducked over the music (each line 5–12 dB above the bed), limited and normalised to −14 LUFS.
- **Rebuild:** the edit and thumbnail scripts used are kept beside this file in `tools/`
  (`edit.py main|clean`, `thumbs.py`). They need the ElevenLabs downloads in `tools/el/` (not committed).

## Before you submit

- Read the description once more and adjust the "How AI shaped it" paragraph to exactly what you want
  to disclose; it currently names an AI coding agent, neural text-to-speech for in-game voices, and
  ElevenLabs for the trailer's audio.
- Check the Chroma rules for the deadline (listings disagree: 31 December 2026 or 7 January 2027) and any
  file-size limit for the trailer (the main file is under 100 MB).
