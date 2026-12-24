import { GM_xmlhttpRequest } from '$';

/** A finished cross-site request (any status). */
export interface HttpResult {
  status: number;
  /** URL after redirects. */
  finalUrl: string;
  text: string;
  /** Raw response headers. */
  headers?: string;
}

/**
 * Cross-site GET through the userscript manager (needs the host in @connect).
 * Resolves for any HTTP status; rejects only on network error or timeout.
 */
export function httpGet(url: string, timeoutMs: number): Promise<HttpResult> {
  return new Promise((resolve, reject) => {
    GM_xmlhttpRequest({
      method: 'GET',
      url,
      timeout: timeoutMs,
      onload(r) {
        resolve({
          status: r.status,
          finalUrl: r.finalUrl || url,
          text: r.responseText || '',
          headers: r.responseHeaders || '',
        });
      },
      onerror() {
        reject(new Error('Network error'));
      },
      ontimeout() {
        reject(new Error('Timed out'));
      },
      onabort() {
        reject(new Error('Request aborted'));
      },
    });
  });
}

/**
 * Cross-site request with a method, headers and a body, through the userscript
 * manager (needs the host in @connect). Resolves for any HTTP status; rejects
 * only on network error or timeout.
 */
export function httpSend(req: {
  method: 'GET' | 'POST';
  url: string;
  headers?: Record<string, string>;
  body?: string;
  timeoutMs: number;
}): Promise<HttpResult> {
  return new Promise((resolve, reject) => {
    GM_xmlhttpRequest({
      method: req.method,
      url: req.url,
      headers: req.headers,
      data: req.body,
      timeout: req.timeoutMs,
      onload(r) {
        resolve({
          status: r.status,
          finalUrl: r.finalUrl || req.url,
          text: r.responseText || '',
          headers: r.responseHeaders || '',
        });
      },
      onerror() {
        reject(new Error('Network error'));
      },
      ontimeout() {
        reject(new Error('Timed out'));
      },
      onabort() {
        reject(new Error('Request aborted'));
      },
    });
  });
}
