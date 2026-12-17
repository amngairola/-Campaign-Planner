import { useCallback, useEffect, useRef, useState } from 'react';
import {
  DEFAULT_DRAFT_TTL_MS,
  DRAFT_SCHEMA_VERSION,
  clearDraft as removeStoredDraft,
  readDraft as readStoredDraft,
  writeDraft as writeStoredDraft,
} from '../lib/draftStorage.js';

function areValuesEqual(left, right) {
  return JSON.stringify(left) === JSON.stringify(right);
}

/**
 * Manages form state backed by versioned localStorage drafts.
 * Automatically restores valid local drafts on mount/key change unless newer server data supersedes them,
 * debounces writes while dirty, and exposes discard/clear helpers.
 */
export function usePersistentForm({
  draftKey,
  initialValues,
  serverUpdatedAt = null,
  serverVersion = null,
  enabled = true,
  ttlMs = DEFAULT_DRAFT_TTL_MS,
  schemaVersion = DRAFT_SCHEMA_VERSION,
  debounceMs = 250,
}) {
  const baselineRef = useRef(initialValues);
  baselineRef.current = initialValues;

  const [values, setValuesState] = useState(() => {
    if (!enabled || !draftKey) return initialValues;
    const restored = readStoredDraft(draftKey, {
      schemaVersion,
      ttlMs,
      serverUpdatedAt,
      serverVersion,
    });
    if (restored.status === 'restored' && restored.data) {
      return { ...initialValues, ...restored.data };
    }
    return initialValues;
  });

  const [draftMeta, setDraftMeta] = useState(() => {
    if (!enabled || !draftKey) {
      return { hasRestoredDraft: false, status: 'empty', savedAt: null };
    }
    const restored = readStoredDraft(draftKey, {
      schemaVersion,
      ttlMs,
      serverUpdatedAt,
      serverVersion,
    });
    return {
      hasRestoredDraft: restored.status === 'restored',
      status: restored.status,
      savedAt: restored.savedAt,
    };
  });

  // Re-sync when key or authoritative baseline version/timestamp changes
  useEffect(() => {
    if (!enabled || !draftKey) {
      setValuesState(baselineRef.current);
      setDraftMeta({ hasRestoredDraft: false, status: 'empty', savedAt: null });
      return;
    }

    const restored = readStoredDraft(draftKey, {
      schemaVersion,
      ttlMs,
      serverUpdatedAt,
      serverVersion,
    });

    if (restored.status === 'restored' && restored.data) {
      setValuesState({ ...baselineRef.current, ...restored.data });
      setDraftMeta({
        hasRestoredDraft: true,
        status: 'restored',
        savedAt: restored.savedAt,
      });
    } else {
      setValuesState(baselineRef.current);
      setDraftMeta({
        hasRestoredDraft: false,
        status: restored.status,
        savedAt: null,
      });
    }
  }, [draftKey, enabled, schemaVersion, ttlMs, serverUpdatedAt, serverVersion]);

  const isDirty = !areValuesEqual(values, baselineRef.current);

  useEffect(() => {
    if (!enabled || !draftKey) return undefined;

    if (!isDirty) {
      return undefined;
    }

    const timer = setTimeout(() => {
      const envelope = writeStoredDraft(draftKey, values, {
        schemaVersion,
        serverUpdatedAt,
        serverVersion,
      });
      if (envelope) {
        setDraftMeta((prev) => ({
          ...prev,
          savedAt: envelope.savedAt,
        }));
      }
    }, debounceMs);

    return () => clearTimeout(timer);
  }, [values, isDirty, enabled, draftKey, schemaVersion, serverUpdatedAt, serverVersion, debounceMs]);

  const setValues = useCallback((updater) => {
    setValuesState((prev) => (typeof updater === 'function' ? updater(prev) : updater));
  }, []);

  const setFieldValue = useCallback((name, value) => {
    setValuesState((prev) => ({
      ...prev,
      [name]: value,
    }));
  }, []);

  const clearDraft = useCallback(() => {
    if (draftKey) {
      removeStoredDraft(draftKey);
    }
    setDraftMeta({ hasRestoredDraft: false, status: 'empty', savedAt: null });
  }, [draftKey]);

  const discardDraft = useCallback(() => {
    if (draftKey) {
      removeStoredDraft(draftKey);
    }
    setValuesState(baselineRef.current);
    setDraftMeta({ hasRestoredDraft: false, status: 'empty', savedAt: null });
  }, [draftKey]);

  return {
    values,
    setValues,
    setFieldValue,
    isDirty,
    hasRestoredDraft: draftMeta.hasRestoredDraft,
    draftStatus: draftMeta.status,
    draftSavedAt: draftMeta.savedAt,
    clearDraft,
    discardDraft,
  };
}
