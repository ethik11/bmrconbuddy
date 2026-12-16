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
  --accent: var(--server-accent, #2dd4bf);
  --admin: #22d3ee;
  --red: #f87171;
  --orange: #fb923c;
  --yellow: #facc15;
  --green: #4ade80;
  --blue: #60a5fa;
  --purple: #c084fc;
  --tk: #ef4444;
  --team1: #60a5fa;
  --team2: #f59e0b;
  --radius: 6px;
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
button, input, select { font: inherit; color: inherit; }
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
.app--bar-only { height: auto; }
.app--bar-only .header { border-bottom: 0; }
.header {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 8px 12px;
  background: var(--panel);
  border-bottom: 1px solid var(--border);
  flex-wrap: wrap;
}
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
.btn:hover { color: var(--text); border-color: #3a4352; background: var(--row-hover); }
.btn:focus-visible, .icon-btn:focus-visible, .seg button:focus-visible, input:focus-visible {
  outline: 2px solid var(--accent); outline-offset: 1px;
}
.icon-btn {
  display: inline-flex; align-items: center; justify-content: center;
  width: 26px; height: 26px;
  border-radius: 5px;
  border: 1px solid transparent;
  background: transparent;
  color: var(--muted);
  cursor: pointer;
}
.icon-btn:hover { color: var(--text); background: var(--panel-2); border-color: var(--border); }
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
.seg .count { color: var(--muted); margin-left: 4px; }
/* Colour-coded views: All = accent, Attention = red, Admins = cyan. */
.seg button.seg--attention { color: color-mix(in srgb, var(--red) 60%, #fff); }
.seg button.seg--admins { color: color-mix(in srgb, var(--admin) 75%, #fff); }
.seg button.seg--all[aria-pressed='true'] { box-shadow: inset 0 -2px 0 var(--accent); }
.seg button.seg--attention[aria-pressed='true'] { background: var(--red-bg); color: color-mix(in srgb, var(--red) 40%, #fff); box-shadow: inset 0 -2px 0 var(--red); }
.seg button.seg--admins[aria-pressed='true'] { background: color-mix(in srgb, var(--admin) 12%, transparent); color: color-mix(in srgb, var(--admin) 45%, #fff); box-shadow: inset 0 -2px 0 var(--admin); }
.seg button.seg--attention .count { color: var(--red); }
.seg button.seg--admins .count { color: var(--admin); }
.seg button.seg--disconnected { color: var(--muted); }
.seg button.seg--disconnected[aria-pressed='true'] { color: var(--text-2); box-shadow: inset 0 -2px 0 var(--muted); }
.toolbar--sub { padding-top: 6px; padding-bottom: 6px; gap: 10px; background: var(--panel-2); }
.ctl { display: inline-flex; align-items: center; gap: 6px; color: var(--muted); font-size: var(--fs-small); font-weight: 600; }
.ctl .select { height: 26px; }
.ctl--sort .select { color: color-mix(in srgb, var(--purple) 60%, #fff); border-color: color-mix(in srgb, var(--purple) 45%, transparent); background: color-mix(in srgb, var(--purple) 8%, transparent); }
.head--click { cursor: pointer; }
.head--click:hover { filter: brightness(1.25); }
.ctl--filter .select { color: var(--text-2); }
.ctl--active > span { color: var(--accent); }
.select--team1 { color: var(--team1) !important; border-color: color-mix(in srgb, var(--team1) 55%, transparent) !important; }
.select--team2 { color: var(--team2) !important; border-color: color-mix(in srgb, var(--team2) 55%, transparent) !important; }
.select:disabled { opacity: .45; }
/* ---------- top bar: match info, search, view switch ---------- */
.match { display: flex; align-items: center; gap: 10px; color: var(--text-2); font-size: var(--fs-small); white-space: nowrap; }
.match b { color: var(--text); font-weight: 650; }
.match > * + *::before { content: ''; display: inline-block; width: 1px; height: 12px; margin-right: 10px; background: var(--border); vertical-align: -1px; }
.header-search { flex: 0 1 260px; }
.view-switch button { padding: 0 12px; height: 28px; font-weight: 600; }
.btn--action { color: color-mix(in srgb, var(--yellow) 50%, #fff); border-color: color-mix(in srgb, var(--yellow) 40%, transparent); }
.btn--action:hover { color: color-mix(in srgb, var(--yellow) 25%, #fff); border-color: color-mix(in srgb, var(--yellow) 70%, transparent); }
.icon-btn--action:hover { color: var(--yellow); }
.muted { color: var(--muted); }
.select {
  height: 28px; padding: 0 6px;
  border-radius: var(--radius); border: 1px solid var(--border);
  background: var(--panel-2); color: var(--text-2);
}
.scroll { flex: 1; overflow: auto; min-height: 0; scrollbar-color: #3a4352 transparent; }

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
  font-size: var(--fs-small); font-weight: 800; letter-spacing: .6px; text-transform: uppercase;
  color: var(--tc);
}
.group--none .group-head, .group--left .group-head { color: var(--text-2); }
.group-head .swatch { width: 9px; height: 9px; border-radius: 2px; background: var(--tc); }
.group-head .n { color: var(--muted); font-weight: 600; }
.squad-head {
  position: sticky; top: 30px; z-index: 2;
  display: flex; align-items: center; gap: 8px;
  height: 26px;
  padding: 0 12px 0 14px;
  font-size: var(--fs-small); font-weight: 700; color: var(--text);
  border-bottom: 1px solid var(--border-soft);
  background: linear-gradient(color-mix(in srgb, var(--tc-bg) 45%, transparent), color-mix(in srgb, var(--tc-bg) 45%, transparent)), var(--panel-2);
}
.squad-head .n { color: var(--muted); font-weight: 600; }
.sq-team {
  padding: 0 5px; border-radius: 3px;
  font-size: var(--fs-label); font-weight: 800; color: #0b0e12; background: var(--tc);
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

.p-main { display: flex; align-items: center; gap: 6px; min-width: 0; }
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
.chip--team1 { color: var(--team1); border-color: color-mix(in srgb, var(--team1) 45%, transparent); }
.chip--team2 { color: var(--team2); border-color: color-mix(in srgb, var(--team2) 45%, transparent); }
.chip--sl { color: var(--yellow); border-color: color-mix(in srgb, var(--yellow) 40%, transparent); background: color-mix(in srgb, var(--yellow) 8%, transparent); }
.flag-dot { width: 7px; height: 7px; border-radius: 50%; background: var(--muted); }
.chip--first { color: color-mix(in srgb, var(--yellow) 50%, #fff); border-color: color-mix(in srgb, var(--yellow) 35%, transparent); }
.chip--first svg.i, .chip svg.i { width: 11px; height: 11px; }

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
.p-detail dd { margin: 0; display: flex; align-items: center; gap: 6px; min-width: 0; flex-wrap: wrap; }
.p-detail dd .btn { height: auto; min-height: 26px; max-width: 100%; padding-top: 3px; padding-bottom: 3px; white-space: normal; text-align: left; }
.p-detail dd .mono { overflow-wrap: anywhere; }
.mono { font-family: ui-monospace, SFMono-Regular, Consolas, monospace; font-size: var(--fs-small); }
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
.cat-icon:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }
.filters-btn { height: 28px; gap: 5px; flex: none; }
.filters-btn svg.i { width: 13px; height: 13px; }
.more-menu.filters-menu { min-width: 250px; max-height: 70vh; }
.filters-menu .more-title { display: flex; justify-content: space-between; align-items: center; }
.filters-menu .more-title .link-btn { text-transform: none; letter-spacing: 0; font-weight: 600; font-size: var(--fs-small); }
.cat-dot { width: 8px; height: 8px; border-radius: 50%; background: var(--cat); flex: none; }
.more-item .count { margin-left: auto; color: var(--muted); font-variant-numeric: tabular-nums; }
.chan-row { display: flex; gap: 4px; padding: 2px 8px 6px; flex-wrap: wrap; }
.chan {
  height: 24px; padding: 0 9px; border-radius: 5px; border: 1px solid var(--border);
  background: transparent; color: var(--muted); font-size: var(--fs-small); font-weight: 600; cursor: pointer;
  text-decoration: line-through;
}
.chan[aria-pressed='true'] {
  text-decoration: none; color: color-mix(in srgb, var(--blue) 40%, #fff);
  background: color-mix(in srgb, var(--blue) 13%, transparent); border-color: color-mix(in srgb, var(--blue) 45%, transparent);
}
.link-btn { border: 0; background: none; color: var(--accent); font-size: var(--fs-small); cursor: pointer; padding: 0 2px; }
.link-btn:hover { text-decoration: underline; }
.btn--sm { height: 26px; padding: 0 8px; font-size: var(--fs-small); }
.btn--custom { color: var(--accent); border-color: color-mix(in srgb, var(--accent) 50%, transparent); }
.more { position: relative; }
.more-scrim { position: fixed; inset: 0; z-index: 20; }
.more-menu {
  position: absolute; right: 0; top: calc(100% + 4px); z-index: 21;
  min-width: 200px; max-height: 300px; overflow: auto; padding: 6px;
  background: var(--panel); border: 1px solid var(--border); border-radius: var(--radius);
  box-shadow: 0 10px 30px rgba(0,0,0,.5);
}
.more-title { padding: 6px 8px 4px; font-size: var(--fs-label); font-weight: 800; letter-spacing: .6px; text-transform: uppercase; color: var(--muted); }
.more-item { display: flex; align-items: center; gap: 8px; padding: 5px 8px; border-radius: 4px; color: var(--text-2); font-size: var(--fs-small); cursor: pointer; }
.more-item:hover { background: var(--row-hover); color: var(--text); }
.more-item input { accent-color: var(--accent); margin: 0; }
.settings-menu { right: 0; left: auto; width: 320px; max-height: 80vh; }
.token-box { padding: 2px 8px 6px; display: grid; gap: 6px; }
.token-state { margin: 0; display: flex; gap: 8px; align-items: baseline; color: var(--text-2); font-size: var(--fs-small); }
.token-state--bad { color: var(--red); }
.token-row { display: flex; gap: 6px; }
.token-input { flex: 1; min-width: 0; height: 28px; }
.token-box .more-hint { padding-left: 0; }
.token-steps { margin: 0; padding-left: 18px; display: grid; gap: 2px; color: var(--text-2); font-size: var(--fs-small); }
.token-box a.token-setup { color: var(--accent); font-weight: 700; }
.admin-panel .token-box { padding: 0; }
.token-box a { color: var(--text-2); }
/* Mod Tools (warn / kick / ban), inside a player's details. */
.admin-panel { grid-column: 1 / -1; margin-top: 8px; padding: 10px; display: grid; gap: 8px; background: var(--bg); border: 1px solid var(--border); border-radius: var(--radius); }
.admin-empty { margin: 0; color: var(--text-2); font-size: var(--fs-small); }
.admin-empty a { color: var(--text); }
.admin-kinds { justify-self: start; }
.admin-kinds button { padding: 0 14px; height: 26px; font-weight: 600; }
.admin-kinds button:disabled { opacity: .4; cursor: not-allowed; }
.admin-field { display: grid; gap: 3px; min-width: 0; }
.admin-field > span { color: var(--muted); font-size: var(--fs-label); font-weight: 700; text-transform: uppercase; letter-spacing: .4px; }
.admin-input { width: 100%; min-width: 0; height: 28px; padding: 0 8px; border-radius: 5px; border: 1px solid var(--border); background: var(--panel-2); color: var(--text); font: inherit; font-size: var(--fs-body); }
.admin-input:focus { outline: none; border-color: var(--accent); }
.admin-note { height: auto; padding: 6px 8px; resize: vertical; font-family: ui-monospace, Consolas, monospace; font-size: var(--fs-small); line-height: 1.45; }
.admin-note-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.admin-note-head > span { color: var(--muted); font-size: var(--fs-label); font-weight: 700; text-transform: uppercase; letter-spacing: .4px; }
.admin-note-hint { margin: 0; color: var(--muted); font-size: var(--fs-small); }
.admin-cbl a { color: inherit; font-weight: 700; text-decoration: underline; }
.admin-custom { display: grid; grid-template-columns: 110px minmax(0, 160px); gap: 8px; }
.admin-row { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.4fr); gap: 8px; }
.admin-checks { display: flex; flex-wrap: wrap; gap: 4px 14px; color: var(--text-2); font-size: var(--fs-small); }
.admin-checks label { display: inline-flex; align-items: center; gap: 5px; cursor: pointer; }
.admin-checks input { accent-color: var(--accent); margin: 0; }
.admin-checks label:has(input:disabled) { opacity: .5; cursor: not-allowed; }
.admin-go { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.admin-go .btn:disabled { opacity: .5; cursor: not-allowed; }
.admin-confirm { background: var(--yellow); border-color: var(--yellow); color: #1a1400; font-weight: 700; }
.admin-confirm--danger { background: var(--red); border-color: var(--red); color: #1f0606; }
.admin-result { margin: 0; font-size: var(--fs-small); font-weight: 600; }
.admin-result--ok { color: var(--green); }
.admin-result--err { color: var(--red); }
.admin-hint { color: var(--muted); font-size: var(--fs-small); }
.admin-cbl { margin: 0; padding: 6px 8px; border-radius: 5px; font-size: var(--fs-small); color: color-mix(in srgb, var(--yellow) 45%, #fff); background: color-mix(in srgb, var(--yellow) 10%, transparent); border: 1px solid color-mix(in srgb, var(--yellow) 35%, transparent); }
.admin-preview { margin: 0; font-size: var(--fs-small); color: var(--text-2); overflow-wrap: anywhere; }
.admin-preview > span { color: var(--muted); font-size: var(--fs-label); font-weight: 700; text-transform: uppercase; letter-spacing: .4px; margin-right: 4px; }
.admin-post { display: grid; gap: 4px; padding: 8px; border-radius: 5px; background: var(--panel-2); border: 1px solid var(--border); }
.admin-post-head { display: flex; align-items: center; justify-content: space-between; color: var(--muted); font-size: var(--fs-label); font-weight: 700; text-transform: uppercase; letter-spacing: .4px; }
.admin-post pre { margin: 0; white-space: pre-wrap; overflow-wrap: anywhere; font: 12px/1.45 ui-monospace, SFMono-Regular, Consolas, monospace; color: var(--text); }
.settings-menu .more-item { flex-wrap: wrap; }
.more-hint { flex-basis: 100%; padding-left: 21px; color: var(--muted); font-size: var(--fs-label); }
.settings-btn { padding: 0 7px; }

.ev {
  display: grid;
  grid-template-columns: 52px 3px minmax(0, 1fr);
  gap: 0 8px;
  padding: 4px 10px;
  border-bottom: 1px solid var(--border-soft);
  align-items: baseline;
}
.ev:hover { background: var(--row-hover); }
.ev time { color: var(--muted); font-size: var(--fs-small); font-variant-numeric: tabular-nums; }
.ev .bar { align-self: stretch; border-radius: 2px; background: transparent; }
.ev .msg { min-width: 0; overflow-wrap: anywhere; color: var(--text-2); }
.ev .who { color: var(--text); cursor: pointer; font-weight: 600; }
.ev .who--team1 { color: var(--team1); }
.ev .who--team2 { color: var(--team2); }
.ev .who:hover { text-decoration: underline; }
.ev .tag { font-size: var(--fs-label); font-weight: 700; letter-spacing: .3px; text-transform: uppercase; margin-right: 6px; padding: 1px 5px; border-radius: 3px; }

.ev--teamkill { background: var(--red-bg); }
.ev--teamkill .bar { background: var(--red); }
.ev--teamkill .msg { color: color-mix(in srgb, var(--red) 40%, #fff); }
.ev--admin .bar { background: var(--yellow); }
.ev--admin .msg { color: color-mix(in srgb, var(--yellow) 25%, #fff); }
.ev--chat .msg { color: var(--text); }
.ev--chat .bar { background: var(--blue); }
.ev--squad .bar { background: var(--purple); }
.ev--joinleave .msg { color: var(--muted); }
.ev--joinleave .bar { background: #334155; }
.ev--trigger .bar { background: #3a4352; }
.ev--trigger.dim .msg, .ev--trigger.dim .who { color: #5c6676; }
.ev--system .msg { color: #5c6676; font-size: var(--fs-small); }
/* Admin messages (admin channel or an admin speaking): blue band, names keep team colour. */
.ev--adminmsg { background: color-mix(in srgb, var(--blue) 14%, transparent); }
.ev--adminmsg .bar { background: var(--blue); }
.ev--adminmsg:hover { background: color-mix(in srgb, var(--blue) 20%, transparent); }

.tag--all { color: color-mix(in srgb, var(--blue) 40%, #fff); background: color-mix(in srgb, var(--blue) 15%, transparent); }
.tag--team { color: color-mix(in srgb, var(--green) 40%, #fff); background: color-mix(in srgb, var(--green) 13%, transparent); }
.tag--squad { color: color-mix(in srgb, var(--purple) 40%, #fff); background: color-mix(in srgb, var(--purple) 15%, transparent); }
.tag--admin { color: color-mix(in srgb, var(--yellow) 50%, #fff); background: color-mix(in srgb, var(--yellow) 15%, transparent); }
.tag--tk { color: color-mix(in srgb, var(--red) 40%, #fff); background: color-mix(in srgb, var(--red) 20%, transparent); }

.new-pill {
  position: absolute; left: 50%; bottom: 12px; transform: translateX(-50%);
  padding: 5px 12px; border-radius: 999px;
  background: var(--accent); color: #062925; font-weight: 700; font-size: var(--fs-small);
  border: 0; cursor: pointer; box-shadow: 0 4px 14px rgba(0,0,0,.4);
}
.console-slot { flex: none; border-top: 1px solid var(--border); background: var(--panel); }
.feed-wrap { position: relative; flex: 1; min-height: 0; display: flex; flex-direction: column; }
.feed-wrap .scroll { overflow-anchor: none; }

.toast {
  position: absolute; right: 14px; bottom: 14px; z-index: 10;
  padding: 7px 12px; border-radius: var(--radius);
  background: #0b0e12; border: 1px solid var(--border); color: var(--text);
  box-shadow: 0 6px 20px rgba(0,0,0,.45);
  font-size: var(--fs-small);
}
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
.sb-split::after { content: ''; position: absolute; left: 2px; top: 50%; height: 28px; margin-top: -14px; border-left: 1px dotted #4b5563; border-right: 1px dotted #4b5563; width: 1px; }
.sb-split:hover, .sb-split:focus-visible, .sb-split--drag { background: color-mix(in srgb, var(--accent) 18%, transparent); }
.sb-split:hover::after, .sb-split:focus-visible::after { border-color: var(--accent); }
.sb-team--1 { --tc: var(--team1); border-right: 1px solid var(--border); }
.sb-team--2 { --tc: var(--team2); }
.sb-team-head { display: flex; align-items: center; gap: 10px; padding: 8px 12px; border-bottom: 2px solid var(--tc); background: linear-gradient(180deg, color-mix(in srgb, var(--tc) 9%, transparent), transparent); }
.sb-faction { font-weight: 900; font-size: var(--fs-title); color: var(--tc); letter-spacing: .3px; }
.sb-meta { color: var(--muted); font-size: var(--fs-small); }
.sb-flagged { display: inline-flex; align-items: center; gap: 4px; padding: 1px 8px; border-radius: 999px; color: color-mix(in srgb, var(--red) 60%, #fff); font-weight: 700; font-size: var(--fs-small); background: var(--red-bg); border: 1px solid color-mix(in srgb, var(--red) 30%, transparent); cursor: default; }
.sb-flagged svg.i { width: 12px; height: 12px; }
button.sb-flagged { cursor: pointer; font-family: inherit; }
button.sb-flagged:hover { border-color: color-mix(in srgb, var(--red) 70%, transparent); }
button.sb-flagged[aria-pressed="true"] { background: var(--red); color: #0b0e12; border-color: var(--red); }
.sb-count { margin-left: auto; font-weight: 800; font-size: var(--fs-title); font-variant-numeric: tabular-nums; }
.sb-scroll { flex: 1; min-height: 0; overflow-y: auto; scrollbar-width: thin; scrollbar-color: #3a4352 transparent; }
/* Fixed column sizes (no content-sized track), so every row lines up with the header.
   Kit / vehicle gets the most room; flags sit on the right and scroll when they overflow.
   The three text columns can all shrink (their text slides), so on a narrow table the
   Time column is never pushed out of view; from about 440px wide nothing changes. */
.sb-cols, .sb-row { display: grid; grid-template-columns: 18px minmax(70px, min(150px, 34%)) minmax(0, 1.5fr) minmax(0, 1fr) 34px; gap: 10px; align-items: center; padding: 0 12px; }
.sb-cols { position: sticky; top: 0; z-index: 2; height: 24px; background: var(--bg); border-bottom: 1px solid var(--border); color: var(--muted); font-size: var(--fs-label); font-weight: 800; letter-spacing: .6px; text-transform: uppercase; }
.sb-cols > span { white-space: nowrap; overflow: hidden; }
.sb-r { text-align: right; }
.sb-squad { position: relative; display: flex; align-items: center; gap: 8px; height: 24px; padding: 0 12px; background: var(--panel-2); border-top: 1px solid var(--border-soft); border-bottom: 1px solid var(--border-soft); }
.sb-squad::before { content: ''; position: absolute; left: 0; top: 0; bottom: 0; width: 3px; background: var(--tc); }
.sb-squad--none::before { background: #3a4352; }
.sb-no { min-width: 18px; height: 18px; padding: 0 4px; display: grid; place-items: center; border-radius: 4px; background: var(--tc); color: #0b0e12; font-weight: 900; font-size: var(--fs-label); }
.sb-sqname { font-weight: 800; font-size: var(--fs-small); letter-spacing: .4px; text-transform: uppercase; }
.sb-squad--none .sb-sqname { color: var(--text-2); }
.sb-sqlabel { color: var(--tc); font-weight: 700; font-size: var(--fs-small); }
.sb-veh { display: inline-flex; align-items: center; gap: 4px; color: var(--muted); font-size: var(--fs-small); }
.vicon { flex: none; display: inline-block; width: 15px; height: 15px; background-color: #fff; -webkit-mask: var(--vehicle-icon) center / contain no-repeat; mask: var(--vehicle-icon) center / contain no-repeat; }
.sb-n { margin-left: auto; color: var(--muted); font-weight: 700; font-size: var(--fs-small); }
.sb-row { position: relative; min-height: 21px; font-size: var(--fs-body); cursor: pointer; }
.sb-row:nth-of-type(even) { background-color: rgba(255,255,255,.022); }
.sb-row:hover { background-image: linear-gradient(rgba(255,255,255,.045), rgba(255,255,255,.045)); }
.sb-row--open { background-image: linear-gradient(rgba(255,255,255,.05), rgba(255,255,255,.05)); }
.sb-row--high { background-color: var(--red-bg); box-shadow: inset 3px 0 0 var(--red); }
.sb-row--medium { box-shadow: inset 3px 0 0 var(--orange); }
.sb-kit { width: 16px; height: 16px; background-color: #fff; -webkit-mask: var(--kit-icon) center / contain no-repeat; mask: var(--kit-icon) center / contain no-repeat; }
.sb-name { display: flex; align-items: center; gap: 5px; min-width: 0; font-weight: 560; }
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
.sl--scroll > .sl-track { animation: sl-scroll var(--sl-time, 6s) ease-in-out infinite alternate; }
.sb-row:hover .sl--scroll > .sl-track, .player:hover .sl--scroll > .sl-track, .sb-squad:hover .sl--scroll > .sl-track { animation-play-state: paused; }
@keyframes sl-scroll { 0%, 15% { transform: translateX(0); } 85%, 100% { transform: translateX(var(--sl-shift)); } }
@media (prefers-reduced-motion: reduce) {
  .sl--scroll { overflow-x: auto; scrollbar-width: none; mask-image: none; }
  .sl--scroll > .sl-track { animation: none; }
}
.sb-time { color: var(--muted); font-size: var(--fs-small); text-align: right; font-variant-numeric: tabular-nums; }
.sb-time--new { color: var(--green); font-weight: 700; }
.sb-detail { padding: 2px 12px 8px 40px; border-bottom: 1px solid var(--border-soft); }
.chip--xs { height: 17px; padding: 0 5px; font-size: var(--fs-label); font-weight: 700; gap: 3px; }
.chip--xs .flag-dot { width: 6px; height: 6px; }
`;
