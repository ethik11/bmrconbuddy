/**
 * Stylesheet for the replacement UI. It is injected into the app's shadow root, so
 * nothing here can leak into Battlemetrics (and Battlemetrics' Bootstrap can't leak
 * in). Kept as a JS string like `dom/css.ts`.
 */
/**
 * The whole dashboard is drawn this much larger than its CSS pixels (text, rows,
 * icons, spacing alike). Code that turns screen measurements into CSS sizes
 * divides by it.
 */
export const UI_ZOOM = 1.06;

export const UI_CSS = `
:host {
  all: initial;
  display: block;
  --bg: #121519;
  --panel: #181c22;
  --panel-2: #1e232b;
  --row-hover: #232a34;
  --border: #2a313c;
  --border-soft: #222831;
  --text: #dde3ec;
  --text-2: #aab4c3;
  --muted: #7d8899;
  --accent: #2dd4bf;
  --admin: #22d3ee;
  --red: #f87171;
  --orange: #fb923c;
  --yellow: #facc15;
  --green: #4ade80;
  /* Indigo, not Team 1's blue, so chat never reads as a team colour. */
  --blue: #818cf8;
  --purple: #c084fc;
  --tk: #ef4444;
  --team1: #60a5fa;
  --team2: #f59e0b;
  --radius: 6px;
  --radius-sm: 4px;
  /* Hover borders, scrollbars and neutral bars. */
  --border-strong: #3a4352;
  /* Dark text on a solid colour fill (team badges, Confirm, the new-lines pill). */
  --on-color: #0b0e12;
  --font-mono: ui-monospace, SFMono-Regular, Consolas, monospace;
  /* Four text sizes, used everywhere (nothing smaller than --fs-label):
     labels, column heads, chips and tags / secondary text, times, details /
     main text: names, feed lines, inputs / team headers. */
  --fs-label: 11px;
  --fs-small: 12px;
  --fs-body: 12.5px;
  --fs-title: 14px;
  font: var(--fs-body)/1.4 system-ui, -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
  color: var(--text);
}
*, *::before, *::after { box-sizing: border-box; }
button, input, select, textarea { font: inherit; color: inherit; }
a { color: inherit; text-decoration: none; }
.root { zoom: ${UI_ZOOM}; height: 100%; }
.sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); }

/* ---------- shell ---------- */
.app {
  display: flex;
  flex-direction: column;
  height: 100%;
  background: var(--bg);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  overflow: hidden;
}
.boundary { padding: 16px; gap: 10px; align-items: flex-start; color: var(--text-2); }
.boundary p { margin: 0; }
.app--bar-only { height: auto; overflow: visible; } /* menus drop below the bar in Classic */
.app--bar-only .header { border-bottom: 0; }
.header {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 8px 12px;
  background: var(--panel);
  border-bottom: 1px solid var(--border);
  /* One line always: the match info gives way (ellipsis) before anything wraps. */
  flex-wrap: nowrap;
  min-width: 0;
}
.brand, .view-switch, .settings { flex: none; }
.brand { display: flex; align-items: center; gap: 8px; font-weight: 700; letter-spacing: .2px; }
.server-pill {
  padding: 2px 8px;
  border-radius: 999px;
  background: color-mix(in srgb, var(--accent) 18%, transparent);
  color: var(--accent);
  border: 1px solid color-mix(in srgb, var(--accent) 45%, transparent);
  font-size: var(--fs-label);
  font-weight: 700;
}
.tools { flex: 1; display: flex; align-items: center; gap: 6px; min-width: 0; }
.spacer { flex: 1; }

.btn {
  display: inline-flex; align-items: center; gap: 6px;
  height: 28px;
  padding: 0 10px;
  border-radius: var(--radius);
  border: 1px solid var(--border);
  background: var(--panel-2);
  color: var(--text-2);
  cursor: pointer;
  white-space: nowrap;
}
.btn:hover:not(:disabled) { color: var(--text); border-color: var(--border-strong); background: var(--row-hover); }
/* One focus ring for every control; inside clipped containers it's drawn inset. */
:where(button, a, input, select, textarea, [tabindex]):focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }
:where(.seg button, .player, .sb-row, .ev .who, .group-head, .squad-head):focus-visible { outline-offset: -2px; }
/* One disabled look for every control. */
:where(button, input, select, textarea):disabled { opacity: .45; cursor: not-allowed; }
.select:hover:not(:disabled), .chan:hover, .seg button:hover:not(:disabled):not([aria-pressed='true']) { color: var(--text); }
.icon-btn {
  display: inline-flex; align-items: center; justify-content: center;
  width: 26px; height: 26px;
  border-radius: var(--radius);
  border: 1px solid transparent;
  background: transparent;
  color: var(--muted);
  cursor: pointer;
}
.icon-btn:hover:not(:disabled) { color: var(--text); background: var(--panel-2); border-color: var(--border); }
svg.i { width: 15px; height: 15px; flex: none; }

.body { display: grid; grid-template-columns: minmax(420px, 1.15fr) minmax(360px, 1fr); flex: 1; min-height: 0; }
.panel { display: flex; flex-direction: column; min-height: 0; min-width: 0; }
.panel + .panel { border-left: 1px solid var(--border); }
.toolbar {
  display: flex; align-items: center; gap: 8px;
  padding: 8px 10px;
  border-bottom: 1px solid var(--border-soft);
  background: var(--panel);
  flex-wrap: wrap;
}
.search {
  flex: 1 1 180px;
  min-width: 140px;
  height: 28px;
  padding: 0 10px;
  border-radius: var(--radius);
  border: 1px solid var(--border);
  background: var(--bg);
  color: var(--text);
}
.search::placeholder { color: var(--muted); }
.seg { display: inline-flex; border: 1px solid var(--border); border-radius: var(--radius); overflow: hidden; }
.seg button {
  height: 26px; padding: 0 10px;
  border: 0; background: var(--panel-2); color: var(--text-2); cursor: pointer;
}
.seg button + button { border-left: 1px solid var(--border); }
.seg button[aria-pressed='true'] { background: var(--row-hover); color: var(--text); box-shadow: inset 0 -2px 0 var(--accent); }
.seg .count { color: var(--muted); margin-left: 4px; font-variant-numeric: tabular-nums; }
/* Colour-coded views: All = accent, Attention = red, Admins = cyan. */
.seg button.seg--attention { color: color-mix(in srgb, var(--red) 60%, #fff); }
.seg button.seg--admins { color: color-mix(in srgb, var(--admin) 75%, #fff); }
.seg button.seg--attention[aria-pressed='true'] { background: var(--red-bg); color: color-mix(in srgb, var(--red) 40%, #fff); box-shadow: inset 0 -2px 0 var(--red); }
.seg button.seg--admins[aria-pressed='true'] { background: color-mix(in srgb, var(--admin) 12%, transparent); color: color-mix(in srgb, var(--admin) 45%, #fff); box-shadow: inset 0 -2px 0 var(--admin); }
.seg button.seg--attention .count { color: var(--red); }
.seg button.seg--admins .count { color: var(--admin); }
.seg button.seg--disconnected { color: var(--muted); }
.seg button.seg--disconnected[aria-pressed='true'] { color: var(--text-2); box-shadow: inset 0 -2px 0 var(--muted); }
.toolbar--sub { padding-top: 6px; padding-bottom: 6px; gap: 10px; background: var(--panel-2); }
.ctl { display: inline-flex; align-items: center; gap: 6px; color: var(--muted); font-size: var(--fs-label); font-weight: 700; letter-spacing: .5px; text-transform: uppercase; }
.ctl .select { text-transform: none; letter-spacing: 0; font-weight: 400; font-size: var(--fs-body); }
.ctl .select { height: 26px; }
.ctl--sort .select { color: color-mix(in srgb, var(--purple) 60%, #fff); border-color: color-mix(in srgb, var(--purple) 45%, transparent); background: color-mix(in srgb, var(--purple) 8%, transparent); }
.head--click { cursor: pointer; }
.head--click:hover { background-image: linear-gradient(rgba(255,255,255,.045), rgba(255,255,255,.045)); }
.ctl--filter .select { color: var(--text-2); }
.ctl--active > span { color: var(--accent); }
.ctl .select.select--team1 { color: var(--team1); border-color: color-mix(in srgb, var(--team1) 55%, transparent); }
.ctl .select.select--team2 { color: var(--team2); border-color: color-mix(in srgb, var(--team2) 55%, transparent); }
/* ---------- top bar: match info, search, view switch ---------- */
.match { display: flex; align-items: center; gap: 10px; min-width: 0; overflow: hidden; color: var(--text-2); font-size: var(--fs-small); white-space: nowrap; font-variant-numeric: tabular-nums; }
.match > * { flex: 0 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; }
.match b { color: var(--text); font-weight: 600; }
.match .muted { color: var(--muted); }
.match > * + *::before { content: ''; display: inline-block; width: 1px; height: 12px; margin-right: 10px; background: var(--border); vertical-align: -1px; }
.header-search { flex: 0 1 260px; }
.header-search--off { visibility: hidden; }
.view-switch button { padding: 0 12px; font-weight: 600; }
.seg button { font-weight: 600; }
.btn--action { color: color-mix(in srgb, var(--yellow) 50%, #fff); border-color: color-mix(in srgb, var(--yellow) 40%, transparent); }
.btn--action:hover:not(:disabled) { color: color-mix(in srgb, var(--yellow) 25%, #fff); border-color: color-mix(in srgb, var(--yellow) 70%, transparent); }
.icon-btn--action:hover { color: var(--yellow); }
.btn--swap { color: color-mix(in srgb, var(--purple) 50%, #fff); border-color: color-mix(in srgb, var(--purple) 40%, transparent); }
.btn--swap:hover:not(:disabled) { color: color-mix(in srgb, var(--purple) 25%, #fff); border-color: color-mix(in srgb, var(--purple) 70%, transparent); }
.swap-label { display: inline-grid; }
.swap-label > span { grid-area: 1 / 1; text-align: center; }
.swap-label > .is-hidden { visibility: hidden; }
.btn--swap.btn--armed { color: var(--text); border-color: var(--purple); background: color-mix(in srgb, var(--purple) 18%, var(--panel-2)); }
.muted { color: var(--muted); }
.select {
  height: 28px; padding: 0 6px;
  border-radius: var(--radius); border: 1px solid var(--border);
  background: var(--panel-2); color: var(--text-2);
}
.scroll { flex: 1; overflow: auto; min-height: 0; scrollbar-width: thin; scrollbar-color: var(--border-strong) transparent; }

/* ---------- players ---------- */
.group { --tc: var(--muted); --tc-bg: transparent; }
.group--team1 { --tc: var(--team1); --tc-bg: color-mix(in srgb, var(--team1) 16%, transparent); }
.group--team2 { --tc: var(--team2); --tc-bg: color-mix(in srgb, var(--team2) 16%, transparent); }
.group-head {
  position: sticky; top: 0; z-index: 3;
  display: flex; align-items: center; gap: 8px;
  height: 30px;
  padding: 0 12px 0 14px;
  background: linear-gradient(var(--tc-bg), var(--tc-bg)), var(--panel);
  border-bottom: 2px solid color-mix(in srgb, var(--tc) 70%, transparent);
  font-size: var(--fs-small); font-weight: 700; letter-spacing: .5px; text-transform: uppercase;
  color: var(--tc);
}
.group--none .group-head, .group--left .group-head { color: var(--text-2); }
.group-head .swatch { width: 9px; height: 9px; border-radius: 2px; background: var(--tc); }
.group-head .n { color: var(--muted); font-weight: 600; font-variant-numeric: tabular-nums; }
.squad-head {
  position: sticky; top: 30px; z-index: 2;
  display: flex; align-items: center; gap: 8px;
  height: 26px;
  padding: 0 12px 0 14px;
  font-size: var(--fs-small); font-weight: 700; color: var(--text);
  border-bottom: 1px solid var(--border-soft);
  background: linear-gradient(color-mix(in srgb, var(--tc-bg) 45%, transparent), color-mix(in srgb, var(--tc-bg) 45%, transparent)), var(--panel-2);
}
.sq-team {
  padding: 0 5px; border-radius: var(--radius-sm);
  font-size: var(--fs-label); font-weight: 700; color: var(--on-color); background: var(--tc);
}
/* Every row carries its team colour on the right edge (the left edge shows attention). */
.group--team1 .player, .group--team2 .player { box-shadow: inset -3px 0 0 var(--tc); }

.player {
  position: relative;
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 2px 10px;
  padding: 7px 10px 7px 14px;
  border-bottom: 1px solid var(--border-soft);
  cursor: pointer;
}
/* Hover and open are light overlays on top of the row's own colour, so a red
   (attention) row stays red and the join flash keeps going. */
.player:hover { background-image: linear-gradient(rgba(255,255,255,.045), rgba(255,255,255,.045)); }
.player::before {
  content: ''; position: absolute; left: 0; top: 0; bottom: 0; width: 3px; background: transparent;
}
.player--high::before { background: var(--red); }
.player--high { background: var(--red-bg); }
.player--medium::before { background: var(--orange); }
.player--admin::before { background: var(--admin); }
/* Join flash: a green gradient sweeps across the row 48 times over 60 s. */
.player--flash::after {
  content: ''; position: absolute; inset: 0; pointer-events: none; opacity: 0;
  background: linear-gradient(100deg, transparent 15%, color-mix(in srgb, var(--green) 42%, transparent) 45%, color-mix(in srgb, var(--green) 30%, transparent) 55%, transparent 85%);
  background-size: 250% 100%;
  animation: bss-join-flash 1.25s ease-in-out 48;
  animation-delay: var(--flash-delay, 0ms);
}
/* Same flash in red when the player joins with CBL 3+ or a ban. */
.player--flash-red::after {
  background: linear-gradient(100deg, transparent 15%, color-mix(in srgb, var(--red) 50%, transparent) 45%, color-mix(in srgb, var(--tk) 35%, transparent) 55%, transparent 85%);
  background-size: 250% 100%;
}
@keyframes bss-join-flash {
  0% { background-position: 110% 0; opacity: .35; }
  50% { opacity: 1; }
  100% { background-position: -10% 0; opacity: .35; }
}
/* "Turn off flashing" (and reduced motion): a steady tint that fades over the same 60 s. */
@media (prefers-reduced-motion: reduce) {
  .player--flash::after { background: color-mix(in srgb, var(--green) 18%, transparent); animation: bss-join-fade 60s linear 1; animation-delay: var(--flash-delay, 0ms); }
  .player--flash-red::after { background: color-mix(in srgb, var(--red) 22%, transparent); }
}
.app--calm .player--flash::after { background: color-mix(in srgb, var(--green) 18%, transparent); animation: bss-join-fade 60s linear 1; animation-delay: var(--flash-delay, 0ms); }
.app--calm .player--flash-red::after { background: color-mix(in srgb, var(--red) 22%, transparent); }
@keyframes bss-join-fade { from { opacity: 1; } to { opacity: 0; } }
/* Team kill: the killer's row blinks red twice a second for 15 s (both views). Only the
   middle keyframe is set, so the row's own background shows between blinks. */
.row--tk-blink { animation: bss-tk-blink .5s ease-in-out 30; animation-delay: var(--tk-delay, 0ms); }
@keyframes bss-tk-blink { 50% { background-color: color-mix(in srgb, var(--tk) 55%, transparent); } }
@media (prefers-reduced-motion: reduce) {
  .row--tk-blink { animation: bss-tk-fade 15s linear 1; animation-delay: var(--tk-delay, 0ms); }
}
.app--calm .row--tk-blink { animation: bss-tk-fade 15s linear 1; animation-delay: var(--tk-delay, 0ms); }
@keyframes bss-tk-fade { from { background-color: color-mix(in srgb, var(--tk) 40%, transparent); } }
.player--left { opacity: .5; }
.player--left:hover { opacity: .8; }
.player--open { background-image: linear-gradient(rgba(255,255,255,.035), rgba(255,255,255,.035)); }
.player--open:hover { background-image: linear-gradient(rgba(255,255,255,.06), rgba(255,255,255,.06)); }

.p-main { display: flex; align-items: center; gap: 6px; min-width: 0; min-height: 18px; }
.p-name { flex: 0 1 auto; font-weight: 600; color: var(--text); max-width: 260px; }
.p-chipline { flex: 0 1 auto; }
.p-chipline .sl-track { gap: 6px; }
.p-name--admin { color: var(--admin); }
.p-sub { grid-column: 1 / 2; display: flex; gap: 10px; color: var(--muted); font-size: var(--fs-small); min-width: 0; }
.p-sub > span { white-space: nowrap; flex: none; }
.p-sub > .sl { flex: 0 1 auto; }
.p-actions { grid-row: 1 / 3; grid-column: 2; display: flex; align-items: center; gap: 2px; }

.chip {
  display: inline-flex; align-items: center; gap: 4px;
  height: 18px; padding: 0 7px;
  border-radius: 999px;
  font-size: var(--fs-label); font-weight: 600; line-height: 1;
  border: 1px solid var(--border);
  color: var(--text-2);
  background: var(--panel-2);
  white-space: nowrap;
}
.chip--red { color: color-mix(in srgb, var(--red) 40%, #fff); background: var(--red-bg); border-color: color-mix(in srgb, var(--red) 45%, transparent); }
.chip--orange { color: color-mix(in srgb, var(--orange) 40%, #fff); background: var(--orange-bg); border-color: color-mix(in srgb, var(--orange) 45%, transparent); }
.chip--admin { color: var(--admin); background: color-mix(in srgb, var(--admin) 10%, transparent); border-color: color-mix(in srgb, var(--admin) 40%, transparent); }
.chip--muted { color: var(--muted); }
.chip--cbl { border-color: rgba(255,255,255,.24); }
.chip--evidence { color: color-mix(in srgb, var(--blue) 40%, #fff); border-color: color-mix(in srgb, var(--blue) 45%, transparent); background: color-mix(in srgb, var(--blue) 10%, transparent); }
/* Yellow means an admin action or a caution only; squad leader is a plain chip. */
.chip--sl { color: var(--text); border-color: var(--border-strong); background: var(--panel-2); }
.flag-dot { width: 7px; height: 7px; border-radius: 50%; background: var(--muted); }
.chip--first { color: color-mix(in srgb, var(--green) 45%, #fff); border-color: color-mix(in srgb, var(--green) 40%, transparent); background: color-mix(in srgb, var(--green) 8%, transparent); }
.chip svg.i { width: 11px; height: 11px; }

.p-detail {
  grid-column: 1 / -1;
  display: grid;
  grid-template-columns: 110px 1fr;
  gap: 4px 12px;
  margin-top: 8px;
  padding: 10px 12px;
  border-radius: var(--radius);
  /* See-through, so the row's highlight shows behind the details too. */
  background: rgba(10, 12, 15, 0.55);
  border: 1px solid var(--border-soft);
  font-size: var(--fs-small);
  cursor: default;
}
.p-detail dt { color: var(--muted); }
.p-detail dt { display: flex; align-items: center; min-height: 26px; }
.p-detail dd { margin: 0; display: flex; align-items: center; gap: 6px; min-width: 0; min-height: 26px; flex-wrap: wrap; }
.btn.is-disabled { opacity: .45; pointer-events: none; }
.p-detail dd .btn { height: auto; min-height: 26px; max-width: 100%; padding-top: 3px; padding-bottom: 3px; white-space: normal; text-align: left; }
.p-detail dd .mono { overflow-wrap: anywhere; }
.mono { font-family: var(--font-mono); font-size: var(--fs-small); }
.reasons { color: var(--orange); }
.p-detail .p-chips { gap: 4px; }
.p-detail .links { grid-column: 1 / -1; display: flex; gap: 6px; flex-wrap: wrap; margin-top: 4px; }

.empty { padding: 28px 16px; text-align: center; color: var(--muted); }

/* ---------- feed ---------- */
/* Feed filters: icon toggles beside the search box + a Filters menu with everything. */
.feed-toolbar { gap: 6px; }
.feed-toolbar .search { flex: 1; min-width: 120px; }
.cat-icons { display: inline-flex; gap: 4px; }
.cat-icon {
  width: 28px; height: 28px; display: grid; place-items: center;
  border: 1px dashed var(--border); border-radius: var(--radius);
  background: transparent; color: var(--muted); cursor: pointer; opacity: .6;
}
.cat-icon svg.i { width: 15px; height: 15px; }
.cat-icon:hover { opacity: 1; color: var(--text-2); }
.cat-icon[aria-pressed='true'] {
  opacity: 1; border-style: solid; color: var(--cat);
  border-color: color-mix(in srgb, var(--cat) 45%, transparent);
  background: color-mix(in srgb, var(--cat) 12%, transparent);
}
.filters-btn { gap: 6px; flex: none; }
.filters-btn svg.i { width: 13px; height: 13px; }
.more-menu.filters-menu { min-width: 250px; max-height: 70vh; }
.filters-menu .more-title { display: flex; justify-content: space-between; align-items: center; }
.filters-menu .more-title .link-btn { text-transform: none; letter-spacing: 0; font-weight: 600; font-size: var(--fs-small); }
.cat-dot { width: 8px; height: 8px; border-radius: 50%; background: var(--cat); flex: none; }
.more-item .count { margin-left: auto; color: var(--muted); font-variant-numeric: tabular-nums; }
.chan-row { display: flex; gap: 4px; padding: 2px 8px 6px; flex-wrap: wrap; }
.chan {
  height: 24px; padding: 0 10px; border-radius: var(--radius); border: 1px solid var(--border);
  background: transparent; color: var(--muted); font-size: var(--fs-small); font-weight: 600; cursor: pointer;
  text-decoration: line-through;
}
.chan[aria-pressed='true'] {
  text-decoration: none; color: color-mix(in srgb, var(--blue) 40%, #fff);
  background: color-mix(in srgb, var(--blue) 13%, transparent); border-color: color-mix(in srgb, var(--blue) 45%, transparent);
}
.link-btn { border: 0; background: none; color: var(--accent); font-size: var(--fs-small); cursor: pointer; padding: 0 2px; }
.link-btn:hover { text-decoration: underline; }
.btn--sm { height: 24px; padding: 0 8px; font-size: var(--fs-small); }
.btn--custom { color: var(--accent); border-color: color-mix(in srgb, var(--accent) 50%, transparent); }
.more { position: relative; }
.more-scrim { position: fixed; inset: 0; z-index: 20; }
.more-menu {
  position: absolute; right: 0; top: calc(100% + 4px); z-index: 21;
  min-width: 200px; max-height: 300px; overflow: auto; padding: 6px;
  background: var(--panel); border: 1px solid var(--border); border-radius: var(--radius);
  box-shadow: 0 8px 24px rgba(0,0,0,.45);
}
/* The one small-caps label style: menu titles, field labels, column heads. */
.more-title, .admin-label, .sb-cols { font-size: var(--fs-label); font-weight: 700; letter-spacing: .5px; text-transform: uppercase; color: var(--muted); }
.more-title { padding: 6px 8px 4px; }
.more-item { display: flex; align-items: center; gap: 8px; padding: 6px 8px; border-radius: var(--radius-sm); color: var(--text-2); font-size: var(--fs-small); cursor: pointer; }
.more-item:hover { background: var(--row-hover); color: var(--text); }
.more-item input { accent-color: var(--accent); margin: 0; }
.settings-menu { right: 0; left: auto; width: 320px; max-height: 80vh; }
.token-box { padding: 2px 8px 6px; display: grid; gap: 6px; }
.token-row { display: flex; gap: 6px; }
.token-input { flex: 1; min-width: 0; height: 28px; }
.token-save { min-width: 84px; justify-content: center; }
.token-more summary { cursor: pointer; color: var(--text-2); font-size: var(--fs-small); }
.token-more[open] summary { margin-bottom: 4px; }
.token-box .more-hint { padding-left: 0; }
.token-steps { margin: 0; padding-left: 18px; display: grid; gap: 2px; color: var(--text-2); font-size: var(--fs-small); }
.token-box a.token-setup { font-weight: 700; }
.admin-panel .token-box { padding: 0; }
/* Links inside text: accent and underlined, so they read as links. */
.token-box a, .admin-empty a, .admin-field-note a { color: var(--accent); text-decoration: underline; text-underline-offset: 2px; }
/* Mod Tools (warn / kick / ban), inside a player's details. Nothing in it appears
   or disappears while it's filled in: notes sit in their field's label line, picks
   that need typing swap in place, and every message goes in the one status line. */
.admin-panel { grid-column: 1 / -1; margin-top: 8px; padding: 10px 12px; display: grid; gap: 10px; background: var(--bg); border: 1px solid var(--border); border-radius: var(--radius); }
.admin-empty { margin: 0; color: var(--text-2); font-size: var(--fs-small); }
.admin-kinds { justify-self: start; }
.admin-kinds button { padding: 0 14px; }
.admin-field { display: grid; gap: 4px; min-width: 0; }
.admin-field-head { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; height: 16px; min-width: 0; }
.admin-field-head > .admin-label { flex: none; }
.admin-field-note { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: var(--fs-small); color: var(--muted); }
.admin-field-note--caution { color: color-mix(in srgb, var(--yellow) 45%, #fff); }
.admin-field-note--caution a { color: inherit; font-weight: 600; }
.admin-field-note--err { color: var(--red); }
.admin-input { width: 100%; min-width: 0; height: 28px; padding: 0 8px; border-radius: var(--radius); border: 1px solid var(--border); background: var(--panel-2); color: var(--text); font-size: var(--fs-body); }
.admin-input:hover:not(:disabled) { border-color: var(--border-strong); }
.admin-input:focus { border-color: var(--accent); }
.admin-input--caution { border-color: color-mix(in srgb, var(--yellow) 55%, transparent); }
.admin-swap { display: flex; gap: 4px; min-width: 0; }
.admin-swap > .admin-input { flex: 1 1 auto; }
.admin-swap > .admin-custom-n { flex: 0 0 72px; }
.admin-swap > .icon-btn { flex: none; width: 28px; height: 28px; }
.admin-note { height: auto; padding: 6px 8px; resize: vertical; font-family: var(--font-mono); font-size: var(--fs-small); line-height: 1.45; }
.admin-hint-line { margin: 0; color: var(--muted); font-size: var(--fs-small); }
.admin-row { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 8px; }
.admin-preview { display: flex; align-items: baseline; gap: 8px; min-width: 0; margin: 0; font-size: var(--fs-small); color: var(--text-2); }
.admin-preview > .admin-label { flex: none; }
.admin-preview > span:last-child { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.admin-checks { display: flex; flex-wrap: wrap; gap: 4px 16px; color: var(--text-2); font-size: var(--fs-small); }
.admin-checks label { display: inline-flex; align-items: center; gap: 6px; cursor: pointer; }
.admin-checks input { accent-color: var(--accent); margin: 0; }
.admin-checks label:has(input:disabled) { opacity: .45; cursor: not-allowed; }
/* Two fixed cells: the action (which becomes Cancel) and Confirm, kept hidden until
   armed, so a double-click lands on Cancel and nothing changes size. */
.admin-go { display: grid; grid-template-columns: repeat(2, minmax(0, 240px)); gap: 8px; }
.admin-go .btn { width: 100%; min-width: 0; justify-content: center; }
.admin-go .btn > span { min-width: 0; overflow: hidden; text-overflow: ellipsis; }
.admin-go .is-hidden { visibility: hidden; }
.btn.admin-confirm { background: var(--yellow); border-color: var(--yellow); color: var(--on-color); font-weight: 700; }
.btn.admin-confirm--danger { background: var(--red); border-color: var(--red); }
.btn.admin-confirm:hover:not(:disabled) { background: color-mix(in srgb, var(--yellow) 85%, #fff); border-color: inherit; color: var(--on-color); }
.btn.admin-confirm--danger:hover:not(:disabled) { background: color-mix(in srgb, var(--red) 85%, #fff); }
/* The one status line under the buttons: always there, one line, full text on hover. */
.status { display: flex; align-items: center; gap: 8px; height: 18px; min-width: 0; margin: 0; font-size: var(--fs-small); color: var(--muted); white-space: nowrap; }
.status-text { min-width: 0; overflow: hidden; text-overflow: ellipsis; }
.status--busy { color: var(--text-2); }
.status--ok { color: var(--green); font-weight: 600; }
.status--err { color: var(--red); font-weight: 600; }
.status .link-btn { flex: none; font-weight: 600; }
.spinner { flex: none; width: 10px; height: 10px; border-radius: 50%; border: 2px solid currentColor; border-right-color: transparent; animation: bss-spin .8s linear infinite; }
@keyframes bss-spin { to { transform: rotate(360deg); } }
.settings-menu .more-item { flex-wrap: wrap; }
.more-hint { flex-basis: 100%; padding-left: 21px; color: var(--muted); font-size: var(--fs-small); }
.more-hint--flush { padding-left: 0; }
.settings-btn { width: 28px; padding: 0; justify-content: center; }
/* !admin calls: the top-bar button (count always shown, so it never changes width) and its menu. */
.calls { flex: none; }
.calls-btn { gap: 6px; font-weight: 600; }
.calls-n { min-width: 2ch; text-align: center; font-variant-numeric: tabular-nums; color: var(--muted); }
.calls-btn--waiting { color: color-mix(in srgb, var(--yellow) 45%, #fff); border-color: color-mix(in srgb, var(--yellow) 45%, transparent); background: color-mix(in srgb, var(--yellow) 10%, var(--panel-2)); }
.calls-btn--waiting .calls-n { color: inherit; }
.calls-btn--new { animation: bss-call-pulse 1.2s ease-in-out infinite; }
.app--calm .calls-btn--new { animation: none; background: color-mix(in srgb, var(--yellow) 22%, var(--panel-2)); }
@media (prefers-reduced-motion: reduce) { .calls-btn--new { animation: none; background: color-mix(in srgb, var(--yellow) 22%, var(--panel-2)); } }
@keyframes bss-call-pulse { 50% { box-shadow: 0 0 0 3px color-mix(in srgb, var(--yellow) 35%, transparent); } }
.calls-menu { width: 380px; max-height: 70vh; }
.calls-title { display: flex; justify-content: space-between; align-items: center; }
.calls-title .link-btn { text-transform: none; letter-spacing: 0; font-weight: 600; }
.calls-admins { margin: 0 8px 6px; font-size: var(--fs-small); color: var(--text-2); }
.calls-admins .link-btn { padding: 0; color: var(--admin); }
.calls-empty { margin: 4px 8px 8px; color: var(--muted); font-size: var(--fs-small); }
.calls-list { list-style: none; margin: 0; padding: 0; display: grid; gap: 6px; }
.call { display: grid; gap: 4px; padding: 8px; border-radius: var(--radius); border: 1px solid var(--border); background: var(--panel-2); box-shadow: inset 3px 0 0 var(--yellow); }
.call--new { background: color-mix(in srgb, var(--yellow) 8%, var(--panel-2)); }
.call--done { box-shadow: none; }
.call--done .call-head, .call--done .call-msg { opacity: .55; }
.call-head { display: flex; align-items: center; gap: 8px; min-width: 0; font-size: var(--fs-small); }
.call-head time { color: var(--muted); font-variant-numeric: tabular-nums; }
.call-who { font-weight: 600; color: var(--text); }
.call-who.who--team1 { color: var(--team1); }
.call-who.who--team2 { color: var(--team2); }
.call-where { margin-left: auto; white-space: nowrap; }
.call-msg { margin: 0; color: var(--text); overflow-wrap: anywhere; }
.call-actions { display: flex; align-items: center; gap: 6px; min-height: 24px; }
.call-why { display: inline-flex; align-items: center; gap: 4px; min-width: 0; margin-right: auto; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--green); font-size: var(--fs-small); }
.call-why svg.i { width: 12px; height: 12px; }
.call--done .call-actions { justify-content: flex-end; }

.ev {
  display: grid;
  grid-template-columns: 52px 3px minmax(0, 1fr);
  gap: 0 8px;
  padding: 4px 10px;
  border-bottom: 1px solid var(--border-soft);
  align-items: baseline;
}
.ev:hover { background-image: linear-gradient(rgba(255,255,255,.045), rgba(255,255,255,.045)); }
.ev time { color: var(--muted); font-size: var(--fs-small); font-variant-numeric: tabular-nums; }
.ev .bar { align-self: stretch; border-radius: 2px; background: transparent; }
.ev .msg { min-width: 0; overflow-wrap: anywhere; color: var(--text-2); }
.ev .who { color: var(--text); cursor: pointer; font-weight: 600; }
.ev .who--team1 { color: var(--team1); }
.ev .who--team2 { color: var(--team2); }
.ev .who:hover { text-decoration: underline; }
.ev .tag { font-size: var(--fs-label); font-weight: 700; letter-spacing: .5px; text-transform: uppercase; margin-right: 6px; padding: 1px 5px; border-radius: var(--radius-sm); }

.ev--teamkill { background: var(--red-bg); }
.ev--teamkill .bar { background: var(--red); }
.ev--teamkill .msg { color: color-mix(in srgb, var(--red) 40%, #fff); }
.ev--admin .bar { background: var(--yellow); }
.ev--admin .msg { color: color-mix(in srgb, var(--yellow) 25%, #fff); }
.ev--chat .msg { color: var(--text); }
.ev--chat .bar { background: var(--blue); }
.ev--squad .bar { background: var(--purple); }
.ev--joinleave .msg { color: var(--muted); }
.ev--joinleave .bar { background: var(--border-strong); }
.ev--trigger .bar { background: var(--border-strong); }
.ev--trigger.dim .msg, .ev--trigger.dim .who { color: var(--muted); }
.ev--system .msg { color: var(--muted); font-size: var(--fs-small); }
/* A player calling an admin (!admin): yellow band, like the button in the top bar. */
.ev--call { background: color-mix(in srgb, var(--yellow) 10%, transparent); }
.ev--call .bar { background: var(--yellow); }
.ev--call .msg { color: color-mix(in srgb, var(--yellow) 30%, #fff); }
/* Admin messages (admin channel or an admin speaking): blue band, names keep team colour. */
.ev--adminmsg { background: color-mix(in srgb, var(--blue) 14%, transparent); }
.ev--adminmsg .bar { background: var(--blue); }

.tag--all { color: color-mix(in srgb, var(--blue) 40%, #fff); background: color-mix(in srgb, var(--blue) 15%, transparent); }
.tag--team { color: color-mix(in srgb, var(--green) 40%, #fff); background: color-mix(in srgb, var(--green) 13%, transparent); }
.tag--squad { color: color-mix(in srgb, var(--purple) 40%, #fff); background: color-mix(in srgb, var(--purple) 15%, transparent); }
.tag--admin { color: color-mix(in srgb, var(--admin) 45%, #fff); background: color-mix(in srgb, var(--admin) 15%, transparent); }
.tag--tk { color: color-mix(in srgb, var(--red) 40%, #fff); background: color-mix(in srgb, var(--red) 20%, transparent); }

.new-pill {
  position: absolute; left: 50%; bottom: 12px; transform: translateX(-50%);
  padding: 5px 12px; border-radius: 999px;
  background: var(--accent); color: var(--on-color); font-weight: 700; font-size: var(--fs-small);
  border: 0; cursor: pointer; box-shadow: 0 8px 24px rgba(0,0,0,.45);
}
.console-slot { flex: none; border-top: 1px solid var(--border); background: var(--panel); }
.feed-wrap { position: relative; flex: 1; min-height: 0; display: flex; flex-direction: column; }
.feed-wrap .scroll { overflow-anchor: none; }

/* Bottom left: clear of Battlemetrics' console, which sits under the feed on the right. */
.toast {
  position: absolute; left: 14px; bottom: 14px; z-index: 10; max-width: min(520px, 60%);
  padding: 8px 12px; border-radius: var(--radius);
  background: var(--bg); border: 1px solid var(--border-strong); color: var(--text);
  box-shadow: 0 8px 24px rgba(0,0,0,.45);
  font-size: var(--fs-small); pointer-events: none;
}
.toast--call { border-color: color-mix(in srgb, var(--yellow) 60%, transparent); color: color-mix(in srgb, var(--yellow) 35%, #fff); font-weight: 600; }
.toast--ok { border-color: color-mix(in srgb, var(--green) 55%, transparent); color: color-mix(in srgb, var(--green) 35%, #fff); }
.toast--err { border-color: color-mix(in srgb, var(--red) 60%, transparent); color: color-mix(in srgb, var(--red) 35%, #fff); }
.app-wrap { position: relative; height: 100%; }
/* Tints follow the palette, so they're declared where a colour-blind mode sets it. */
.app-wrap {
  --red-bg: color-mix(in srgb, var(--red) 12%, transparent);
  --orange-bg: color-mix(in srgb, var(--orange) 12%, transparent);
}
/* Colour-blind modes (Settings): each type's palette, checked with simulated vision
   (Machado 2009) so good/bad, the two teams and the feed's colours stay apart. */
.cb--protanopia {
  --green: #5aa8ff; --red: #ffa01f; --tk: #ffa01f; --orange: #ffe866; --yellow: #ddd6cc;
  --blue: #6b6bff; --admin: #a8f6ff; --team1: #5aa8ff; --team2: #f5c518; --purple: #dca8ff;
}
.cb--deuteranopia {
  --green: #47b4ff; --red: #ff6a2a; --tk: #ff6a2a; --orange: #ffe066; --yellow: #e2d4cf;
  --blue: #5f68ff; --admin: #9cf5f0; --team1: #47b4ff; --team2: #f0a020; --purple: #d99cff;
}
.cb--tritanopia {
  --green: #3fe08a; --red: #ff3d68; --tk: #ff3d68; --orange: #ffab91; --yellow: #ffe0ea;
  --blue: #5b8cff; --admin: #dedede; --team1: #2ec8e6; --team2: #ff5e5e; --purple: #d77bff;
}

@media (max-width: 1100px) {
  .body { grid-template-columns: 1fr; grid-template-rows: 1fr 1fr; }
  .panel + .panel { border-left: 0; border-top: 1px solid var(--border); }
}

/* ---------- Scoreboard view ---------- */
.sb-body { display: grid; flex: 1; min-height: 0; }
.sb-body--dragging { cursor: col-resize; user-select: none; }
.sb-pane { display: flex; flex-direction: column; min-width: 0; min-height: 0; }
.sb-feed > .panel { flex: 1; }
.sb-feed > .panel + .panel, .sb-feed > .panel { border-left: 0; }
.sb-split { cursor: col-resize; position: relative; background: var(--bg); border-left: 1px solid var(--border); border-right: 1px solid var(--border); touch-action: none; }
.sb-split::after { content: ''; position: absolute; left: 2px; top: 50%; height: 28px; margin-top: -14px; border-left: 1px dotted var(--border-strong); border-right: 1px dotted var(--border-strong); width: 1px; }
.sb-split:hover, .sb-split:focus-visible, .sb-split--drag { background: color-mix(in srgb, var(--accent) 18%, transparent); }
.sb-split:hover::after, .sb-split:focus-visible::after { border-color: var(--accent); }
.sb-team--1 { --tc: var(--team1); border-right: 1px solid var(--border); }
.sb-team--2 { --tc: var(--team2); }
.sb-team-head { display: flex; align-items: center; gap: 10px; padding: 8px 12px; border-bottom: 2px solid var(--tc); background: linear-gradient(180deg, color-mix(in srgb, var(--tc) 9%, transparent), transparent); }
.sb-faction { font-weight: 700; font-size: var(--fs-title); color: var(--tc); letter-spacing: .3px; }
.sb-meta { color: var(--muted); font-size: var(--fs-small); }
.sb-flagged { display: inline-flex; align-items: center; gap: 4px; padding: 1px 8px; border-radius: 999px; color: color-mix(in srgb, var(--red) 60%, #fff); font-weight: 700; font-size: var(--fs-small); background: var(--red-bg); border: 1px solid color-mix(in srgb, var(--red) 30%, transparent); cursor: default; }
.sb-flagged svg.i { width: 12px; height: 12px; }
button.sb-flagged { cursor: pointer; font-family: inherit; }
button.sb-flagged:disabled { color: var(--muted); background: transparent; border-color: var(--border); }
.sb-flagged { font-variant-numeric: tabular-nums; }
button.sb-flagged:hover:not(:disabled) { border-color: color-mix(in srgb, var(--red) 70%, transparent); }
button.sb-flagged[aria-pressed="true"] { background: var(--red); color: var(--on-color); border-color: var(--red); }
.sb-count { margin-left: auto; font-weight: 700; font-size: var(--fs-title); font-variant-numeric: tabular-nums; }
.sb-scroll { flex: 1; min-height: 0; overflow-y: auto; scrollbar-width: thin; scrollbar-color: var(--border-strong) transparent; }
/* Fixed column sizes (no content-sized track), so every row lines up with the header.
   Kit / vehicle gets the most room; flags sit on the right and scroll when they overflow.
   The three text columns can all shrink (their text slides), so on a narrow table the
   Time column is never pushed out of view; from about 440px wide nothing changes. */
.sb-cols, .sb-row { display: grid; grid-template-columns: 18px minmax(70px, min(150px, 34%)) minmax(0, 1.5fr) minmax(0, 1fr) 34px; gap: 10px; align-items: center; padding: 0 12px; }
.sb-cols { position: sticky; top: 0; z-index: 2; height: 24px; background: var(--bg); border-bottom: 1px solid var(--border); }
.sb-cols > span { white-space: nowrap; overflow: hidden; }
.sb-r { text-align: right; }
.sb-squad { position: relative; display: flex; align-items: center; gap: 8px; height: 24px; padding: 0 12px; background: var(--panel-2); border-top: 1px solid var(--border-soft); border-bottom: 1px solid var(--border-soft); }
.sb-squad::before { content: ''; position: absolute; left: 0; top: 0; bottom: 0; width: 3px; background: var(--tc); }
.sb-squad--none::before { background: var(--border-strong); }
.sb-no { min-width: 18px; height: 18px; padding: 0 4px; display: grid; place-items: center; border-radius: var(--radius-sm); background: var(--tc); color: var(--on-color); font-weight: 700; font-size: var(--fs-label); }
.sb-sqname { font-weight: 700; font-size: var(--fs-small); letter-spacing: .5px; text-transform: uppercase; }
.sb-squad--none .sb-sqname { color: var(--text-2); }
.sb-sqlabel { color: var(--tc); font-weight: 700; font-size: var(--fs-small); }
.sb-veh { display: inline-flex; align-items: center; gap: 4px; color: var(--muted); font-size: var(--fs-small); }
.vicon { flex: none; display: inline-block; width: 15px; height: 15px; background-color: #fff; -webkit-mask: var(--vehicle-icon) center / contain no-repeat; mask: var(--vehicle-icon) center / contain no-repeat; }
.sb-n { margin-left: auto; color: var(--muted); font-weight: 700; font-size: var(--fs-small); font-variant-numeric: tabular-nums; }
.sb-row { position: relative; min-height: 21px; font-size: var(--fs-body); cursor: pointer; }
.sb-row:nth-of-type(even):not(.sb-row--high) { background-color: rgba(255,255,255,.022); }
.sb-row:hover { background-image: linear-gradient(rgba(255,255,255,.045), rgba(255,255,255,.045)); }
.sb-row--open { background-image: linear-gradient(rgba(255,255,255,.05), rgba(255,255,255,.05)); }
.sb-row--high { background-color: var(--red-bg); box-shadow: inset 3px 0 0 var(--red); }
.sb-row--medium { box-shadow: inset 3px 0 0 var(--orange); }
.sb-kit { width: 16px; height: 16px; background-color: #fff; -webkit-mask: var(--kit-icon) center / contain no-repeat; mask: var(--kit-icon) center / contain no-repeat; }
.sb-name { display: flex; align-items: center; gap: 6px; min-width: 0; font-weight: 600; }
.sb-name-text { flex: 0 1 auto; }

.sb-row--admin .sb-name { color: var(--admin); }
.sb-role { color: var(--text-2); }
.sb-veh-name { color: var(--text-2); }
.sb-seat { color: var(--muted); }
.sb-flags { justify-content: flex-end; }
.sb-flags .sl-track { gap: 3px; }
/* One-line text that slides instead of wrapping or cutting off (ScrollLine). Not used in the feed. */
.sl { display: flex; align-items: center; min-width: 0; overflow: hidden; white-space: nowrap; }
.sl-track { display: inline-flex; align-items: center; flex: none; }
.sl--scroll { justify-content: flex-start; mask-image: linear-gradient(90deg, transparent, #000 6px, #000 calc(100% - 6px), transparent); }
/* Still until the row is pointed at (or focused), so the lists don't move on their own. */
.sl--scroll > .sl-track { animation: sl-scroll var(--sl-time, 6s) ease-in-out infinite alternate; animation-play-state: paused; }
:is(.sb-row, .player, .sb-squad):is(:hover, :focus-within) .sl--scroll > .sl-track { animation-play-state: running; }
@keyframes sl-scroll { 0%, 15% { transform: translateX(0); } 85%, 100% { transform: translateX(var(--sl-shift)); } }
@media (prefers-reduced-motion: reduce) {
  .sl--scroll { overflow-x: auto; scrollbar-width: none; mask-image: none; }
  .sl--scroll > .sl-track { animation: none; }
}
.sb-time { color: var(--muted); font-size: var(--fs-small); text-align: right; font-variant-numeric: tabular-nums; }
.sb-time--new { color: var(--green); font-weight: 700; }
.sb-detail { padding: 2px 12px 8px 40px; border-bottom: 1px solid var(--border-soft); }
.chip--xs { height: 18px; padding: 0 5px; font-size: var(--fs-label); font-weight: 700; gap: 3px; }
.chip--xs .flag-dot { width: 6px; height: 6px; }
`;
