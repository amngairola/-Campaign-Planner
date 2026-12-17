import { useCallback } from 'react';
import {
  clearDraft as removeStoredDraft,
  readDraft as readStoredDraft,
  writeDraft as writeStoredDraft,
} from '../lib/draftStorage.js';

/**
 * Low-level React hook wrapping versioned draft storage operations for custom flows
 * (such as unsaved recommendation or asset maps keyed by campaign).
 */
export function useDraftStorage(draftKey, options = {}) {
  const { schemaVersion, ttlMs, serverUpdatedAt, serverVersion } = options;

  const readDraft = useCallback(
    (overrides = {}) =>
      readStoredDraft(draftKey, {
        schemaVersion,
        ttlMs,
        serverUpdatedAt,
        serverVersion,
        ...overrides,
      }),
    [draftKey, schemaVersion, ttlMs, serverUpdatedAt, serverVersion]
  );

  const saveDraft = useCallback(
    (data, overrides = {}) =>
      writeStoredDraft(draftKey, data, {
        schemaVersion,
        serverUpdatedAt,
        serverVersion,
        ...overrides,
      }),
    [draftKey, schemaVersion, serverUpdatedAt, serverVersion]
  );

  const discardDraft = useCallback(() => removeStoredDraft(draftKey), [draftKey]);

  return {
    draftKey,
    readDraft,
    saveDraft,
    discardDraft,
  };
}
