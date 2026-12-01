/* JSON API 封裝：網路失敗也回傳統一格式，讓畫面可用權威狀態恢復。 */
async function call(method, url, body) {
  try {
    const res = await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: method === 'POST' ? JSON.stringify(body || {}) : undefined,
    });
    const data = await res.json();
    return { status: res.status, ...data };
  } catch (e) {
    return { ok: false, status: 0, error: { code: 'network', message: '連線失敗，正在重新同步。' } };
  }
}

export const api = {
  newGame: (cfg) => call('POST', '/api/new', cfg),
  state: (id) => call('GET', `/api/state/${id}`),
  action: (id, body) => call('POST', `/api/action/${id}`, body),
  restart: (id) => call('POST', `/api/restart/${id}`),
};

export function uid() {
  if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
  return 'a' + Date.now().toString(36) + Math.random().toString(36).slice(2);
}
