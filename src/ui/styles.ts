/**
 * Stylesheet for the replacement UI. It is injected into the app's shadow root, so
 * nothing here can leak into Battlemetrics (and Battlemetrics' Bootstrap can't leak
 * in). Kept as a JS string like `dom/css.ts`.
 */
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
  --red-bg: rgba(248, 113, 113, 0.12);
  --orange: #fb923c;
  --orange-bg: rgba(251, 146, 60, 0.12);
  --yellow: #facc15;
  --green: #4ade80;
  --blue: #60a5fa;
  --team1: #60a5fa;
  --team2: #f59e0b;
  --radius: 6px;
  font: 13px/1.4 system-ui, -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
  color: var(--text);
}
*, *::before, *::after { box-sizing: border-box; }
button, input, select { font: inherit; color: inherit; }
a { color: inherit; text-decoration: none; }
.sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); }

/* ---------- shell ---------- */
.app {
  display: flex;
  flex-direction: column;
  height: var(--app-height, calc(100vh - 140px));
  min-height: 420px;
  background: var(--bg);
  border: 1px solid var(--border);
  border-left: 4px solid var(--accent);
  border-radius: var(--radius);
  overflow: hidden;
}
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
  font-size: 11px;
  font-weight: 700;
}
.stats { display: flex; gap: 6px; flex-wrap: wrap; }
.stat {
  display: inline-flex; align-items: center; gap: 6px;
  padding: 3px 9px;
  border-radius: 999px;
  background: var(--panel-2);
  border: 1px solid var(--border-soft);
  color: var(--text-2);
  font-size: 12px;
  white-space: nowrap;
}
.stat b { color: var(--text); font-weight: 600; }
button.stat { cursor: pointer; }
button.stat:hover { border-color: var(--border); color: var(--text); }
.stat--attention b { color: var(--red); }
.stat--admins b { color: var(--admin); }
.conn-dot { width: 8px; height: 8px; border-radius: 50%; background: var(--muted); }
.conn-dot--live { background: var(--green); box-shadow: 0 0 0 3px rgba(74,222,128,.15); }
.conn-dot--stale { background: var(--orange); }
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
.btn:focus-visible, .icon-btn:focus-visible, .seg button:focus-visible, .chip-toggle:focus-visible, input:focus-visible {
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
.select {
  height: 28px; padding: 0 6px;
  border-radius: var(--radius); border: 1px solid var(--border);
  background: var(--panel-2); color: var(--text-2);
}
.scroll { flex: 1; overflow: auto; min-height: 0; scrollbar-color: #3a4352 transparent; }

/* ---------- players ---------- */
.group-head {
  position: sticky; top: 0; z-index: 2;
  display: flex; align-items: center; gap: 8px;
  padding: 6px 12px;
  background: var(--panel);
  border-bottom: 1px solid var(--border-soft);
  font-size: 11px; font-weight: 700; letter-spacing: .6px; text-transform: uppercase;
  color: var(--text-2);
}
.group-head .swatch { width: 8px; height: 8px; border-radius: 2px; }
.group-head .n { color: var(--muted); font-weight: 600; }
.squad-head {
  padding: 4px 12px 4px 22px;
  font-size: 11px; color: var(--muted);
  border-bottom: 1px solid var(--border-soft);
  background: color-mix(in srgb, var(--panel) 60%, transparent);
}

.player {
  position: relative;
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 2px 10px;
  padding: 7px 10px 7px 14px;
  border-bottom: 1px solid var(--border-soft);
  cursor: pointer;
}
.player:hover { background: var(--row-hover); }
.player::before {
  content: ''; position: absolute; left: 0; top: 0; bottom: 0; width: 3px; background: transparent;
}
.player--high::before { background: var(--red); }
.player--high { background: var(--red-bg); }
.player--medium::before { background: var(--orange); }
.player--admin::before { background: var(--admin); }
.player--focused { outline: 2px solid var(--accent); outline-offset: -2px; }
.player--open { background: var(--panel-2); }

.p-main { display: flex; align-items: center; gap: 6px; min-width: 0; flex-wrap: wrap; }
.p-name { font-weight: 600; color: var(--text); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 260px; }
.p-name--admin { color: var(--admin); }
.p-sub { grid-column: 1 / 2; display: flex; gap: 10px; color: var(--muted); font-size: 12px; min-width: 0; }
.p-sub span { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.p-actions { grid-row: 1 / 3; grid-column: 2; display: flex; align-items: center; gap: 2px; }

.chip {
  display: inline-flex; align-items: center; gap: 4px;
  height: 18px; padding: 0 7px;
  border-radius: 999px;
  font-size: 11px; font-weight: 600; line-height: 1;
  border: 1px solid var(--border);
  color: var(--text-2);
  background: var(--panel-2);
  white-space: nowrap;
}
.chip--red { color: #fecaca; background: var(--red-bg); border-color: rgba(248,113,113,.45); }
.chip--orange { color: #fed7aa; background: var(--orange-bg); border-color: rgba(251,146,60,.45); }
.chip--admin { color: var(--admin); background: rgba(34,211,238,.1); border-color: rgba(34,211,238,.4); }
.chip--muted { color: var(--muted); }
.chip--sl { color: var(--yellow); border-color: rgba(250,204,21,.4); background: rgba(250,204,21,.08); }
.flag-dot { width: 7px; height: 7px; border-radius: 50%; background: var(--muted); }
.star { color: var(--yellow); }

.p-detail {
  grid-column: 1 / -1;
  display: grid;
  grid-template-columns: 110px 1fr;
  gap: 4px 12px;
  margin-top: 8px;
  padding: 10px 12px;
  border-radius: var(--radius);
  background: var(--bg);
  border: 1px solid var(--border-soft);
  font-size: 12px;
  cursor: default;
}
.p-detail dt { color: var(--muted); }
.p-detail dd { margin: 0; display: flex; align-items: center; gap: 6px; min-width: 0; flex-wrap: wrap; }
.mono { font-family: ui-monospace, SFMono-Regular, Consolas, monospace; font-size: 12px; }
.reasons { color: var(--orange); }
.p-detail .links { grid-column: 1 / -1; display: flex; gap: 6px; flex-wrap: wrap; margin-top: 4px; }

.empty { padding: 28px 16px; text-align: center; color: var(--muted); }

/* ---------- feed ---------- */
.feed-cats { display: flex; gap: 4px; flex-wrap: wrap; }
.chip-toggle {
  display: inline-flex; align-items: center; gap: 5px;
  height: 24px; padding: 0 8px;
  border-radius: 999px;
  border: 1px solid var(--border);
  background: transparent;
  color: var(--muted);
  font-size: 12px;
  cursor: pointer;
}
.chip-toggle[aria-pressed='true'] { color: var(--text); background: var(--panel-2); }
.chip-toggle .dot { width: 8px; height: 8px; border-radius: 50%; }

.ev {
  display: grid;
  grid-template-columns: 52px 3px minmax(0, 1fr);
  gap: 0 8px;
  padding: 4px 10px;
  border-bottom: 1px solid var(--border-soft);
  align-items: baseline;
}
.ev:hover { background: var(--row-hover); }
.ev time { color: var(--muted); font-size: 11px; font-variant-numeric: tabular-nums; }
.ev .bar { align-self: stretch; border-radius: 2px; background: transparent; }
.ev .msg { min-width: 0; overflow-wrap: anywhere; color: var(--text-2); }
.ev .who { color: var(--blue); cursor: pointer; font-weight: 600; }
.ev .who:hover { text-decoration: underline; }
.ev .tag { font-size: 10px; font-weight: 700; letter-spacing: .4px; text-transform: uppercase; margin-right: 6px; padding: 1px 5px; border-radius: 3px; }

.ev--teamkill { background: var(--red-bg); }
.ev--teamkill .bar { background: var(--red); }
.ev--teamkill .msg { color: #fecaca; }
.ev--admin .bar { background: var(--yellow); }
.ev--admin .msg { color: #fef3c7; }
.ev--chat .msg { color: var(--text); }
.ev--chat .bar { background: var(--blue); }
.ev--squad .bar { background: #c084fc; }
.ev--joinleave .msg { color: var(--muted); }
.ev--joinleave .bar { background: #334155; }
.ev--trigger .bar { background: #3a4352; }
.ev--trigger.dim .msg, .ev--trigger.dim .who { color: #5c6676; }
.ev--system .msg { color: #5c6676; font-size: 12px; }

.tag--all { color: #bfdbfe; background: rgba(96,165,250,.15); }
.tag--team { color: #bbf7d0; background: rgba(74,222,128,.13); }
.tag--squad { color: #e9d5ff; background: rgba(192,132,252,.15); }
.tag--admin { color: #fde68a; background: rgba(250,204,21,.15); }
.tag--tk { color: #fecaca; background: rgba(248,113,113,.2); }

.new-pill {
  position: absolute; left: 50%; bottom: 12px; transform: translateX(-50%);
  padding: 5px 12px; border-radius: 999px;
  background: var(--accent); color: #062925; font-weight: 700; font-size: 12px;
  border: 0; cursor: pointer; box-shadow: 0 4px 14px rgba(0,0,0,.4);
}
.feed-wrap { position: relative; flex: 1; min-height: 0; display: flex; flex-direction: column; }
.feed-wrap .scroll { overflow-anchor: none; }

.toast {
  position: absolute; right: 14px; bottom: 14px; z-index: 10;
  padding: 7px 12px; border-radius: var(--radius);
  background: #0b0e12; border: 1px solid var(--border); color: var(--text);
  box-shadow: 0 6px 20px rgba(0,0,0,.45);
  font-size: 12px;
}
.app-wrap { position: relative; }

@media (max-width: 1100px) {
  .body { grid-template-columns: 1fr; grid-template-rows: 1fr 1fr; }
  .panel + .panel { border-left: 0; border-top: 1px solid var(--border); }
}
`;
