export type Kind = 'bug' | 'balance' | 'performance' | 'usability';
export type Row = Record<string, string | undefined>;
export interface Ticket {
  id: number; kind: Kind; area: string; title: string; severity: 1 | 2 | 3 | 4;
  reports: { text: string; quote: string; session: string; tester: string; time: string; repro: string }[];
  players: Set<string>; builds: Set<string>; hardware: Set<string>;
}
export const KINDS: Kind[];
export function parseCsv(text: string): Row[];
export function classify(row: Row): Kind | 'praise' | 'note';
export function severity(row: Row, kind?: string): number;
export function likeness(a: string, b: string): number;
export function triage(rows: Row[], opts?: { likenessMin?: number }): Ticket[];
export function goldMasterBlockers(tickets: Ticket[]): Ticket[];
export function ticketsMarkdown(tickets: Ticket[], source?: string): string;
export function ticketsCsv(tickets: Ticket[]): string;
