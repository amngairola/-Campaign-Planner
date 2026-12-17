export const DRAFT_STORAGE_PREFIX = 'edmo360:draft:v1';
export const DRAFT_SCHEMA_VERSION = 1;
export const DEFAULT_DRAFT_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export const FORBIDDEN_DRAFT_KEYS = new Set([
  'password',
  'confirmPassword',
  'token',
  'accessToken',
  'refreshToken',
  'jwt',
  'secret',
  'role',
  'status',
  'approved',
  'approvedAt',
  'approvedBy',
  'launchStatus',
  'launchedAt',
  'launchedBy',
  'launchReference',
  'approvalDecision',
  'validationErrors',
]);

function getDefaultStorage() {
  try {
    if (typeof globalThis !== 'undefined' && globalThis.localStorage) {
      return globalThis.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

/**
 * Recursively strips forbidden sensitive or trust-bearing keys from draft data
 * so local storage can never persist passwords, tokens, or approval/launch flags.
 */
export function sanitizeDraftData(value) {
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeDraftData(item));
  }

  if (value && typeof value === 'object') {
    const clean = {};
    for (const [key, entryValue] of Object.entries(value)) {
      if (FORBIDDEN_DRAFT_KEYS.has(key)) {
        continue;
      }
      if (entryValue !== undefined) {
        clean[key] = sanitizeDraftData(entryValue);
      }
    }
    return clean;
  }

  return value;
}

export function buildDraftKey(scope, ...parts) {
  const normalizedParts = [scope, ...parts]
    .filter((part) => part !== undefined && part !== null && String(part).trim() !== '')
    .map((part) => String(part).trim());
  return `${DRAFT_STORAGE_PREFIX}:${normalizedParts.join(':')}`;
}

export function clearDraft(key, { storage = getDefaultStorage() } = {}) {
  if (!key || !storage) return false;
  try {
    storage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}

export function clearCampaignDrafts(campaignId, { storage = getDefaultStorage() } = {}) {
  if (!campaignId || !storage || typeof storage.length !== 'number') return 0;
  const campaignSegment = `${DRAFT_STORAGE_PREFIX}:campaign:${String(campaignId).trim()}:`;
  const keysToRemove = [];

  try {
    for (let index = 0; index < storage.length; index += 1) {
      const storageKey = storage.key(index);
      if (storageKey && storageKey.startsWith(campaignSegment)) {
        keysToRemove.push(storageKey);
      }
    }
    for (const storageKey of keysToRemove) {
      storage.removeItem(storageKey);
    }
  } catch {
    return 0;
  }

  return keysToRemove.length;
}

export function writeDraft(
  key,
  data,
  {
    storage = getDefaultStorage(),
    schemaVersion = DRAFT_SCHEMA_VERSION,
    serverUpdatedAt = null,
    serverVersion = null,
    now = Date.now(),
  } = {}
) {
  if (!key || !storage) return null;

  const sanitizedData = sanitizeDraftData(data);
  const envelope = {
    schemaVersion,
    savedAt: now,
    serverUpdatedAt: serverUpdatedAt || null,
    serverVersion: serverVersion ?? null,
    data: sanitizedData,
  };

  try {
    storage.setItem(key, JSON.stringify(envelope));
    return envelope;
  } catch {
    return null;
  }
}

function parseTimestampMs(value) {
  if (!value) return null;
  const ms = typeof value === 'number' ? value : Date.parse(value);
  return Number.isFinite(ms) ? ms : null;
}

export function readDraft(
  key,
  {
    storage = getDefaultStorage(),
    schemaVersion = DRAFT_SCHEMA_VERSION,
    ttlMs = DEFAULT_DRAFT_TTL_MS,
    serverUpdatedAt = null,
    serverVersion = null,
    now = Date.now(),
    clearOnInvalid = true,
  } = {}
) {
  if (!key || !storage) {
    return { status: 'empty', data: null, savedAt: null };
  }

  let raw;
  try {
    raw = storage.getItem(key);
  } catch {
    return { status: 'empty', data: null, savedAt: null };
  }

  if (!raw) {
    return { status: 'empty', data: null, savedAt: null };
  }

  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    if (clearOnInvalid) clearDraft(key, { storage });
    return { status: 'malformed', data: null, savedAt: null };
  }

  if (
    !parsed ||
    typeof parsed !== 'object' ||
    Array.isArray(parsed) ||
    parsed.schemaVersion !== schemaVersion ||
    typeof parsed.savedAt !== 'number' ||
    !Number.isFinite(parsed.savedAt) ||
    parsed.data === undefined ||
    parsed.data === null ||
    typeof parsed.data !== 'object'
  ) {
    if (clearOnInvalid) clearDraft(key, { storage });
    return { status: 'malformed', data: null, savedAt: null };
  }

  if (ttlMs > 0 && now - parsed.savedAt > ttlMs) {
    if (clearOnInvalid) clearDraft(key, { storage });
    return { status: 'expired', data: null, savedAt: null };
  }

  // Never overwrite newer server state or a newer asset version with an older local draft
  if (serverVersion !== null && serverVersion !== undefined && parsed.serverVersion !== null && parsed.serverVersion !== undefined) {
    if (parsed.serverVersion !== serverVersion) {
      if (clearOnInvalid) clearDraft(key, { storage });
      return { status: 'stale', data: null, savedAt: null };
    }
  }

  const incomingServerMs = parseTimestampMs(serverUpdatedAt);
  const draftServerMs = parseTimestampMs(parsed.serverUpdatedAt);

  if (incomingServerMs !== null) {
    const referenceMs = draftServerMs !== null ? draftServerMs : parsed.savedAt;
    if (incomingServerMs > referenceMs) {
      if (clearOnInvalid) clearDraft(key, { storage });
      return { status: 'stale', data: null, savedAt: null };
    }
  }

  const sanitizedData = sanitizeDraftData(parsed.data);

  return {
    status: 'restored',
    data: sanitizedData,
    savedAt: parsed.savedAt,
    serverUpdatedAt: parsed.serverUpdatedAt || null,
    serverVersion: parsed.serverVersion ?? null,
  };
}
