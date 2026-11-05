# Steam Deck Verified (Phase 9)

Valve reviews every game for the Deck and gives it one of four ratings
(Verified, Playable, Unsupported, Unknown). The review has four parts; this
is where HELARROW stands on each, and what can only be checked on a real
Deck before you ask for the review (Steamworks › your app › *Steam Deck
Compatibility* › *Request review*).

| Valve's check | In HELARROW | Status |
|---|---|---|
| **Input:** everything playable with the Deck's controls | Full gamepad parity (every menu, the map editor, photo mode, chat via preset phrases), gyro aiming through Steam Input | ✅ built |
| **Input:** the on-screen keyboard opens when text is needed | Focusing a text field (player name, room code, chat, map name) opens Steam's floating keyboard over it; leaving the field closes it (`src/platform/DeckKeyboard.ts`, `desktop/keyboard.cjs`) | ✅ built (Phase 9), check on a Deck |
| **Input:** the right button prompts | Prompts follow the controller: Xbox / Steam Deck letters by default (N26) | ✅ built |
| **Input:** a default controller configuration | Valve's gamepad template with gyro while the left trigger is held (docs/STEAM-PUBLISHING.md, step 2) | Set it in Steamworks › Steam Input |
| **Seamlessness:** no launcher, no warnings | The game starts straight into the title; no launcher, no account, no compatibility pop-ups | ✅ built |
| **Display:** the Deck's resolution (1280×800 or 1280×720) | The Deck profile renders at native 800p (G24); 16:10 layout | ✅ built |
| **Display:** text legible at 30 cm | The smallest interface text is 9–10 px at 800p (map legends); **UI scale** up to 150 % in Settings. Valve's guideline is at least 9 px | Check on a Deck; raise UI scale default to 1.1 on the Deck if any screen reads small |
| **System support:** runs on SteamOS | Native Linux build (Electron) or the Windows build through Proton; no anti-cheat, no third-party launchers | Check both on a Deck |
| **Performance** (not scored, but players notice) | Deck profile: medium detail, 40 FPS cap, dynamic resolution holding the cap, half the draw calls in busy cities (G24) | Check a busy city and a Warden fight hold 40 FPS |

## Checks on a real Deck

1. Install from the Steam library (beta branch is fine), launch from Game Mode.
2. Play the first hour with only the Deck's controls: menus, a mission, a
   Warden, the map, photo mode, the pause menu, Settings.
3. Change the player name and type a room code: the keyboard must open by
   itself over the field.
4. Read every screen at arm's length (inventory, journal, map legend,
   subtitles at default size).
5. Suspend and resume the Deck mid-fight; plug and unplug a monitor; switch
   the Deck to 40 Hz and back.
6. Check the battery life estimate in the Performance overlay (above about
   2 hours at the Deck profile is fine).

Fix anything found, then request the review. Valve tests on retail Decks and
emails the result; you can ask again after fixing what they report.
