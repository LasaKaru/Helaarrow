import { parseIrc } from '../../shared/twitch';

/**
 * Read-only Twitch chat over the official IRC WebSocket, anonymously (no
 * login, no tokens): the "justinfan" guest nick can read any public chat.
 * Reconnects with backoff while enabled.
 */
export class TwitchChat {
  private ws: WebSocket | null = null;
  private channel = '';
  private retry = 0;
  private timer = 0;
  private wanted = false;
  connected = false;
  onMessage: (user: string, text: string) => void = () => undefined;
  onStatus: (text: string) => void = () => undefined;

  connect(channel: string): void {
    this.disconnect();
    this.channel = channel;
    this.wanted = true;
    this.open();
  }

  private open(): void {
    let ws: WebSocket;
    try {
      ws = new WebSocket('wss://irc-ws.chat.twitch.tv:443');
    } catch {
      this.onStatus('Could not reach Twitch chat');
      return;
    }
    this.ws = ws;
    ws.onopen = () => {
      ws.send('CAP REQ :twitch.tv/tags');
      ws.send('PASS SCHMOOPIIE');
      ws.send(`NICK justinfan${10000 + Math.floor(Math.random() * 80000)}`);
      ws.send(`JOIN #${this.channel}`);
      this.connected = true;
      this.retry = 0;
      this.onStatus(`Reading chat in #${this.channel}`);
    };
    ws.onmessage = (ev) => {
      for (const line of String(ev.data).split('\r\n')) {
        if (!line) continue;
        const r = parseIrc(line);
        if (!r) continue;
        if ('ping' in r) ws.send(`PONG ${r.ping}`);
        else if (r.channel === this.channel) this.onMessage(r.user, r.text);
      }
    };
    ws.onclose = () => {
      this.connected = false;
      if (!this.wanted || this.ws !== ws) return;
      this.retry = Math.min(this.retry + 1, 6);
      this.onStatus('Twitch chat dropped — reconnecting…');
      this.timer = window.setTimeout(() => this.open(), 1000 * 2 ** this.retry);
    };
  }

  disconnect(): void {
    this.wanted = false;
    window.clearTimeout(this.timer);
    this.ws?.close();
    this.ws = null;
    this.connected = false;
  }
}
