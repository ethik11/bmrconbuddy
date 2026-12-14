import { isInstallPage, reportInstalledVersion } from './app/install-page';
import { applyBattlemetricsRoute, installBattlemetricsRouteWatcher } from './app/routing';
import { collectTapEvent, initTapDebug, mountDebugReportButton } from './data/collector';
import { installNetworkTap } from './data/tap';
import { CssInjector } from './dom/css';
import { pageWindow } from './platform/page-window';
import { PlayerProfileCblLink } from './profile/header-cbl';
import { PlayerProfileOverviewUi } from './profile/overview-ui';
import { ProfilePageRunner } from './profile/scheduler';
import { SettingsPanel } from './settings/panel';

/**
 * BM RCON Buddy — userscript entry point (the only module with top-level side
 * effects). Wires the profile-page tasks explicitly, injects CSS, patches the
 * SPA route watcher, then runs the initial route.
 */

// Order matters: the CBL header chip must mount before the Overview UI reads the
// h1 layout (this replaces the original's import-time ProfilePageRunner.register).
function wireProfileTasks(): void {
  ProfilePageRunner.register(() => PlayerProfileCblLink.run());
  ProfilePageRunner.register(() => PlayerProfileOverviewUi.run());
}

function initBattlemetricsToolkit(): void {
  wireProfileTasks();
  CssInjector.inject();
  SettingsPanel.mount();
  installBattlemetricsRouteWatcher();
  applyBattlemetricsRoute(); // initial page
  mountDebugReportButton();
}

// The script runs at document-start so the passive network tap is in place before
// Battlemetrics' bundle opens its requests / realtime socket. Everything that needs
// the DOM still waits for DOMContentLoaded below.
function initBattlemetrics(): void {
  initTapDebug();
  installNetworkTap(pageWindow(), collectTapEvent);

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initBattlemetricsToolkit);
  } else {
    initBattlemetricsToolkit();
  }
}

if (isInstallPage(location)) reportInstalledVersion(document, __BSS_VERSION__);
else initBattlemetrics();
