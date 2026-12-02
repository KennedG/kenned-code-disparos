'use strict';

const VERSION_URL = 'https://raw.githubusercontent.com/WhiskeySockets/Baileys/master/src/Defaults/index.ts';
const CACHE_TTL_MS = 6 * 60 * 60 * 1000;
// Verified by an anonymous WhatsApp handshake on 2026-12-02 (QR issued, no
// account paired or message sent). Also works if GitHub is temporarily blocked.
const RELEASE_PROTOCOL_VERSION = Object.freeze([2, 3000, 1056491763]);
const valid = value => Array.isArray(value) && value.length === 3 && value[0] === 2 && value[1] === 3000 && value.every(n => Number.isSafeInteger(n) && n >= 0 && n <= 2147483647);

// Same public version source used by Baileys.fetchLatestBaileysVersion, with a
// cancellable deadline and a parser independent of the upstream line number.
async function resolveProtocolVersion({ store, bundled, fetchImpl = globalThis.fetch, now = Date.now, timeoutMs = 7000, signal, diagnostic = () => {} }) {
  const cached = store?.getSetting?.('wa.protocolVersionCache', null);
  if (valid(cached?.version) && Number.isFinite(cached.at) && cached.at <= now() + 60000 && now() - cached.at < CACHE_TTL_MS)
    return { version: [...cached.version], source: 'verified-cache' };
  const controller = new AbortController();
  const abort = () => controller.abort();
  signal?.addEventListener('abort', abort, { once: true });
  if (signal?.aborted) abort();
  let timer;
  try {
    const result = await Promise.race([
      (async () => {
        const response = await fetchImpl(VERSION_URL, { signal: controller.signal, redirect: 'error', headers: { accept: 'text/plain' } });
        if (!response.ok) throw Object.assign(new Error('Consulta da versão não confirmada.'), { code: `HTTP_${response.status}` });
        const text = await response.text();
        if (text.length > 262144) throw new Error('Resposta de versão fora do formato esperado.');
        const match = /^\s*(?:export\s+)?const\s+version\s*=\s*\[\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\]/m.exec(text);
        const version = match?.slice(1).map(Number);
        if (!valid(version)) throw new Error('Versão não reconhecida.');
        return version;
      })(),
      new Promise((_, reject) => { timer = setTimeout(() => { controller.abort(); reject(Object.assign(new Error('Prazo da consulta de versão excedido.'), { code: 'VERSION_TIMEOUT' })); }, timeoutMs); })
    ]);
    if (signal?.aborted) throw Object.assign(new Error('Preparação cancelada.'), { code: 'VERSION_CANCELLED' });
    store?.setSetting?.('wa.protocolVersionCache', { version: result, at: now() });
    diagnostic('WA_PROTOCOL_VERSION_UPDATED', 'Versão de conexão conferida na fonte pública do Baileys.', { protocolVersion: result });
    return { version: result, source: 'baileys-upstream' };
  } catch (error) {
    if (signal?.aborted) throw Object.assign(new Error('Preparação cancelada.'), { code: 'VERSION_CANCELLED' });
    const fallback=valid(bundled)&&bundled[2]>RELEASE_PROTOCOL_VERSION[2]?bundled:RELEASE_PROTOCOL_VERSION;
    diagnostic('WA_PROTOCOL_VERSION_FALLBACK', 'Não foi possível consultar a versão atual. Será utilizada a versão mais recente incluída nesta atualização.', { protocolVersion:[...fallback], networkCode: /^[A-Z0-9_]{1,40}$/.test(error.code || '') ? error.code : 'VERSION_LOOKUP_FAILED' });
    return { version:[...fallback], source: 'release-fallback' };
  } finally { clearTimeout(timer); controller.abort(); signal?.removeEventListener('abort', abort); }
}

module.exports = { resolveProtocolVersion, VERSION_URL, RELEASE_PROTOCOL_VERSION, validProtocolVersion: valid };
