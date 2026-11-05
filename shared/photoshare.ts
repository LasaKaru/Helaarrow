/**
 * Photo sharing (L3): the weekly featured photos.
 *
 * Each week's photo contest (G20) judges your pictures against a theme. Now
 * you can also submit your best of the week — a small JPEG and its score —
 * to the featured board. The best approved photos of the week (one per
 * player) are featured in the game, and last week's stay up as the winners.
 * A moderator approves submissions before anyone else sees them (or the
 * server owner can turn on auto-approval). Pictures for your own library go
 * to Steam screenshots from the desktop build, or download in a browser.
 * Pure rules shared by the server, the game and tests.
 */
import { weekIndex } from './challenges';

/** The largest thumbnail accepted (bytes once decoded). */
export const MAX_THUMB_BYTES = 64_000;
/** How many photos a week features. */
export const FEATURED_COUNT = 6;

export interface PhotoSubmission {
  /** Anonymous install id (one entry per player per week). */
  id: string;
  week: number;
  score: number;
  name: string;
  thumb: string;
  at: number;
  approved: boolean;
}

export interface FeaturedPhoto {
  name: string;
  score: number;
  thumb: string;
}

const NAME_RE = /[^\p{L}\p{N} _.'-]/gu;

/**
 * Check an untrusted submission; returns a clean copy (not yet approved) or
 * the reason it was refused. Only the current week (or the last, for a
 * picture taken just before the turn) is accepted.
 */
export function cleanSubmission(raw: unknown, now: number): PhotoSubmission | string {
  if (!raw || typeof raw !== 'object') return 'bad request';
  const r = raw as Record<string, unknown>;
  if (typeof r.id !== 'string' || !/^[a-z0-9]{8,32}$/.test(r.id)) return 'bad id';
  const week = weekIndex(now);
  if (r.week !== week && r.week !== week - 1) return 'wrong week';
  if (typeof r.score !== 'number' || !Number.isFinite(r.score) || r.score < 1 || r.score > 1000) return 'bad score';
  if (typeof r.thumb !== 'string' || !r.thumb.startsWith('data:image/jpeg;base64,')) return 'not a jpeg';
  const b64 = r.thumb.slice('data:image/jpeg;base64,'.length);
  if (!/^[A-Za-z0-9+/]+=*$/.test(b64)) return 'not a jpeg';
  const bytes = Math.floor((b64.length * 3) / 4);
  if (bytes > MAX_THUMB_BYTES || bytes < 500) return 'too big';
  // A JPEG starts with FF D8 FF ("/9j/" in base64).
  if (!b64.startsWith('/9j/')) return 'not a jpeg';
  const name = (typeof r.name === 'string' ? r.name : '').replace(NAME_RE, '').trim().slice(0, 20) || 'Archer';
  return { id: r.id, week: r.week as number, score: Math.round(r.score), name, thumb: r.thumb, at: now, approved: false };
}

/** Keep one submission per player per week: the higher score wins (a resubmitted photo needs approving again). */
export function upsert(list: PhotoSubmission[], s: PhotoSubmission): PhotoSubmission[] {
  const i = list.findIndex((x) => x.id === s.id && x.week === s.week);
  if (i < 0) return [...list, s];
  if (list[i].score >= s.score) return list;
  const out = list.slice();
  out[i] = s;
  return out;
}

/** A week's featured photos: approved, best score first, one per player. */
export function featuredFor(list: PhotoSubmission[], week: number, n = FEATURED_COUNT): FeaturedPhoto[] {
  return list
    .filter((s) => s.week === week && s.approved)
    .sort((a, b) => b.score - a.score || a.at - b.at)
    .slice(0, n)
    .map((s) => ({ name: s.name, score: s.score, thumb: s.thumb }));
}

/** Forget weeks older than `keep` (and cap the total), newest kept. */
export function prune(list: PhotoSubmission[], week: number, keep = 3, cap = 3000): PhotoSubmission[] {
  return list.filter((s) => s.week > week - keep).sort((a, b) => b.at - a.at).slice(0, cap);
}
