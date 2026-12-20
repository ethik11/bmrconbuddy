import {
  apiErrorMessage,
  banBody,
  banListsFrom,
  BM_API,
  doneMessage,
  playerCommandBody,
  newBanUid,
  orgIdFromServer,
  requestProblem,
  type AdminRequest,
  type AdminResult,
  type BanListOption,
  type PlayerCommandKind,
} from '../admin/requests';
import { httpSend, type HttpResult } from '../platform/http';
import { storageGet, storageSet } from '../platform/storage';

/**
 * The admin's Battlemetrics API token, kept in userscript storage on this
 * computer only. It is never shown again after saving, never logged and never
 * part of a debug report.
 */
const TOKEN_KEY = 'bmApiToken';
const TIMEOUT_MS = 15_000;
const HARD_STOP_MS = 20_000;
/** It may still have gone through: say so, so nobody gets warned or kicked twice. */
const NO_ANSWER =
  "BattleMetrics didn't respond within 20 seconds. Check in game whether it went through before trying again.";

export function hasApiToken(): boolean {
  return !!storageGet<string>(TOKEN_KEY, '');
}

/**
 * Mod Tools (warn / kick / ban) for one server, sent by Battlemetrics' API as the admin
 * whose token this is (so Battlemetrics logs it under their name).
 */
export class AdminApi {
  private orgId: string | null = null;
  private lists: Promise<BanListOption[]> | null = null;

  constructor(
    private readonly serverId: string,
    private readonly send: (req: Parameters<typeof httpSend>[0]) => Promise<HttpResult> = httpSend,
    private readonly now: () => number = Date.now,
  ) {}

  private token(): string {
    return storageGet<string>(TOKEN_KEY, '');
  }

  /**
   * One API call. Besides the request's own timeout there's a hard stop, so the
   * panel can never sit on "Sending…" if the userscript manager never answers.
   */
  private call(method: 'GET' | 'POST', path: string, body?: unknown): Promise<HttpResult> {
    const sent = this.send({
      method,
      url: BM_API + path,
      headers: {
        Authorization: 'Bearer ' + this.token(),
        Accept: 'application/json',
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
      timeoutMs: TIMEOUT_MS,
    });
    let timer: ReturnType<typeof setTimeout> | undefined;
    const stop = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error(NO_ANSWER)), HARD_STOP_MS);
    });
    return Promise.race([sent, stop]).finally(() => clearTimeout(timer));
  }

  /**
   * Save (or with null, forget) the token. A new token is tried straight away by
   * reading this server, which also gives the organization bans go to.
   */
  async saveToken(token: string | null): Promise<AdminResult> {
    this.orgId = null;
    this.lists = null;
    const t = (token ?? '').trim().replace(/^Bearer\s+/i, '');
    storageSet(TOKEN_KEY, t);
    if (!t) return { ok: true, message: 'Token removed.' };
    try {
      await this.organization();
      return { ok: true, message: 'Token works on this server.' };
    } catch (e) {
      return { ok: false, message: (e as Error).message };
    }
  }

  private async organization(): Promise<string> {
    if (this.orgId) return this.orgId;
    const r = await this.call(
      'GET',
      '/servers/' + encodeURIComponent(this.serverId) + '?include=organization',
    );
    if (r.status !== 200) throw new Error(apiErrorMessage(r.status, r.text));
    const id = orgIdFromServer(r.text);
    if (!id) throw new Error("Couldn't tell which organization runs this server.");
    this.orgId = id;
    return id;
  }

  /** The ban lists the token can use (asked once per page). */
  banLists(): Promise<BanListOption[]> {
    if (!this.lists) {
      this.lists = this.call('GET', '/ban-lists?page[size]=100').then((r) => {
        if (r.status !== 200) throw new Error(apiErrorMessage(r.status, r.text));
        return banListsFrom(r.text);
      });
      this.lists.catch(() => (this.lists = null)); // let a later open try again
    }
    return this.lists;
  }

  private command(kind: PlayerCommandKind, sessionId: string, text?: string): Promise<HttpResult> {
    return this.call(
      'POST',
      '/servers/' + encodeURIComponent(this.serverId) + '/command',
      playerCommandBody(kind, sessionId, text),
    );
  }

  async run(req: AdminRequest): Promise<AdminResult> {
    const problem = requestProblem(req);
    if (problem) return { ok: false, message: problem };
    if (!this.token())
      return { ok: false, message: 'Add your BattleMetrics API token in Settings.' };
    try {
      if (req.kind === 'warn' || req.kind === 'kick' || req.kind === 'teamswap') {
        const text =
          req.kind === 'warn' ? req.message : req.kind === 'kick' ? req.reason : undefined;
        const r = await this.command(req.kind, req.target.sessionId ?? '', text);
        if (r.status >= 300) return { ok: false, message: apiErrorMessage(r.status, r.text) };
        return { ok: true, message: doneMessage(req) };
      }
      const orgId = await this.organization();
      const body = banBody(req, {
        serverId: this.serverId,
        orgId,
        now: this.now(),
        uid: newBanUid(),
      });
      const r = await this.call('POST', '/bans', body);
      if (r.status >= 300) return { ok: false, message: apiErrorMessage(r.status, r.text) };
      // Battlemetrics kicks a banned player itself, with the ban's reason.
      return { ok: true, message: doneMessage(req) };
    } catch (e) {
      return { ok: false, message: (e as Error).message || 'Something went wrong. Try again.' };
    }
  }
}
