import { describe, expect, it } from 'vitest';
import { STREAM_EFFECTS, StreamPoll, cleanChannel, parseIrc, parseVote, pickEffects } from '../shared/twitch';

describe('twitch chat parsing', () => {
  it('reads PRIVMSG lines with and without tags, and PINGs', () => {
    expect(parseIrc(':nila!nila@nila.tmi.twitch.tv PRIVMSG #helarrow :!2')).toEqual({ user: 'nila', channel: 'helarrow', text: '!2' });
    expect(parseIrc('@badge-info=;color=#FF0000;display-name=Kavi :kavi!kavi@kavi.tmi.twitch.tv PRIVMSG #helarrow :hello there\r\n')).toEqual({ user: 'kavi', channel: 'helarrow', text: 'hello there' });
    expect(parseIrc('PING :tmi.twitch.tv')).toEqual({ ping: ':tmi.twitch.tv' });
    expect(parseIrc(':tmi.twitch.tv 001 justinfan123 :Welcome, GLHF!')).toBeNull();
  });

  it('validates channels and votes', () => {
    expect(cleanChannel('#Helarrow_Live')).toBe('helarrow_live');
    expect(cleanChannel('no spaces')).toBeNull();
    expect(parseVote('!2', 3)).toBe(1);
    expect(parseVote('!vote 3', 3)).toBe(2);
    expect(parseVote('1', 3)).toBe(0);
    expect(parseVote('!4', 3)).toBeNull();
    expect(parseVote('gg !1', 3)).toBeNull();
  });
});

describe('chat decides polls', () => {
  it('one vote per viewer, changeable, earliest option wins ties', () => {
    const p = new StreamPoll(STREAM_EFFECTS.slice(0, 3), 10);
    expect(p.winner()).toBeNull();
    p.vote('a', 1);
    p.vote('b', 2);
    expect(p.winner()).toBe(1);
    p.vote('a', 2);
    expect(p.counts()).toEqual([0, 0, 2]);
    expect(p.voters(2).sort()).toEqual(['a', 'b']);
    expect(p.vote('c', 7)).toBe(false);
  });

  it('always offers a good and a bad choice', () => {
    for (let s = 0; s < 40; s++) {
      let h = s + 1;
      const rnd = () => ((h = (h * 16807) % 2147483647) / 2147483647);
      const fx = pickEffects(rnd);
      expect(new Set(fx.map((f) => f.id)).size).toBe(3);
      expect(fx.some((f) => f.good)).toBe(true);
      expect(fx.some((f) => !f.good)).toBe(true);
    }
  });
});
