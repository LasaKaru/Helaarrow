# Steam co-op, gyro aiming and the arrow cam (L1–L3)

## Steam relay co-op (L1)

**The problem.** Online co-op needed a public game server. The desktop build
already runs a small room server on every player's PC, but friends had no
way to reach it: "Join a room" only ever looked at your own machine.

**What it does now.** In the Steam build, Co-op Online has **Host and invite
Steam friends**. The game creates its room on your PC as always, then opens
a friends-only Steam lobby for it and the Steam invite dialog. Friends join
from the invite, from **Join Game** in their Steam friends list, or from a
cold start (Steam launches the game with `+connect_lobby`). Their messages
travel over Steam's P2P networking, which goes through Valve's relay
network (Steam Datagram Relay) when the two PCs can't reach each other
directly. No game server, no port forwarding, and nobody's IP address is
shown to the others.

How it fits together:

| Piece | Where | Job |
|---|---|---|
| Room server | `server/app.ts`, `server/rooms.ts` | Unchanged: rooms, host election, validation, rate limits |
| `startServer().attach` | `server/app.ts` | Opens a room-server connection that isn't a WebSocket |
| `SteamRelayHost` | `server/steamRelay.ts` | Host side: one room-server connection per Steam friend; lobby members only; drops friends who leave or go silent |
| `createSteamNet` | `desktop/steamnet.cjs` | Steam lobbies, invites, rich presence "Join Game", P2P packets, join requests |
| `SteamSocket` | `src/net/SteamSocket.ts` | Friend side: stands in for the WebSocket, so `NetClient` and the game don't change |

The wire format is the existing room protocol (JSON, one message per
packet), plus a goodbye packet. A friend on a different game version is
turned away with a message to update. If the host leaves, the room closes
for everyone (the room lives on the host's PC), with "Your friend stopped
hosting."

**Steamworks settings.** Nothing extra is needed for P2P and lobbies. For
"Join Game" in the friends list, rich presence `connect` is set
automatically. Test with two Steam accounts on two PCs (Spacewar, app 480,
works for development).

## Gyro aiming and rumble (L2)

**Gyro.** PlayStation (DualShock 4, DualSense) and Switch Pro controllers
have a motion sensor. The game reads it directly over WebHID: the desktop
build grants those controllers (and only those) on its own; in Chrome or
Edge, Settings › Controls has **Connect a controller for gyro**. While you
aim the bow, turning the controller turns the camera (Settings: **Gyro
aiming** auto/on/off, sensitivity, only while aiming, invert left/right and
up/down). Drift is calibrated away automatically whenever the controller
rests for a moment.

**Steam Input.** When Steam Input already translates the controller (the
game then sees an Xbox pad while a PlayStation or Nintendo controller is
plugged in), "Auto" leaves gyro to Steam, so it is never applied twice. For
the Steam Deck and for players who use Steam Input, set the game's
**recommended controller configuration** in Steamworks to the gamepad
template with **Gyro to Joystick Camera, active while the left trigger is
held** (the aim button). The game sees that as the right stick, so it works
with no game code.

**Rumble.** On any controller the browser can rumble (Xbox, PlayStation,
Steam Deck): a heartbeat that quickens and strengthens as the bow draws, a
buzz in the perfect-release window, a kick on release (harder on a perfect
shot) and a jolt when you are hit. **Controller rumble** in Settings sets the
strength, 0 turns it off.

## Arrow cam (L3)

On release the game flies the arrow ahead in thought (same gravity, wind
and collisions) to see what it will strike. If it will be a headshot from
28 m or more, the shot that ends a siege wave (10 m or more), or the shot
that fells a Warden on its last sliver of health, the camera rides the
arrow: a little behind, above and to one side, with letterbox bars. In solo
play the world slows so the flight lasts about two seconds however far the
shot; in co-op only the camera changes. When the arrow strikes, the camera
holds on the hit with a slow quarter orbit while the Yaksha bursts into ink,
and time eases back to full speed.

- Jump, dodge, melee or pause skips it; it never runs longer than 4 s.
- At most one every 10 seconds, so a volley doesn't become a slideshow.
- Off with **Arrow cam** in Settings › Graphics, and never with **Reduced
  motion** on, during the tutorial, scenes or photo mode.

The rules live in `shared/arrowcam.ts`; `Arrows.predict` is the look-ahead.

## Tests

- `tests/steamcoop.test.ts`: relay with the real room server and
  `startServer().attach`; the desktop bridge against a fake Steam (lobby,
  invites, P2P requests from members and strangers, goodbyes, timeouts,
  version mismatch, `+connect_lobby`); `NetClient` over `SteamSocket`.
- `tests/feel.test.ts`: gyro report parsing (DS4 / DualSense over USB and
  Bluetooth, Switch Pro), drift calibration and turning, the Steam Input
  rule, rumble pacing, arrow cam rules, timing and camera poses.
- The browser suite rides a real 40 m headshot with the arrow cam.
