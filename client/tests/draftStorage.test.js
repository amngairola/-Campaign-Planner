import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DRAFT_SCHEMA_VERSION,
  buildDraftKey,
  clearCampaignDrafts,
  clearDraft,
  readDraft,
  sanitizeDraftData,
  writeDraft,
} from '../src/lib/draftStorage.js';

function createMemoryStorage() {
  const map = new Map();
  return {
    get length() {
      return map.size;
    },
    key(index) {
      return Array.from(map.keys())[index] ?? null;
    },
    getItem(key) {
      return map.has(key) ? map.get(key) : null;
    },
    setItem(key, value) {
      map.set(key, String(value));
    },
    removeItem(key) {
      map.delete(key);
    },
    clear() {
      map.clear();
    },
  };
}

test('writes and restores a valid form draft with timestamp and schemaVersion', () => {
  const storage = createMemoryStorage();
  const key = buildDraftKey('campaign-create');
  const now = 1_700_000_000_000;

  writeDraft(
    key,
    {
      title: 'Fall Open House 2026',
      eventType: 'OPEN_HOUSE',
      paidBudget: 5000,
    },
    { storage, now }
  );

  const restored = readDraft(key, { storage, now: now + 10_000 });
  assert.equal(restored.status, 'restored');
  assert.equal(restored.savedAt, now);
  assert.deepEqual(restored.data, {
    title: 'Fall Open House 2026',
    eventType: 'OPEN_HOUSE',
    paidBudget: 5000,
  });
});

test('clears draft completely after successful submission or cancellation', () => {
  const storage = createMemoryStorage();
  const key = buildDraftKey('campaign', 'camp-1', 'edit');

  writeDraft(key, { title: 'Draft Title' }, { storage });
  assert.equal(readDraft(key, { storage }).status, 'restored');

  clearDraft(key, { storage });
  const afterClear = readDraft(key, { storage });
  assert.equal(afterClear.status, 'empty');
  assert.equal(afterClear.data, null);
});

test('recovers safely from malformed JSON and mismatched schema versions', () => {
  const storage = createMemoryStorage();
  const malformedKey = buildDraftKey('campaign-create');
  storage.setItem(malformedKey, '{not valid json');

  const malformedResult = readDraft(malformedKey, { storage });
  assert.equal(malformedResult.status, 'malformed');
  assert.equal(malformedResult.data, null);
  assert.equal(storage.getItem(malformedKey), null);

  const wrongVersionKey = buildDraftKey('campaign', 'camp-2', 'edit');
  storage.setItem(
    wrongVersionKey,
    JSON.stringify({
      schemaVersion: DRAFT_SCHEMA_VERSION + 99,
      savedAt: Date.now(),
      data: { title: 'Old format' },
    })
  );

  const versionResult = readDraft(wrongVersionKey, { storage });
  assert.equal(versionResult.status, 'malformed');
  assert.equal(storage.getItem(wrongVersionKey), null);
});

test('expires and cleans up drafts older than TTL', () => {
  const storage = createMemoryStorage();
  const key = buildDraftKey('campaign', 'camp-3', 'recommendations');
  const savedAt = 1_700_000_000_000;
  const ttlMs = 60_000;

  writeDraft(key, { rec1: { budget: 1500, selected: true } }, { storage, now: savedAt });
  const expiredResult = readDraft(key, {
    storage,
    ttlMs,
    now: savedAt + ttlMs + 1,
  });

  assert.equal(expiredResult.status, 'expired');
  assert.equal(expiredResult.data, null);
  assert.equal(storage.getItem(key), null);
});

test('isolates drafts per campaign ID and clears all drafts for a deleted campaign', () => {
  const storage = createMemoryStorage();
  const keyA = buildDraftKey('campaign', 'campaign-A', 'asset', 'asset-1');
  const keyB = buildDraftKey('campaign', 'campaign-B', 'asset', 'asset-1');
  const keyAMemory = buildDraftKey('campaign', 'campaign-A', 'memory');

  writeDraft(keyA, { headline: 'Campaign A Headline' }, { storage });
  writeDraft(keyAMemory, { content: 'Campaign A note' }, { storage });
  writeDraft(keyB, { headline: 'Campaign B Headline' }, { storage });

  assert.equal(readDraft(keyA, { storage }).data.headline, 'Campaign A Headline');
  assert.equal(readDraft(keyB, { storage }).data.headline, 'Campaign B Headline');

  const removedCount = clearCampaignDrafts('campaign-A', { storage });
  assert.equal(removedCount, 2);
  assert.equal(readDraft(keyA, { storage }).status, 'empty');
  assert.equal(readDraft(keyAMemory, { storage }).status, 'empty');
  assert.equal(readDraft(keyB, { storage }).data.headline, 'Campaign B Headline');
});

test('discards stale local draft when server data or asset version is newer', () => {
  const storage = createMemoryStorage();
  const key = buildDraftKey('campaign', 'camp-4', 'asset', 'asset-9');

  writeDraft(
    key,
    { headline: 'Local unsaved headline' },
    {
      storage,
      now: 1_700_000_000_000,
      serverUpdatedAt: '2026-01-01T10:00:00.000Z',
      serverVersion: 1,
    }
  );

  // Newer server timestamp supersedes local draft
  const newerTimestampResult = readDraft(key, {
    storage,
    now: 1_700_000_005_000,
    serverUpdatedAt: '2026-01-01T10:05:00.000Z',
    serverVersion: 1,
    clearOnInvalid: false,
  });
  assert.equal(newerTimestampResult.status, 'stale');

  // Regenerated asset version supersedes local draft
  const newerVersionResult = readDraft(key, {
    storage,
    now: 1_700_000_005_000,
    serverUpdatedAt: '2026-01-01T10:00:00.000Z',
    serverVersion: 2,
  });
  assert.equal(newerVersionResult.status, 'stale');
});

test('strips passwords, tokens, roles, and approval/launch status from cached drafts', () => {
  const storage = createMemoryStorage();
  const key = buildDraftKey('campaign', 'camp-5', 'asset', 'asset-2');

  writeDraft(
    key,
    {
      headline: 'Safe headline',
      password: 'secret-password',
      token: 'jwt-token',
      role: 'MARKETING_USER',
      status: 'APPROVED',
      approved: true,
      approvedAt: '2026-01-01T00:00:00.000Z',
      launchStatus: 'LAUNCHED',
      launchReference: 'FAKE-REF',
      nested: {
        description: 'Safe description',
        approvalDecision: 'APPROVED',
      },
    },
    { storage }
  );

  // Also simulate tampered storage containing status flags directly
  const rawEnvelope = JSON.parse(storage.getItem(key));
  rawEnvelope.data.status = 'APPROVED';
  rawEnvelope.data.approved = true;
  rawEnvelope.data.launchStatus = 'LAUNCHED';
  storage.setItem(key, JSON.stringify(rawEnvelope));

  const restored = readDraft(key, { storage });
  assert.equal(restored.status, 'restored');
  assert.deepEqual(restored.data, {
    headline: 'Safe headline',
    nested: {
      description: 'Safe description',
    },
  });
  assert.equal('status' in restored.data, false);
  assert.equal('approved' in restored.data, false);
  assert.equal('launchStatus' in restored.data, false);
  assert.equal('password' in restored.data, false);
  assert.equal('token' in restored.data, false);

  const directSanitized = sanitizeDraftData({ cta: 'Apply', status: 'LAUNCHED' });
  assert.deepEqual(directSanitized, { cta: 'Apply' });
});
