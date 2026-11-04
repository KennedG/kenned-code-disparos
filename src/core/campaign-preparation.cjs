'use strict';

// One local, opaque, single-use media preparation per adapter. No network calls.
// It does not authorize sending: the adapter and scheduler retain their final guards.
const fs = require('node:fs/promises');
const path = require('node:path');
const { createHash, randomUUID } = require('node:crypto');
const fingerprint = (item, media) => JSON.stringify([item?.type, item?.text || '', item?.caption || '', item?.mediaId || null, media?.id || null, media?.path || null, media?.sha256 || null, media?.mime || null, media?.name || null]);
const proofOf = stat => [stat.dev, stat.ino, stat.size, stat.mtimeNs, stat.ctimeNs].map(String).join(':');
const failure = (message, code) => Object.assign(new Error(message), { code, submitted: false, definitive: true, safeToRetry: false });
const checkSignal = signal => { if (signal?.aborted) throw failure('Preparação cancelada antes do envio.', 'SUBMISSION_ABORTED'); };

class CampaignPreparation {
  constructor({ directory, getGeneration, getSocket, now = () => Date.now() }) {
    Object.assign(this, { directory, getGeneration, getSocket, now });
    this.entry = null; this.revision = 0;
    this.metrics = { prepared: 0, consumed: 0, discarded: 0, bytesRead: 0, retainedBytes: 0 };
  }
  discard(token) {
    if (token && this.entry?.token !== token) return;
    this.revision++;
    if (this.entry) this.metrics.discarded++;
    this.entry = null; this.metrics.retainedBytes = 0;
  }
  async prepare(target, item, media, { signal, maxBytes = 8 * 1048576 } = {}) {
    // A cancelled disk read may still be settling in the OS. Do not allocate
    // another speculative buffer until it finishes, even after a timeout.
    if (this.preparing) return null;
    this.preparing = true;
    try { return await this._prepare(target,item,media,{signal,maxBytes}); }
    finally { this.preparing = false; }
  }
  async _prepare(target, item, media, { signal, maxBytes }) {
    this.discard();
    if (!['image', 'video', 'document'].includes(item?.type)) return null;
    checkSignal(signal);
    const budget = Math.min(16 * 1048576, Math.max(0, Number(maxBytes) || 0));
    if (!budget || !media?.path || !media.sha256 || !this.directory()) return null;
    if (media.size > budget) return null;
    const generation = this.getGeneration(), socket = this.getSocket(), revision = this.revision;
    const managed = await fs.realpath(path.join(this.directory(), 'media'));
    const filename = await fs.realpath(media.path);
    if (!filename.startsWith(managed + path.sep)) throw failure('O arquivo está fora da pasta gerenciada.', 'WA_MEDIA_PATH');
    const handle = await fs.open(filename, 'r');
    let bytes, before, after;
    try {
      before = await handle.stat({ bigint: true });
      if (!before.isFile() || before.size <= 0n) throw failure('Mídia inválida.', 'WA_MEDIA_INVALID');
      if (before.size > BigInt(Math.floor(budget))) return null;
      // Read at most the configured budget, even if the file grows concurrently.
      const buffer = Buffer.alloc(Number(before.size) + 1);
      let offset = 0;
      while (offset < buffer.length) {
        checkSignal(signal);
        const chunk = await handle.read(buffer, offset, buffer.length - offset, offset);
        if (!chunk.bytesRead) break;
        offset += chunk.bytesRead;
      }
      after = await handle.stat({ bigint: true });
      if (proofOf(before) !== proofOf(after) || offset !== Number(before.size)) throw failure('A mídia foi alterada durante a preparação.', 'WA_MEDIA_CHANGED');
      bytes = buffer.subarray(0, offset);
    } finally { await handle.close(); }
    checkSignal(signal);
    if (generation !== this.getGeneration() || socket !== this.getSocket() || revision !== this.revision) return null;
    if (createHash('sha256').update(bytes).digest('hex') !== media.sha256) throw failure('A mídia não corresponde ao arquivo salvo. Importe novamente.', 'WA_MEDIA_CHANGED');
    if (item.caption != null && (typeof item.caption !== 'string' || item.caption.length > 16000)) throw failure('Legenda precisa ter até 16.000 caracteres.', 'WA_CAPTION_INVALID');
    const token = Object.freeze({ id: randomUUID() });
    const content = { [item.type]: bytes, mimetype: media.mime || 'application/octet-stream' };
    if (item.caption) content.caption = item.caption;
    if (item.type === 'document') content.fileName = media.name || path.basename(filename);
    this.entry = { token, target, fingerprint: fingerprint(item, media), filename, fileProof: proofOf(after), socket, generation, expiresAt: this.now() + 60000, content };
    this.metrics.prepared++; this.metrics.bytesRead += bytes.length; this.metrics.retainedBytes = bytes.length;
    return token;
  }
  async consume(token, target, item, media, { signal } = {}) {
    checkSignal(signal);
    const entry = this.entry;
    if (!entry || token !== entry.token) return null;
    this.entry = null; this.metrics.retainedBytes = 0;
    if (entry.target !== target || entry.fingerprint !== fingerprint(item, media) || entry.generation !== this.getGeneration() || entry.socket !== this.getSocket() || entry.expiresAt < this.now()) return null;
    let filename, stat;
    try { filename = await fs.realpath(media.path); stat = await fs.stat(filename, { bigint: true }); }
    catch { throw failure('A mídia preparada não está mais disponível.', 'WA_MEDIA_MISSING'); }
    checkSignal(signal);
    if (filename !== entry.filename || proofOf(stat) !== entry.fileProof) throw failure('A mídia foi alterada após a preparação. Revise o arquivo.', 'WA_MEDIA_CHANGED');
    if (entry.generation !== this.getGeneration() || entry.socket !== this.getSocket()) return null;
    this.metrics.consumed++;
    return entry.content;
  }
}
module.exports = { CampaignPreparation };
