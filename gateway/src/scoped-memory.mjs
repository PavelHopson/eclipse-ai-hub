// Local, bounded lexical memory. No network, embeddings, chat-history import or persistence.
// A scope handle is a capability: issue it only after authorization in a future adapter.
const ID = /^[a-z0-9][a-z0-9_-]{0,79}$/;
const CONTROL = /[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/;
const SECRET = /(?:sk-[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|gh[pousr]_[A-Za-z0-9]{20,}|-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----)/;
const text = (value, max) => {
  if (typeof value !== 'string' || value.trim().length === 0 || value.length > max || CONTROL.test(value) || SECRET.test(value)) throw new Error('Invalid memory text');
  return value.trim();
};
const tokens = value => [...new Set(value.normalize('NFKC').toLocaleLowerCase('ru-RU').replace(/ё/g, 'е').match(/[\p{L}\p{N}]{3,}/gu) ?? [])];
const checkId = value => { if (typeof value !== 'string' || !ID.test(value)) throw new Error('Invalid fact ID'); };

export function createMemoryScope({ maxEntries = 128, clock = () => Date.now() } = {}) {
  if (!Number.isInteger(maxEntries) || maxEntries < 1 || maxEntries > 128 || typeof clock !== 'function') throw new Error('Invalid memory limits');
  const entries = new Map();
  const revisionFor = id => entries.get(id)?.revision ?? 0;
  const compare = (id, expectedRevision) => {
    checkId(id);
    if (!Number.isSafeInteger(expectedRevision) || expectedRevision < 0 || expectedRevision !== revisionFor(id)) throw new Error('Memory revision conflict');
  };
  const timestamp = () => { const now = clock(); if (!Number.isFinite(now) || now < 0) throw new Error('Invalid memory clock'); return now; };
  return Object.freeze({
    stage(fact, expectedRevision = 0) {
      if (!fact || typeof fact !== 'object' || Array.isArray(fact) || Object.keys(fact).some(key => !['id', 'text', 'topics', 'expiresAt', 'source'].includes(key))) throw new Error('Unsupported fact fields');
      compare(fact.id, expectedRevision);
      if (!entries.has(fact.id) && entries.size >= maxEntries) throw new Error('Memory scope is full');
      const body = text(fact.text, 1200);
      if (!Array.isArray(fact.topics) || fact.topics.length > 8) throw new Error('Invalid fact topics');
      const topics = fact.topics.map(topic => text(topic, 60));
      const source = fact.source === undefined || fact.source === '' ? '' : text(fact.source, 240);
      const expiresAt = fact.expiresAt ?? null;
      if (expiresAt !== null && (!Number.isSafeInteger(expiresAt) || expiresAt < 0 || expiresAt > 8640000000000000)) throw new Error('Invalid fact expiry');
      const revision = expectedRevision + 1;
      entries.set(fact.id, { id: fact.id, text: body, topics, source, expiresAt, revision, reviewed: false, deleted: false });
      return Object.freeze({ id: fact.id, revision, reviewed: false });
    },
    approve(id, expectedRevision) {
      compare(id, expectedRevision); const fact = entries.get(id);
      if (!fact || fact.deleted || (fact.expiresAt !== null && fact.expiresAt <= timestamp())) throw new Error('Fact is not available for review');
      const revision = expectedRevision + 1; entries.set(id, { ...fact, reviewed: true, revision });
      return Object.freeze({ id, revision, reviewed: true });
    },
    remove(id, expectedRevision) {
      compare(id, expectedRevision);
      if (!entries.has(id) || entries.get(id).deleted) throw new Error('Fact is not available');
      const revision = expectedRevision + 1;
      // Keep only a bounded tombstone so stale creates cannot resurrect deleted text.
      entries.set(id, { id, revision, deleted: true }); return Object.freeze({ id, revision, deleted: true });
    },
    search(query, limit = 5) {
      const words = tokens(text(query, 240)); const now = timestamp();
      if (!Number.isInteger(limit) || limit < 1 || limit > 5) throw new Error('Invalid retrieval limit');
      const matches = [];
      for (const fact of entries.values()) {
        if (fact.deleted || !fact.reviewed || (fact.expiresAt !== null && fact.expiresAt <= now)) continue;
        const haystack = new Set(tokens([fact.text, ...fact.topics].join(' ')));
        const score = words.filter(word => haystack.has(word)).length;
        if (score > 0) matches.push({ fact, score });
      }
      matches.sort((a, b) => b.score - a.score || a.fact.id.localeCompare(b.fact.id));
      return matches.slice(0, limit).map(({ fact }) => Object.freeze({ id: fact.id, revision: fact.revision, text: fact.text, sourceContentTrusted: false }));
    },
    snapshot() {
      const now = timestamp();
      return Object.freeze([...entries.values()].filter(fact => !fact.deleted).map(fact => Object.freeze({
        id: fact.id, revision: fact.revision, text: fact.text, source: fact.source,
        topics: Object.freeze([...fact.topics]), expiresAt: fact.expiresAt, reviewed: fact.reviewed,
        expired: fact.expiresAt !== null && fact.expiresAt <= now,
      })));
    },
    stats() { return Object.freeze({ storedIds: entries.size, maximumIds: maxEntries, persistent: false, externalRequests: false }); },
  });
}
