import {
  apiErrorMessage,
  banBody,
  banListsFrom,
  BM_API,
  commandBody,
  doneMessage,
  newBanUid,
  orgIdFromServer,
  requestProblem,
  squadCommand,
  type AdminRequest,
  type AdminResult,
  type BanListOption,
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

export function hasApiToken(): boolean {
  return !!storageGet<string>(TOKEN_KEY, '');
}

/**
 * Warn / kick / ban for one server, sent by Battlemetrics' API as the admin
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

  private call(method: 'GET' | 'POST', path: string, body?: unknown): Promise<HttpResult> {
    return this.send({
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
    if (!t) return { ok: true, message: 'Token removed' };
    try {
      await this.organization();
      return { ok: true, message: 'Token saved. It works for this server.' };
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

  private async command(raw: string): Promise<HttpResult> {
    return this.call(
      'POST',
      '/servers/' + encodeURIComponent(this.serverId) + '/command',
      commandBody(raw),
    );
  }

  async run(req: AdminRequest): Promise<AdminResult> {
    const problem = requestProblem(req);
    if (problem) return { ok: false, message: problem };
    if (!this.token())
      return { ok: false, message: 'Add your Battlemetrics API token in Settings.' };
    try {
      if (req.kind === 'warn' || req.kind === 'kick') {
        const text = req.kind === 'warn' ? req.message : req.reason;
        const r = await this.command(squadCommand(req.kind, req.target, text));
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
      if (!req.kickNow) return { ok: true, message: doneMessage(req) };
      const k = await this.command(squadCommand('kick', req.target, req.reason));
      return k.status < 300
        ? { ok: true, message: doneMessage(req) + ' and kicked them' }
        : { ok: true, message: doneMessage(req) + " (the kick didn't go through)" };
    } catch (e) {
      return { ok: false, message: (e as Error).message || 'Something went wrong' };
    }
  }
}
