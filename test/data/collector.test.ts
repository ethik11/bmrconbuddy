import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { TapEvent } from '../../src/data/tap';

const ev = (via: TapEvent['via'], n: number): TapEvent => ({ via, url: '/_api/x', body: { n } });

describe('tap event fan-out', () => {
  let collector: typeof import('../../src/data/collector');
  beforeEach(async () => {
    vi.resetModules();
    collector = await import('../../src/data/collector');
  });

  it('replays everything seen before the dashboard first opens', () => {
    collector.collectTapEvent(ev('fetch', 1));
    collector.collectTapEvent(ev('ws', 2));
    const seen: TapEvent[] = [];
    collector.onTapEvent((e) => seen.push(e));
    expect(seen).toEqual([ev('fetch', 1), ev('ws', 2)]);
    collector.collectTapEvent(ev('ws', 3));
    expect(seen).toHaveLength(3);
  });

  it('drops live messages while the dashboard is closed, but keeps loaded pages', () => {
    const off = collector.onTapEvent(() => undefined);
    off();
    // On a profile page for a while: joins, leaves and bans go by unseen.
    collector.collectTapEvent(ev('ws', 1));
    collector.collectTapEvent(ev('fetch', 2));
    collector.collectTapEvent(ev('ws', 3));
    const seen: TapEvent[] = [];
    collector.onTapEvent((e) => seen.push(e));
    expect(seen).toEqual([ev('fetch', 2)]);
  });
});
