/**
 * Casting human voice actors (Phase 9). From the same script the neural
 * voices read (shared/voicescript.ts), builds the casting call (every role,
 * how much it says, what it should sound like) and each actor's booklet of
 * lines in story order. A recorded take named `<id>.wav` or `<id>.ogg` and
 * dropped into public/voice/<lang>/ replaces the generated one.
 */
import type { VoiceLine } from './voicescript';
import type { Casting } from './casting';
import type { VoiceKind } from './barks';

export interface Role {
  speaker: string;
  voice: VoiceKind;
  lines: number;
  /** Total running time of the role's lines, in seconds (each line's limit). */
  seconds: number;
  villain: boolean;
  /** How the role should sound, from its neural casting. */
  direction: string;
  /** Up to three of the role's longest lines, for auditions. */
  sides: string[];
}

const KIND_WORDS: Record<VoiceKind, string> = {
  man: 'adult man', woman: 'adult woman', elder: 'elder', child: 'child (or an adult who plays young)',
  yaksha: 'demon (snarling, inhuman)', brute: 'huge demon (very low, slow)', warden: 'demon lord (commanding, low)', ally: 'young fighter',
};

/** Plain words for a casting's pace and pitch, for the director's notes. */
export function directionFor(c: Pick<Casting, 'speed' | 'pitch'>, voice: VoiceKind, villain: boolean): string {
  const pace = c.speed <= 0.86 ? 'slow and deliberate' : c.speed <= 0.93 ? 'unhurried' : c.speed >= 1.04 ? 'quick' : 'natural pace';
  const pitch = c.pitch <= -3 ? 'very deep' : c.pitch <= -1.5 ? 'deep' : c.pitch <= -0.5 ? 'a little low' : c.pitch >= 2 ? 'high' : 'natural pitch';
  const parts = [KIND_WORDS[voice] ?? voice, pace, pitch];
  if (villain) parts.push('menace without shouting');
  return parts.join(', ');
}

/** Every role in the script, the biggest first; generic barks last. */
export function rolesFrom(lines: readonly VoiceLine[], cast: (speaker: string) => Casting, villain: (speaker: string) => boolean): Role[] {
  const by = new Map<string, VoiceLine[]>();
  for (const l of lines) by.set(l.speaker, [...(by.get(l.speaker) ?? []), l]);
  const roles: Role[] = [];
  for (const [speaker, ls] of by) {
    const v = villain(speaker);
    roles.push({
      speaker,
      voice: ls[0].voice,
      lines: ls.length,
      seconds: Math.round(ls.reduce((s, l) => s + l.seconds, 0)),
      villain: v,
      direction: directionFor(cast(speaker), ls[0].voice, v),
      sides: [...ls].filter((l) => l.kind !== 'bark').sort((a, b) => b.text.length - a.text.length).slice(0, 3).map((l) => l.text),
    });
  }
  const bark = (r: Role): number => (r.speaker.startsWith('bark:') ? 1 : 0);
  return roles.sort((a, b) => bark(a) - bark(b) || b.seconds - a.seconds || a.speaker.localeCompare(b.speaker));
}

/** A file-safe name for a speaker. */
export function roleFile(speaker: string): string {
  return speaker.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '').toLowerCase() || 'unknown';
}

/** What a delivered take must be, for every actor and studio. */
export const DELIVERY = [
  'One file per line, named exactly as the line id: `v1a2b3c4d.wav`.',
  'WAV, 48 kHz, 24-bit, mono; peaks below −3 dBFS; no music, effects or processing (no compression, EQ or reverb).',
  'Half a second of room tone before and after each line; a quiet, dry room (no echo).',
  'Keep within the line’s time limit where you can: subtitles and shots are timed to it. A little over is fine; the shot waits for the voice.',
  'Record two or three takes of the important lines and mark the best (`_best` in the name), or deliver only the best.',
  'Barks (shouts, grunts, calls): several variations each, full voice, mouth a little off the microphone.',
];

function fmtTime(s: number): string {
  const m = Math.floor(s / 60);
  return m ? `${m} min ${s % 60} s` : `${s} s`;
}

/** The casting call: one Markdown page listing every role. */
export function castingCallMarkdown(roles: readonly Role[], title = 'HELARROW — casting call'): string {
  const story = roles.filter((r) => !r.speaker.startsWith('bark:'));
  const barks = roles.filter((r) => r.speaker.startsWith('bark:'));
  const total = roles.reduce((s, r) => s + r.seconds, 0);
  const out = [
    `# ${title}`,
    '',
    `${story.length} speaking roles and ${barks.length} bark sets, ${roles.reduce((s, r) => s + r.lines, 0)} lines, about ${fmtTime(total)} of finished audio. One actor may voice several smaller roles.`,
    '',
    '| Role | Voice | Lines | Running time | Direction |',
    '|---|---|---|---|---|',
    ...story.map((r) => `| ${r.speaker} | ${r.voice} | ${r.lines} | ${fmtTime(r.seconds)} | ${r.direction} |`),
    '',
    '## Bark sets',
    '',
    '| Set | Lines | Direction |',
    '|---|---|---|',
    ...barks.map((r) => `| ${r.speaker.slice(5)} | ${r.lines} | ${r.direction} |`),
    '',
    '## Audition sides',
    '',
    ...story.slice(0, 20).flatMap((r) => [`### ${r.speaker}`, '', `*${r.direction}*`, '', ...r.sides.map((s) => `> ${s}`), '']),
    '## Delivery',
    '',
    ...DELIVERY.map((d) => `- ${d}`),
    '',
  ];
  return out.join('\n');
}

/** One actor's booklet: the role, the direction, then every line in story order with its id and context. */
export function bookletMarkdown(role: Role, lines: readonly VoiceLine[], text: (l: VoiceLine) => string = (l) => l.text): string {
  const out = [
    `# ${role.speaker}`,
    '',
    `**Voice:** ${role.voice} · **Lines:** ${role.lines} · **Running time:** ${fmtTime(role.seconds)}`,
    '',
    `**Direction:** ${role.direction}.`,
    '',
    '| # | File | Where | Max | Line |',
    '|---|---|---|---|---|',
  ];
  lines.forEach((l, i) => out.push(`| ${i + 1} | ${l.id} | ${l.context.replace(/\|/g, '/')} | ${l.seconds.toFixed(1)} s | ${text(l).replace(/\|/g, '/').replace(/\n/g, ' ')} |`));
  out.push('', '## Delivery', '', ...DELIVERY.map((d) => `- ${d}`), '');
  return out.join('\n');
}
