'use strict';
/**
 * Steam relay co-op (L1): host and join co-op rooms through Steam, with no
 * game server of our own. Steam carries the packets over its relay network
 * (Steam Datagram Relay) when players can't reach each other directly.
 *
 * Host: the game creates its room on this PC's own room server as always;
 * then a friends-only Steam lobby advertises it. Friends who join the
 * lobby (from an invite, or Join Game in the friends list) send their room
 * messages over Steam P2P, and SteamRelayHost feeds them to the room server.
 *
 * Friend: the page's SteamSocket sends its messages here (steamnet:send),
 * and packets from the host go back to the page (steamnet:data).
 *
 * `client` is the steamworks.js API (or a fake in tests); `relayFor`
 * builds a SteamRelayHost over the local room server.
 */

const LOBBY_FRIENDS_ONLY = 1;
const SEND_RELIABLE = 2;
const CB_P2P_REQUEST = 6;
const CB_P2P_FAIL = 7;
const CB_JOIN_REQUESTED = 8;
const CB_LOBBY_CHAT = 5;
/** Members left the lobby (left, disconnected, kicked, banned). */
const LOBBY_GONE = new Set([1, 2, 3, 4]);
/** Seconds without a packet from the host before a friend gives up. */
const HOST_TIMEOUT = 20;
const MAX_PACKET = 512 * 1024;

/** `+connect_lobby 1234` on the command line: Steam launched us to join a friend. */
function lobbyFromArgs(argv) {
  const i = argv.indexOf('+connect_lobby');
  const id = i >= 0 ? argv[i + 1] : null;
  return id && /^\d{5,20}$/.test(id) ? id : null;
}

function createSteamNet({ client, relayFor, toPage, log = () => {}, now = () => Date.now() / 1000, protocol }) {
  let lobby = null;
  let role = null; // 'host' | 'client' | null
  let relay = null;
  let hostId = null;
  let lastFromHost = 0;
  let pendingJoin = null;
  /** The page has asked for joins (so later ones can go straight to it). */
  let pageReady = false;
  const handles = [];

  const sid = (p) => String(p && typeof p === 'object' && 'steamId64' in p ? p.steamId64 : p);
  const send = (peer, text) => {
    try {
      return client.networking.sendP2PPacket(BigInt(peer), SEND_RELIABLE, Buffer.from(text, 'utf8'));
    } catch (e) {
      log('steam send failed', e && e.message);
      return false;
    }
  };
  const members = () => {
    try {
      return lobby ? lobby.getMembers().map(sid) : [];
    } catch {
      return [];
    }
  };

  function stopHost() {
    if (relay) relay.close();
    relay = null;
    if (role === 'host') role = null;
    try {
      lobby?.leave();
    } catch {
      // Already gone.
    }
    lobby = null;
    try {
      client.localplayer.setRichPresence('connect', null);
    } catch {
      // Optional.
    }
  }

  function closeClient(reason) {
    if (role !== 'client') return;
    if (hostId) send(hostId, '{"t":"_bye"}');
    role = null;
    hostId = null;
    try {
      lobby?.leave();
    } catch {
      // Already gone.
    }
    lobby = null;
    if (reason) toPage('steamnet:closed', reason);
  }

  /** A friend asked to join through Steam: join the lobby, read the room and tell the page. */
  async function joinLobby(id) {
    try {
      const l = await client.matchmaking.joinLobby(BigInt(id));
      const data = l.getFullData ? l.getFullData() : {};
      if (protocol && Number(data.v) !== protocol) {
        try { l.leave(); } catch { /* ignore */ }
        toPage('steamnet:closed', 'Your friend is on a different version of HELARROW. Update both games and try again.');
        return null;
      }
      if (!data.room) {
        try { l.leave(); } catch { /* ignore */ }
        toPage('steamnet:closed', 'That game is no longer open.');
        return null;
      }
      if (role === 'host') stopHost();
      lobby = l;
      const info = { lobby: String(id), room: data.room, host: sid(l.getOwner()), hostName: data.name || '', mode: data.mode || 'campaign', zone: Number(data.zone) || 0 };
      if (pageReady) toPage('steamnet:join', info);
      else pendingJoin = info;
      return info;
    } catch (e) {
      log('lobby join failed', e && e.message);
      toPage('steamnet:closed', 'Could not join your friend’s game through Steam.');
      return null;
    }
  }

  // Steam callbacks: P2P requests, failures, invites, lobby leavers.
  const on = (cb, fn) => {
    try {
      handles.push(client.callback.register(cb, fn));
    } catch (e) {
      log('steam callback unavailable', cb, e && e.message);
    }
  };
  on(CB_P2P_REQUEST, ({ remote }) => {
    const r = String(remote);
    if ((role === 'host' && members().includes(r)) || (role === 'client' && r === hostId)) client.networking.acceptP2PSession(remote);
    else log('refused P2P session from', r);
  });
  on(CB_P2P_FAIL, ({ remote, error }) => {
    const r = String(remote);
    log('P2P session failed', r, error);
    if (role === 'host') relay?.drop(r, false);
    else if (role === 'client' && r === hostId) closeClient('Lost the connection to your friend.');
  });
  on(CB_JOIN_REQUESTED, ({ lobby_steam_id }) => void joinLobby(String(lobby_steam_id)));
  on(CB_LOBBY_CHAT, ({ lobby: l, user_changed, member_state_change }) => {
    if (!lobby || String(l) !== String(lobby.id) || !LOBBY_GONE.has(member_state_change)) return;
    const who = String(user_changed);
    if (role === 'host') relay?.drop(who, false);
    else if (role === 'client' && who === hostId) closeClient('Your friend stopped hosting.');
  });

  /** Read every waiting packet and route it (call often: about every 15 ms). */
  function pump() {
    let n = 0;
    try {
      while (n < 256) {
        const size = client.networking.isP2PPacketAvailable();
        if (!size) break;
        const p = client.networking.readP2PPacket(size);
        n++;
        if (!p || p.size > MAX_PACKET) continue;
        const from = sid(p.steamId);
        const text = p.data.toString('utf8');
        if (role === 'host' && relay) relay.receive(from, text, now());
        else if (role === 'client' && from === hostId) {
          lastFromHost = now();
          if (text === '{"t":"_bye"}') closeClient('Your friend stopped hosting.');
          else toPage('steamnet:data', text);
        }
      }
    } catch (e) {
      log('steam pump failed', e && e.message);
    }
    if (role === 'host' && relay) relay.tick(now());
    if (role === 'client' && hostId && now() - lastFromHost > HOST_TIMEOUT) closeClient('Lost the connection to your friend.');
    return n;
  }

  return {
    lobbyFromArgs,
    get role() {
      return role;
    },
    get lobbyId() {
      return lobby ? String(lobby.id) : null;
    },
    /** Host: advertise the room on a friends-only lobby. */
    async host(room, meta) {
      if (typeof room !== 'string' || !/^[A-Z0-9]{4,6}$/.test(room)) return { ok: false, error: 'bad room' };
      closeClient(null);
      stopHost();
      try {
        lobby = await client.matchmaking.createLobby(LOBBY_FRIENDS_ONLY, 4);
        const name = (() => { try { return client.localplayer.getName(); } catch { return ''; } })();
        lobby.mergeFullData({ room, v: String(protocol ?? ''), mode: String(meta?.mode ?? 'campaign'), zone: String(meta?.zone ?? 0), name: String(name).slice(0, 32) });
        lobby.setJoinable(true);
        relay = relayFor({ send }, (peer) => members().includes(peer));
        role = 'host';
        try {
          client.localplayer.setRichPresence('connect', `+connect_lobby ${lobby.id}`);
        } catch {
          // Optional: "Join Game" in the friends list.
        }
        return { ok: true, lobby: String(lobby.id) };
      } catch (e) {
        log('lobby create failed', e && e.message);
        stopHost();
        return { ok: false, error: 'Steam could not create a lobby.' };
      }
    },
    invite() {
      try {
        lobby?.openInviteDialog();
        return !!lobby;
      } catch {
        return false;
      }
    },
    stopHost,
    /** Friend: start talking to the host. */
    open(host) {
      if (typeof host !== 'string' || !/^\d{5,20}$/.test(host)) return false;
      if (role === 'host') stopHost();
      role = 'client';
      hostId = host;
      lastFromHost = now();
      try {
        client.networking.acceptP2PSession(BigInt(host));
      } catch {
        // Accepting early is a courtesy; the host's first packet opens the session too.
      }
      return true;
    },
    send(text) {
      if (role !== 'client' || !hostId || typeof text !== 'string' || text.length > MAX_PACKET) return false;
      return send(hostId, text);
    },
    close() {
      closeClient(null);
    },
    joinLobby,
    /** A join that arrived before the page was ready (launched from an invite). */
    takePending() {
      pageReady = true;
      const p = pendingJoin;
      pendingJoin = null;
      return p;
    },
    pump,
    dispose() {
      stopHost();
      closeClient(null);
      for (const h of handles) {
        try { h.disconnect(); } catch { /* ignore */ }
      }
    },
  };
}

module.exports = { createSteamNet, lobbyFromArgs, HOST_TIMEOUT };
