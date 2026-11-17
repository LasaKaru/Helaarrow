import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import { parseCsv, classify, severity, likeness, triage, goldMasterBlockers, ticketsCsv, ticketsMarkdown } from '../scripts/triage.mjs';

describe('playtest triage', () => {
  it('reads CSV with quotes, commas and line breaks inside fields', () => {
    const rows = parseCsv('session,observation,quote\nP1,"Stuck, could not climb","He said ""where now?""\nthen quit"\n\nP2,ok,\n');
    expect(rows).toHaveLength(2);
    expect(rows[0].observation).toBe('Stuck, could not climb');
    expect(rows[0].quote).toBe('He said "where now?"\nthen quit');
    expect(rows[1].session).toBe('P2');
  });

  it('sorts notes into bug, balance, performance and usability', () => {
    expect(classify({ observation: 'Game crashed when opening the map' })).toBe('bug');
    expect(classify({ observation: 'Big stutter when the siege starts, fps drops' })).toBe('performance');
    expect(classify({ observation: 'Warlord is too hard, one-shots the player' })).toBe('balance');
    expect(classify({ observation: "Didn't know how to draw the bow" })).toBe('usability');
    expect(classify({ observation: 'anything', type: 'perf' })).toBe('performance');
    expect(classify({ observation: 'Loved the music', type: 'praise' })).toBe('praise');
  });

  it('rates crashes and lost saves S1, getting stuck S2, and keeps the facilitator\'s own call', () => {
    expect(severity({ observation: 'Black screen after the intro' })).toBe(1);
    expect(severity({ observation: 'Lost my save after quitting' })).toBe(1);
    expect(severity({ observation: 'Got stuck behind the well, gave up' })).toBe(2);
    expect(severity({ observation: 'Text a bit small' })).toBe(4);
    expect(severity({ observation: 'Black screen', severity: 'S3' })).toBe(3);
  });

  it('merges the same problem from different players, and more players raise its priority', () => {
    expect(likeness('Could not find the village chief', 'could not find the chief in the village')).toBeGreaterThan(0.5);
    expect(likeness('Could not find the village chief', 'Arrows feel weak against bosses')).toBeLessThan(0.1);
    const rows = [
      { session: 'P1', area: 'tutorial', observation: "Didn't know how to aim the bow" },
      { session: 'P2', area: 'tutorial', observation: "didn't know how to aim with the bow" },
      { session: 'P3', area: 'tutorial', observation: "Didn't know how to aim the bow at all" },
      { session: 'P4', area: 'combat', observation: 'Game crashed when the warlord died' },
      { session: 'P5', area: 'menus', observation: 'Loved the title music', type: 'praise' },
    ];
    const t = triage(rows);
    expect(t).toHaveLength(2);
    expect(t[0].kind).toBe('bug');
    expect(t[0].severity).toBe(1);
    const aim = t.find((x) => x.kind === 'usability')!;
    expect(aim.reports).toHaveLength(3);
    expect(aim.players.size).toBe(3);
    expect(aim.severity).toBe(3); // S4 polish, raised a step by three players
    expect(goldMasterBlockers(t).map((x) => x.id)).toEqual([t[0].id]);
    expect(ticketsCsv(t).split('\n')[0]).toBe('id,title,kind,severity,area,players,labels,body');
    expect(ticketsMarkdown(t)).toContain('Gold Master gate: **blocked by 1 ticket(s)');
  });

  it('turns the sample sheet into tickets', () => {
    const rows = parseCsv(fs.readFileSync('docs/playtest/sample-observations.csv', 'utf8'));
    const t = triage(rows);
    expect(rows.length).toBeGreaterThan(10);
    expect(new Set(t.map((x) => x.kind))).toEqual(new Set(['bug', 'balance', 'performance', 'usability']));
    expect(t.length).toBeLessThan(rows.length);
  });
});
