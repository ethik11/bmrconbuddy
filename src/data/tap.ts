/**
 * Passive network tap: observes JSON that Battlemetrics' own page already receives
 * (fetch, XHR and WebSocket messages) and hands a parsed copy to listeners.
 *
 * Read-only by design. The wrappers call the original implementation with the
 * original arguments and return its result untouched; they never send, block,
 * modify or replay anything. Every observer error is swallowed so the tap can
 * never break the page.
 *
 * Must be installed at document-start (before Battlemetrics' bundle runs), on the
 * page's real window (`unsafeWindow` in Tampermonkey).
 */

export interface TapEvent {
  via: 'fetch' | 'xhr' | 'ws';
  url: string;
  body: unknown;
}

type Listener = (e: TapEvent) => void;

const INSTALLED = '__bssNetworkTapInstalled';

/** Only Battlemetrics' own API / realtime traffic is interesting. */
export function isBattlemetricsDataUrl(url: string): boolean {
  return (
    /^\/_api\//.test(url) ||
    /^https?:\/\/(www\.)?battlemetrics\.com\/_api\//i.test(url) ||
    /^https?:\/\/api\.battlemetrics\.com\//i.test(url) ||
    /^wss?:\/\/[^/]*battlemetrics\.com(\/|$)/i.test(url)
  );
}

function safeParse(text: unknown): unknown {
  if (typeof text !== 'string') return undefined;
  const t = text.trimStart();
  if (t[0] !== '{' && t[0] !== '[') return undefined;
  try {
    return JSON.parse(t);
  } catch {
    return undefined;
  }
}

function urlOf(input: unknown): string {
  try {
    if (typeof input === 'string') return input;
    if (input && typeof input === 'object' && 'url' in input) return String((input as Request).url);
    return String(input);
  } catch {
    return '';
  }
}

export function installNetworkTap(
  win: Window & typeof globalThis,
  listener: Listener,
  match: (url: string) => boolean = isBattlemetricsDataUrl,
): void {
  const flagHost = win as unknown as Record<string, unknown>;
  if (flagHost[INSTALLED]) return;
  flagHost[INSTALLED] = true;

  const emit = (via: TapEvent['via'], url: string, body: unknown): void => {
    if (body === undefined) return;
    try {
      listener({ via, url, body });
    } catch {}
  };

  // ---- fetch ----
  const origFetch = win.fetch;
  if (typeof origFetch === 'function') {
    const tappedFetch = function (this: unknown, ...args: Parameters<typeof fetch>) {
      const result = origFetch.apply(this, args);
      try {
        const url = urlOf(args[0]);
        if (match(url)) {
          result
            .then((res) => {
              const ct = res.headers.get('content-type') || '';
              if (ct.indexOf('json') === -1) return;
              return res
                .clone()
                .text()
                .then((t) => emit('fetch', url, safeParse(t)));
            })
            .catch(() => undefined);
        }
      } catch {}
      return result;
    };
    win.fetch = tappedFetch as typeof fetch;
  }

  // ---- XMLHttpRequest ----
  const XHR = win.XMLHttpRequest;
  if (XHR && XHR.prototype) {
    const origOpen = XHR.prototype.open;
    XHR.prototype.open = function (this: XMLHttpRequest, ...args: unknown[]) {
      try {
        const url = urlOf(args[1]);
        if (match(url)) {
          this.addEventListener('load', () => {
            try {
              if (this.responseType === '' || this.responseType === 'text') {
                emit('xhr', url, safeParse(this.responseText));
              } else if (this.responseType === 'json') {
                emit('xhr', url, this.response);
              }
            } catch {}
          });
        }
      } catch {}
      return (origOpen as (...a: unknown[]) => void).apply(this, args);
    } as typeof XHR.prototype.open;
  }

  // ---- WebSocket (listen to incoming messages only) ----
  const OrigWS = win.WebSocket;
  if (typeof OrigWS === 'function') {
    win.WebSocket = new Proxy(OrigWS, {
      construct(target, args, newTarget) {
        const ws = Reflect.construct(target, args, newTarget) as WebSocket;
        try {
          const url = urlOf(args[0]);
          if (match(url)) {
            ws.addEventListener('message', (ev: MessageEvent) => {
              emit('ws', url, safeParse(ev.data));
            });
          }
        } catch {}
        return ws;
      },
    });
  }
}

const ID_LIKE_KEY = /^(\d+|[0-9a-f]{16,}|[0-9a-f-]{32,36})$/i;
/** Schema-name fields whose string value is safe (and needed) to show. */
const SAFE_VALUE_KEYS = new Set(['type', 't', 'messageType', 'source', 'action', 'key']);
/** Array elements are sampled once per distinct value of the first of these fields. */
const SAMPLE_BY = ['type', 'key', 'action'];

/**
 * Value-free structure of a payload, for learning a message format: objects keep
 * their keys, arrays show one sample per JSON:API `type`, primitives become their
 * type name. Only schema fields (`type`, `t`, `messageType`, `source`, `action`,
 * metadata `key`) keep their string value; id-like keys collapse to `<id>`. Never includes names, messages or
 * identifiers.
 */
export function describeTree(body: unknown, depth = 9): unknown {
  if (body === null) return 'null';
  if (Array.isArray(body)) {
    if (!body.length) return [];
    if (depth <= 0) return ['array(' + body.length + ')'];
    const byType = new Map<string, unknown>();
    for (const el of body) {
      let t = '*';
      if (el && typeof el === 'object') {
        const o = el as Record<string, unknown>;
        const f = SAMPLE_BY.find((k) => typeof o[k] === 'string');
        if (f) t = f + '=' + String(o[f]);
      }
      if (!byType.has(t)) byType.set(t, describeTree(el, depth - 1));
    }
    return ['×' + body.length, ...byType.values()];
  }
  if (typeof body !== 'object') return typeof body;
  if (depth <= 0) return '{…}';
  const out: Record<string, unknown> = {};
  let idKeys = 0;
  for (const [k, v] of Object.entries(body as Record<string, unknown>)) {
    if (ID_LIKE_KEY.test(k)) {
      if (idKeys++ === 0) out['<id>'] = describeTree(v, depth - 1);
      continue;
    }
    out[k] = SAFE_VALUE_KEYS.has(k) && typeof v === 'string' ? v : describeTree(v, depth - 1);
  }
  return out;
}

/**
 * One-line structural summary of a payload for debugging (types and keys only —
 * never values, so player data is not written to the console).
 */
export function describeShape(body: unknown): string {
  if (Array.isArray(body))
    return 'array(' + body.length + ')' + (body.length ? ' of ' + describeShape(body[0]) : '');
  if (!body || typeof body !== 'object') return typeof body;
  const o = body as Record<string, unknown>;
  const parts: string[] = [];
  if (Array.isArray(o.data)) {
    const types = new Set((o.data as { type?: unknown }[]).map((d) => String(d && d.type)));
    parts.push('data[' + (o.data as unknown[]).length + ']:' + [...types].join('|'));
  } else if (o.data && typeof o.data === 'object') {
    parts.push('data:' + String((o.data as { type?: unknown }).type));
  }
  if (Array.isArray(o.included)) {
    const counts: Record<string, number> = {};
    for (const d of o.included as { type?: unknown }[]) {
      const t = String(d && d.type);
      counts[t] = (counts[t] || 0) + 1;
    }
    parts.push(
      'included:' +
        Object.entries(counts)
          .map(([k, v]) => k + '×' + v)
          .join(','),
    );
  }
  const keys = Object.keys(o).filter((k) => k !== 'data' && k !== 'included');
  if (keys.length) parts.push('keys:' + keys.slice(0, 12).join(','));
  for (const k of ['t', 'type', 'event', 'op', 'action', 'channel']) {
    if (typeof o[k] === 'string') parts.push(k + '=' + o[k]);
  }
  return parts.join(' ');
}
