import type { ComponentChildren } from 'preact';
import { useLayoutEffect, useRef, useState } from 'preact/hooks';

/** How fast overflowing text slides, in px per second. */
const SCROLL_PX_PER_SEC = 25;

/**
 * One line that never wraps or cuts off: when its content is wider than the
 * room it has, it slides back and forth (pausing at each end, and while the row
 * is hovered) so all of it can be read. Under reduced motion it scrolls by hand.
 */
export function ScrollLine({
  cls,
  title,
  children,
}: {
  cls: string;
  title?: string;
  children: ComponentChildren;
}) {
  const box = useRef<HTMLSpanElement>(null);
  const track = useRef<HTMLSpanElement>(null);
  const [shift, setShift] = useState(0);

  useLayoutEffect(() => {
    const measure = (): void => {
      if (!box.current || !track.current) return;
      const over = Math.max(0, Math.ceil(track.current.scrollWidth - box.current.clientWidth));
      setShift((prev) => (prev === over ? prev : over));
    };
    measure();
    if (typeof ResizeObserver === 'undefined' || !box.current) return undefined;
    const ro = new ResizeObserver(measure);
    ro.observe(box.current);
    return () => ro.disconnect();
  });

  const style =
    shift > 0
      ? {
          '--sl-shift': -shift + 'px',
          '--sl-time': Math.max(4, Math.round(shift / SCROLL_PX_PER_SEC) + 3) + 's',
        }
      : undefined;
  return (
    <span
      ref={box}
      class={cls + ' sl' + (shift > 0 ? ' sl--scroll' : '')}
      style={style}
      title={title}
    >
      <span ref={track} class="sl-track">
        {children}
      </span>
    </span>
  );
}
