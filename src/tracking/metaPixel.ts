import {
  AUTHORIZED_PRODUCTION_HOSTNAMES,
  META_PIXEL_ID,
  isProductionTrackingAuthorized,
  type TrackingAuthorizationInput,
} from './authorizationConfig';

export { AUTHORIZED_PRODUCTION_HOSTNAMES, META_PIXEL_ID };

const SESSION_STORAGE_KEY = 'florence_meta_tracking_session_v2';
const SESSION_LOCK_KEY = 'florence_meta_tracking_lock_v2';
const CONSENT_STORAGE_KEY = 'florence_tracking_consent';
const BROADCAST_CHANNEL_NAME = 'florence_meta_tracking_channel_v2';
const SESSION_SCHEMA_VERSION = 2;

/** 30 consecutive minutes of genuine visitor inactivity */
export const SESSION_INACTIVITY_TIMEOUT_MS = 30 * 60 * 1000;

/** Minimum gap between localStorage activity timestamp flushes during continuous interaction */
const ACTIVITY_WRITE_THROTTLE_MS = 5000;

/** Maximum lifetime for cross-tab advisory lock in localStorage */
const LOCK_TTL_MS = 1500;

/** Grace window ignoring automatic initial browser scroll restoration */
const INITIAL_SCROLL_GRACE_MS = 600;

/** Fallback time window for user scroll intent after wheel/touch/key/scrollbar input */
const MANUAL_SCROLL_INTENT_WINDOW_MS = 2500;

/** DOM ID for the brochure image stack container used for container-relative scroll depth */
const BROCHURE_CONTAINER_ID = 'florence-brochure-container';

/** Brief settle window ignoring brochure container height reflows / layout shifts */
const LAYOUT_SHIFT_SETTLE_MS = 250;

/** Absolute container-relative scroll thresholds for the 11-page brochure */
const SCROLL_THRESHOLD_50_PERCENT = 50;
const SCROLL_THRESHOLD_100_PERCENT = 99;

/**
 * Bounded retry backoff schedule (ms) when cross-tab lock is momentarily contended.
 * Cumulative window = 2,060ms (exceeds 1,500ms LOCK_TTL_MS so stale-lock expiration recovers cleanly).
 */
const CONTENTION_RETRY_DELAYS_MS = [20, 40, 80, 120, 200, 300, 400, 450, 450] as const;

/**
 * Bounded retry backoff schedule (ms) if window.fbq is temporarily unavailable at dispatch time.
 * Cumulative window = 2,100ms; preserves the original eventID and never consumes guards before fbq accepts invocation.
 */
const DISPATCH_RETRY_DELAYS_MS = [50, 150, 300, 600, 1000] as const;

export type FlorenceEventName =
  | 'Florence_PageView'
  | 'Florence_50Percent'
  | 'Florence_100Percent'
  | 'Florence_ViewPlan'
  | 'Florence_Interest'
  | 'Florence_Register'
  | 'Florence_Lead';

const VALID_FLORENCE_EVENT_NAMES = new Set<string>([
  'Florence_PageView',
  'Florence_50Percent',
  'Florence_100Percent',
  'Florence_ViewPlan',
  'Florence_Interest',
  'Florence_Register',
  'Florence_Lead',
]);

export interface FiredEventRecord {
  eventId: string;
  firedAt: number;
}

export interface TrackingSessionState {
  schemaVersion: number;
  sessionId: string;
  startedAt: number;
  lastActivityAt: number;
  events: Partial<Record<FlorenceEventName, FiredEventRecord>>;
  version: number;
}

type BroadcastMessage =
  | { type: 'STATE_SYNC'; state: TrackingSessionState }
  | {
      type: 'EVENT_FIRED';
      schemaVersion: number;
      sessionId: string;
      eventName: FlorenceEventName;
      record: FiredEventRecord;
    };

type FbqFunction = (
  command: 'init' | 'track' | 'trackCustom' | 'consent',
  eventNameOrAction: string,
  params?: Record<string, unknown>,
  options?: { eventID?: string }
) => void;

declare global {
  interface Window {
    fbq?: FbqFunction;
    __FLORENCE_META_PIXEL_INITIALIZED__?: boolean;
    __FLORENCE_META_TRACKING_AUTHORIZED__?: boolean;
    __FLORENCE_TRACKING_CONSENT__?: boolean;
    florenceTracking?: {
      isAuthorized: () => boolean;
      setConsent: (granted: boolean) => void;
      hasConsent: () => boolean;
      getSessionSnapshot: () => TrackingSessionState | null;
    };
  }
}

interface FireOptions {
  params?: Record<string, unknown>;
  requiresEvent?: FlorenceEventName;
  touchActivity?: boolean;
  synchronous?: boolean;
  onResult?: (result: FireResult) => void;
}

interface FireResult {
  fired: boolean;
  blockedByAuthorization?: boolean;
  blockedByConsent?: boolean;
  blockedByUnavailablePixel?: boolean;
  sessionId: string;
  eventId?: string;
}

export interface MetaPixelTrackerInstance {
  isTrackingAuthorized: () => boolean;
  hasTrackingConsent: () => boolean;
  setTrackingConsent: (granted: boolean) => void;
  initMetaPixelTracking: () => () => void;
  trackViewPlan: () => void;
  trackWhatsAppInterest: () => void;
  trackRegistered: (apartmentPreference: string) => void;
  beginProgrammaticScroll: () => void;
}

/* -------------------------------------------------------------------------- */
/* Utilities                                                                  */
/* -------------------------------------------------------------------------- */

function generateUniqueToken(prefix: string): string {
  const ts = Date.now().toString(36);
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${ts}_${crypto.randomUUID()}`;
  }
  const bytes = new Uint8Array(8);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${prefix}_${ts}_${hex}`;
}

function createEventId(eventName: FlorenceEventName, sessionId: string): string {
  const suffix =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : generateUniqueToken('evt');
  return `${eventName}_${sessionId}_${suffix}`;
}

function safeReadStorage(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeWriteStorage(key: string, value: string): boolean {
  try {
    window.localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

function safeRemoveStorage(key: string): void {
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Storage unavailable (private browsing / restricted context)
  }
}

function getDefaultAuthorizationInput(): TrackingAuthorizationInput {
  const envEnabled =
    typeof import.meta !== 'undefined' && import.meta.env
      ? (import.meta.env as Record<string, unknown>).VITE_META_TRACKING_ENABLED
      : undefined;
  const hostname =
    typeof window !== 'undefined' && window.location
      ? window.location.hostname
      : undefined;

  return {
    enabled: envEnabled,
    hostname,
    allowlist: AUTHORIZED_PRODUCTION_HOSTNAMES,
  };
}

/**
 * Pure authorization check synchronized with index.html bootstrap rules.
 * Returns true ONLY when VITE_META_TRACKING_ENABLED === 'true' AND
 * hostname exactly matches an explicitly listed production hostname.
 */
export function isTrackingAuthorized(
  override?: Partial<TrackingAuthorizationInput>
): boolean {
  const base = getDefaultAuthorizationInput();
  return isProductionTrackingAuthorized({
    enabled: override && 'enabled' in override ? override.enabled : base.enabled,
    hostname: override && 'hostname' in override ? override.hostname : base.hostname,
    allowlist: override && 'allowlist' in override ? override.allowlist : base.allowlist,
  });
}

/* -------------------------------------------------------------------------- */
/* Tracker Factory (supports isolated multi-tab testing & single runtime)     */
/* -------------------------------------------------------------------------- */

export function createMetaPixelTracker(
  getAuthInput: () => TrackingAuthorizationInput = getDefaultAuthorizationInput
): MetaPixelTrackerInstance {
  const tabId = generateUniqueToken('tab');
  const firedInMemory = new Set<string>(); // `${sessionId}:${eventName}`
  const pendingRetryTimers = new Set<number>();

  let isInitialized = false;
  let cleanupListeners: (() => void) | null = null;
  let broadcastChannel: BroadcastChannel | null = null;
  let memoryState: TrackingSessionState | null = null;
  let lastActivityFlushAt = 0;

  /* Manual vs programmatic scroll tracking state */
  let initializedAt = 0;
  let lastKnownScrollY = 0;
  let lastManualScrollIntentAt = 0;
  let lastTouchClientY: number | null = null;
  let isScrollbarDragging = false;
  let isProgrammaticScrollActive = false;
  let programmaticScrollSettleTimer: number | null = null;
  let scrollRafPending = false;
  let lastMeasuredContainerHeight: number | null = null;
  let lastLayoutShiftAt: number | null = null;
  let brochureResizeObserver: ResizeObserver | null = null;

  function checkAuthorized(): boolean {
    if (typeof window === 'undefined') {
      return false;
    }
    return isProductionTrackingAuthorized(getAuthInput());
  }

  /* ------------------------------------------------------------------------ */
  /* Consent Management                                                       */
  /* ------------------------------------------------------------------------ */

  function hasTrackingConsent(): boolean {
    if (typeof window === 'undefined') {
      return false;
    }
    if (window.__FLORENCE_TRACKING_CONSENT__ === false) {
      return false;
    }
    const stored = safeReadStorage(CONSENT_STORAGE_KEY);
    if (stored === 'denied') {
      return false;
    }
    return true;
  }

  function setTrackingConsent(granted: boolean): void {
    if (typeof window === 'undefined') {
      return;
    }
    window.__FLORENCE_TRACKING_CONSENT__ = granted;
    safeWriteStorage(CONSENT_STORAGE_KEY, granted ? 'granted' : 'denied');
    if (checkAuthorized() && typeof window.fbq === 'function') {
      window.fbq('consent', granted ? 'grant' : 'revoke');
    }
  }

  /* ------------------------------------------------------------------------ */
  /* Session Storage & Cross-Tab Synchronization                              */
  /* ------------------------------------------------------------------------ */

  function parseSessionState(raw: string | null): TrackingSessionState | null {
    if (!raw) {
      return null;
    }
    try {
      const parsed = JSON.parse(raw) as Partial<TrackingSessionState>;
      if (
        !parsed ||
        parsed.schemaVersion !== SESSION_SCHEMA_VERSION ||
        typeof parsed.sessionId !== 'string' ||
        typeof parsed.startedAt !== 'number' ||
        typeof parsed.lastActivityAt !== 'number' ||
        typeof parsed.events !== 'object' ||
        parsed.events === null ||
        Array.isArray(parsed.events)
      ) {
        return null;
      }

      const rawEvents = parsed.events as Record<string, unknown>;
      const sanitizedEvents: Partial<Record<FlorenceEventName, FiredEventRecord>> = {};
      for (const key of Object.keys(rawEvents)) {
        // Reject any payload containing legacy/unrecognized event names (e.g. Florence_WhatsApp, Florence_Registered)
        if (!VALID_FLORENCE_EVENT_NAMES.has(key)) {
          return null;
        }
        const rec = rawEvents[key] as Partial<FiredEventRecord> | null | undefined;
        if (
          rec &&
          typeof rec === 'object' &&
          typeof rec.eventId === 'string' &&
          typeof rec.firedAt === 'number'
        ) {
          sanitizedEvents[key as FlorenceEventName] = {
            eventId: rec.eventId,
            firedAt: rec.firedAt,
          };
        }
      }

      return {
        schemaVersion: SESSION_SCHEMA_VERSION,
        sessionId: parsed.sessionId,
        startedAt: parsed.startedAt,
        lastActivityAt: parsed.lastActivityAt,
        events: sanitizedEvents,
        version: typeof parsed.version === 'number' ? parsed.version : 0,
      };
    } catch {
      return null;
    }
  }

  function isSessionExpired(state: TrackingSessionState, now: number): boolean {
    return now - state.lastActivityAt >= SESSION_INACTIVITY_TIMEOUT_MS;
  }

  function createFreshSession(now: number): TrackingSessionState {
    return {
      schemaVersion: SESSION_SCHEMA_VERSION,
      sessionId: generateUniqueToken('sess'),
      startedAt: now,
      lastActivityAt: now,
      events: {},
      version: 1,
    };
  }

  function reconcileTwoStates(
    local: TrackingSessionState,
    stored: TrackingSessionState | null,
    now: number
  ): { state: TrackingSessionState; shouldPersist: boolean } {
    if (!stored) {
      return { state: local, shouldPersist: true };
    }

    // Same session: merge fired events (preserve earliest firedAt) and latest genuine activity timestamp
    if (stored.sessionId === local.sessionId) {
      const mergedEvents: Partial<Record<FlorenceEventName, FiredEventRecord>> = {
        ...stored.events,
      };
      let addedEvent = false;
      for (const key of Object.keys(local.events) as FlorenceEventName[]) {
        if (!VALID_FLORENCE_EVENT_NAMES.has(key)) {
          continue;
        }
        const localRec = local.events[key];
        const storedRec = stored.events[key];
        if (localRec && !storedRec) {
          mergedEvents[key] = localRec;
          addedEvent = true;
        } else if (localRec && storedRec && localRec.firedAt < storedRec.firedAt) {
          mergedEvents[key] = localRec;
        }
      }
      const maxActivity = Math.max(stored.lastActivityAt, local.lastActivityAt);
      const shouldPersist = addedEvent || maxActivity > stored.lastActivityAt;
      return {
        state: {
          schemaVersion: SESSION_SCHEMA_VERSION,
          sessionId: stored.sessionId,
          startedAt: Math.min(stored.startedAt, local.startedAt),
          lastActivityAt: maxActivity,
          events: mergedEvents,
          version: Math.max(stored.version, local.version) + (shouldPersist ? 1 : 0),
        },
        shouldPersist,
      };
    }

    // Different sessions: NEVER merge event histories across sessions.
    const localExpired = isSessionExpired(local, now);
    const storedExpired = isSessionExpired(stored, now);

    if (localExpired && !storedExpired) {
      return { state: stored, shouldPersist: false };
    }
    if (!localExpired && storedExpired) {
      return { state: local, shouldPersist: true };
    }
    if (stored.startedAt >= local.startedAt) {
      return { state: stored, shouldPersist: false };
    }
    return { state: local, shouldPersist: true };
  }

  function readLatestState(): TrackingSessionState | null {
    const fromStorage = parseSessionState(safeReadStorage(SESSION_STORAGE_KEY));
    if (!fromStorage) {
      return memoryState;
    }
    if (!memoryState) {
      memoryState = fromStorage;
      return fromStorage;
    }

    const { state } = reconcileTwoStates(memoryState, fromStorage, Date.now());
    memoryState = state;
    return state;
  }

  function broadcastMessage(message: BroadcastMessage): void {
    if (!broadcastChannel) {
      return;
    }
    try {
      broadcastChannel.postMessage(message);
    } catch {
      // Channel may be closed during page teardown
    }
  }

  function persistState(state: TrackingSessionState): void {
    const now = Date.now();
    const stored = parseSessionState(safeReadStorage(SESSION_STORAGE_KEY));
    const { state: reconciled, shouldPersist } = reconcileTwoStates(state, stored, now);
    memoryState = reconciled;
    if (shouldPersist) {
      safeWriteStorage(SESSION_STORAGE_KEY, JSON.stringify(reconciled));
      broadcastMessage({ type: 'STATE_SYNC', state: reconciled });
    }
  }

  function mergeExternalState(incoming: TrackingSessionState): void {
    const current = memoryState;
    if (!current) {
      memoryState = incoming;
      for (const key of Object.keys(incoming.events) as FlorenceEventName[]) {
        if (incoming.events[key]) {
          firedInMemory.add(`${incoming.sessionId}:${key}`);
        }
      }
      return;
    }

    const { state: reconciled } = reconcileTwoStates(current, incoming, Date.now());
    memoryState = reconciled;
    for (const key of Object.keys(reconciled.events) as FlorenceEventName[]) {
      if (reconciled.events[key]) {
        firedInMemory.add(`${reconciled.sessionId}:${key}`);
      }
    }
  }

  /**
   * Acquires a strict exclusive cross-tab lock using write-then-verify
   * ownership checks in localStorage. Never executes fn() without owning the lock.
   */
  function tryRunWithExclusiveSyncLock<T>(
    fn: () => T,
    maxWaitMs = 0
  ): { acquired: true; value: T } | { acquired: false } {
    const start = Date.now();
    const token = generateUniqueToken('tok');
    const MAX_SYNC_ATTEMPTS = maxWaitMs > 0 ? 40 : 1;

    for (let attempt = 0; attempt < MAX_SYNC_ATTEMPTS; attempt += 1) {
      const now = Date.now();
      const rawLock = safeReadStorage(SESSION_LOCK_KEY);
      let heldByOther = false;

      if (rawLock) {
        try {
          const existing = JSON.parse(rawLock) as {
            owner: string;
            token?: string;
            expiresAt: number;
          };
          if (existing.owner !== tabId && existing.expiresAt > now) {
            heldByOther = true;
          }
        } catch {
          heldByOther = false;
        }
      }

      if (!heldByOther) {
        const claimPayload = JSON.stringify({
          owner: tabId,
          token,
          expiresAt: now + LOCK_TTL_MS,
        });
        const wrote = safeWriteStorage(SESSION_LOCK_KEY, claimPayload);
        if (!wrote) {
          // Storage unavailable (e.g. restricted private mode): run safely scoped to this tab only
          return { acquired: true, value: fn() };
        }

        // Write-then-verify ownership to defeat simultaneous cross-tab claims
        const verifyRaw = safeReadStorage(SESSION_LOCK_KEY);
        let ownsLock = false;
        if (verifyRaw) {
          try {
            const verified = JSON.parse(verifyRaw) as {
              owner: string;
              token?: string;
            };
            ownsLock = verified.owner === tabId && verified.token === token;
          } catch {
            ownsLock = false;
          }
        }

        if (ownsLock) {
          try {
            return { acquired: true, value: fn() };
          } finally {
            const releaseRaw = safeReadStorage(SESSION_LOCK_KEY);
            if (releaseRaw) {
              try {
                const current = JSON.parse(releaseRaw) as {
                  owner: string;
                  token?: string;
                };
                if (current.owner === tabId && current.token === token) {
                  safeRemoveStorage(SESSION_LOCK_KEY);
                }
              } catch {
                // Ignore malformed lock cleanup
              }
            }
          }
        }
      }

      if (maxWaitMs <= 0 || Date.now() - start >= maxWaitMs) {
        return { acquired: false };
      }
    }

    return { acquired: false };
  }

  function scheduleBoundedLockRetry<T>(
    fn: () => T,
    onComplete?: (value: T) => void
  ): void {
    let completed = false;
    const finish = (value: T) => {
      if (completed) {
        return;
      }
      completed = true;
      onComplete?.(value);
    };

    const runBackoffAttempt = (retryIndex: number) => {
      if (completed || !checkAuthorized()) {
        return;
      }
      const locked = tryRunWithExclusiveSyncLock(fn, 0);
      if (locked.acquired) {
        finish(locked.value);
        return;
      }
      if (retryIndex < CONTENTION_RETRY_DELAYS_MS.length) {
        const delay = CONTENTION_RETRY_DELAYS_MS[retryIndex];
        const timerId = window.setTimeout(() => {
          pendingRetryTimers.delete(timerId);
          runBackoffAttempt(retryIndex + 1);
        }, delay);
        pendingRetryTimers.add(timerId);
      }
    };

    const navLocks =
      typeof navigator !== 'undefined' &&
      'locks' in navigator &&
      typeof navigator.locks?.request === 'function'
        ? navigator.locks
        : null;

    if (navLocks) {
      void navLocks
        .request(SESSION_LOCK_KEY, { mode: 'exclusive' }, async () => {
          if (completed || !checkAuthorized()) {
            return;
          }
          const locked = tryRunWithExclusiveSyncLock(fn, 20);
          if (locked.acquired) {
            finish(locked.value);
          } else {
            runBackoffAttempt(0);
          }
        })
        .catch(() => {
          runBackoffAttempt(0);
        });
      return;
    }

    const firstDelay = CONTENTION_RETRY_DELAYS_MS[0];
    const timerId = window.setTimeout(() => {
      pendingRetryTimers.delete(timerId);
      runBackoffAttempt(1);
    }, firstDelay);
    pendingRetryTimers.add(timerId);
  }

  /**
   * Coordinates event commits across browser tabs with zero silent drops:
   * - Synchronous path attempts immediate lock acquisition before navigation; if
   *   momentarily contended by another tab, schedules a safe bounded retry so the
   *   valid event completes without blocking navigation or causing duplicates.
   * - Async path prefers Web Locks API with bounded localStorage fallback retry.
   */
  function runCoordinated<T>(
    fn: () => T,
    options: { synchronous?: boolean; onComplete?: (value: T) => void } = {}
  ): { executed: boolean; value?: T } {
    const { synchronous = false, onComplete } = options;

    if (synchronous) {
      // Single non-blocking immediate lock check so WhatsApp navigation is never delayed;
      // if momentarily contended, schedule bounded async retry covering stale-lock TTL expiration.
      const attempt = tryRunWithExclusiveSyncLock(fn, 0);
      if (attempt.acquired) {
        onComplete?.(attempt.value);
        return { executed: true, value: attempt.value };
      }
      scheduleBoundedLockRetry(fn, onComplete);
      return { executed: false };
    }

    const navLocks =
      typeof navigator !== 'undefined' &&
      'locks' in navigator &&
      typeof navigator.locks?.request === 'function'
        ? navigator.locks
        : null;

    if (navLocks) {
      scheduleBoundedLockRetry(fn, onComplete);
      return { executed: false };
    }

    const immediate = tryRunWithExclusiveSyncLock(fn, 0);
    if (immediate.acquired) {
      onComplete?.(immediate.value);
      return { executed: true, value: immediate.value };
    }

    scheduleBoundedLockRetry(fn, onComplete);
    return { executed: false };
  }

  /**
   * Retrieves the current valid session, creating a brand-new session if none
   * exists or if 30 consecutive minutes of inactivity have elapsed.
   */
  function ensureActiveSession(
    now: number,
    touchActivity: boolean
  ): { state: TrackingSessionState; isNew: boolean } {
    const latest = readLatestState();
    if (!latest || isSessionExpired(latest, now)) {
      const fresh = createFreshSession(now);
      persistState(fresh);
      lastActivityFlushAt = now;
      return { state: fresh, isNew: true };
    }

    if (touchActivity) {
      const updated: TrackingSessionState = {
        ...latest,
        lastActivityAt: now,
        version: latest.version + 1,
      };
      memoryState = updated;
      if (now - lastActivityFlushAt >= ACTIVITY_WRITE_THROTTLE_MS) {
        persistState(updated);
        lastActivityFlushAt = now;
      }
      return { state: updated, isNew: false };
    }

    return { state: latest, isNew: false };
  }

  /* ------------------------------------------------------------------------ */
  /* Meta Pixel Event Dispatching                                             */
  /* ------------------------------------------------------------------------ */

  function isFbqAvailable(): boolean {
    return typeof window !== 'undefined' && typeof window.fbq === 'function';
  }

  /**
   * Invokes the browser Meta Pixel queue/runtime.
   * Returns true only when window.fbq is available and accepted the invocation without throwing
   * (represents client-side Pixel invocation, not confirmed network delivery).
   */
  function dispatchToFbq(
    eventName: FlorenceEventName,
    eventId: string,
    params?: Record<string, unknown>
  ): boolean {
    if (!checkAuthorized()) {
      return false;
    }
    if (!hasTrackingConsent()) {
      return false;
    }
    if (!isFbqAvailable()) {
      return false;
    }
    try {
      // Single Pixel instance initialized in index.html; pass unique eventID for CAPI deduplication
      window.fbq!('trackCustom', eventName, params ?? {}, { eventID: eventId });
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Atomically checks authorization, consent, session validity, prerequisite event,
   * once-only guards, and window.fbq availability under an exclusive lock before
   * committing any event guard. Preserves the original eventID across retries for
   * the same session occurrence.
   */
  function fireCustomEventOnce(
    eventName: FlorenceEventName,
    options: FireOptions = {}
  ): FireResult {
    if (!checkAuthorized()) {
      const blocked: FireResult = {
        fired: false,
        blockedByAuthorization: true,
        sessionId: '',
      };
      options.onResult?.(blocked);
      return blocked;
    }

    const {
      params,
      requiresEvent,
      touchActivity = true,
      synchronous = true,
      onResult,
    } = options;

    let reservedEventId: string | null = null;
    let reservedSessionId: string | null = null;
    let dispatchRetryIndex = 0;

    const executeAttempt = (useSync: boolean): FireResult => {
      let outcome: FireResult = { fired: false, sessionId: memoryState?.sessionId ?? '' };

      runCoordinated(
        () => {
          if (!checkAuthorized()) {
            outcome = {
              fired: false,
              blockedByAuthorization: true,
              sessionId: '',
            };
            return outcome;
          }

          const now = Date.now();
          const { state } = ensureActiveSession(now, touchActivity);
          const guardKey = `${state.sessionId}:${eventName}`;

          // CRITICAL: Check consent BEFORE committing any guard to firedInMemory or localStorage.
          if (!hasTrackingConsent()) {
            outcome = {
              fired: false,
              blockedByConsent: true,
              sessionId: state.sessionId,
            };
            return outcome;
          }

          // Prerequisite check (e.g. Florence_100Percent requires Florence_50Percent in same session)
          if (requiresEvent) {
            const prereqKey = `${state.sessionId}:${requiresEvent}`;
            const hasPrereq =
              Boolean(state.events[requiresEvent]) || firedInMemory.has(prereqKey);
            if (!hasPrereq) {
              outcome = { fired: false, sessionId: state.sessionId };
              return outcome;
            }
          }

          // Strict once-per-session duplicate guard (memory + localStorage)
          if (firedInMemory.has(guardKey) || state.events[eventName]) {
            firedInMemory.add(guardKey);
            outcome = { fired: false, sessionId: state.sessionId };
            return outcome;
          }

          // Re-read storage immediately prior to commit to guarantee latest cross-tab snapshot
          const latestStored = parseSessionState(safeReadStorage(SESSION_STORAGE_KEY));
          const baseState = reconcileTwoStates(state, latestStored, now).state;
          const baseGuardKey = `${baseState.sessionId}:${eventName}`;

          if (firedInMemory.has(baseGuardKey) || baseState.events[eventName]) {
            memoryState = baseState;
            firedInMemory.add(baseGuardKey);
            outcome = { fired: false, sessionId: baseState.sessionId };
            return outcome;
          }

          // Preserve original eventID across retries within the same session;
          // rotate eventID if the session expired and rolled over before retry completed.
          if (!reservedEventId || reservedSessionId !== baseState.sessionId) {
            reservedEventId = createEventId(eventName, baseState.sessionId);
            reservedSessionId = baseState.sessionId;
          }
          const eventId = reservedEventId;

          // CRITICAL: Verify Meta Pixel dispatch function is available BEFORE committing any guard
          if (!isFbqAvailable()) {
            outcome = {
              fired: false,
              blockedByUnavailablePixel: true,
              sessionId: baseState.sessionId,
              eventId,
            };
            return outcome;
          }

          // Prevent synchronous re-entrancy while invoking fbq; roll back if invocation fails
          firedInMemory.add(baseGuardKey);
          const dispatched = dispatchToFbq(eventName, eventId, params);
          if (!dispatched) {
            firedInMemory.delete(baseGuardKey);
            outcome = {
              fired: false,
              blockedByUnavailablePixel: true,
              sessionId: baseState.sessionId,
              eventId,
            };
            return outcome;
          }

          // Commit guard ONLY after window.fbq accepted the event invocation
          const record: FiredEventRecord = { eventId, firedAt: now };

          const nextState: TrackingSessionState = {
            ...baseState,
            schemaVersion: SESSION_SCHEMA_VERSION,
            lastActivityAt: touchActivity ? now : baseState.lastActivityAt,
            events: {
              ...baseState.events,
              [eventName]: record,
            },
            version: baseState.version + 1,
          };

          persistState(nextState);
          lastActivityFlushAt = now;

          broadcastMessage({
            type: 'EVENT_FIRED',
            schemaVersion: SESSION_SCHEMA_VERSION,
            sessionId: nextState.sessionId,
            eventName,
            record,
          });

          outcome = { fired: true, sessionId: nextState.sessionId, eventId };
          return outcome;
        },
        {
          synchronous: useSync,
          onComplete: (res) => {
            if (
              res.blockedByUnavailablePixel &&
              dispatchRetryIndex < DISPATCH_RETRY_DELAYS_MS.length &&
              checkAuthorized() &&
              hasTrackingConsent()
            ) {
              const delay = DISPATCH_RETRY_DELAYS_MS[dispatchRetryIndex];
              dispatchRetryIndex += 1;
              const timerId = window.setTimeout(() => {
                pendingRetryTimers.delete(timerId);
                executeAttempt(false);
              }, delay);
              pendingRetryTimers.add(timerId);
              return;
            }
            onResult?.(res);
          },
        }
      );

      return outcome;
    };

    return executeAttempt(synchronous);
  }

  function triggerLeadIfNeeded(
    sourceEvent: 'Florence_Interest' | 'Florence_Register'
  ): void {
    if (!checkAuthorized() || !hasTrackingConsent()) {
      return;
    }
    fireCustomEventOnce('Florence_Lead', {
      params: { source_event: sourceEvent },
      touchActivity: true,
      synchronous: true,
    });
  }

  /* ------------------------------------------------------------------------ */
  /* Public Event Trigger API                                                 */
  /* ------------------------------------------------------------------------ */

  function trackViewPlan(): void {
    if (!checkAuthorized()) {
      return;
    }
    fireCustomEventOnce('Florence_ViewPlan', {
      params: { project: 'Azizi Florence, Sharjah' },
      touchActivity: true,
      synchronous: true,
    });
  }

  function trackWhatsAppInterest(): void {
    if (!checkAuthorized()) {
      return;
    }
    fireCustomEventOnce('Florence_Interest', {
      params: { project: 'Azizi Florence, Sharjah', intent: 'direct_whatsapp' },
      touchActivity: true,
      synchronous: true,
      onResult: (result) => {
        if (
          result.blockedByAuthorization ||
          result.blockedByConsent ||
          result.blockedByUnavailablePixel ||
          !hasTrackingConsent()
        ) {
          return;
        }
        // Strict OR logic: fire Florence_Lead only if Florence_Interest fired in this session
        if (result.fired || Boolean(readLatestState()?.events.Florence_Interest)) {
          triggerLeadIfNeeded('Florence_Interest');
        }
      },
    });
  }

  const VALID_APARTMENT_OPTIONS = new Set(['Studio', '1 Bedroom', '2 & 3 Bedrooms']);

  function trackRegistered(apartmentPreference: string): void {
    if (!checkAuthorized()) {
      return;
    }
    if (!apartmentPreference || !VALID_APARTMENT_OPTIONS.has(apartmentPreference.trim())) {
      return;
    }
    fireCustomEventOnce('Florence_Register', {
      params: {
        project: 'Azizi Florence, Sharjah',
        apartment_preference: apartmentPreference.trim(),
      },
      touchActivity: true,
      synchronous: true,
      onResult: (result) => {
        if (
          result.blockedByAuthorization ||
          result.blockedByConsent ||
          result.blockedByUnavailablePixel ||
          !hasTrackingConsent()
        ) {
          return;
        }
        // Strict OR logic: fire Florence_Lead at most once per session
        if (result.fired || Boolean(readLatestState()?.events.Florence_Register)) {
          triggerLeadIfNeeded('Florence_Register');
        }
      },
    });
  }

  function beginProgrammaticScroll(): void {
    if (!checkAuthorized()) {
      return;
    }
    isProgrammaticScrollActive = true;
    lastKnownScrollY = window.scrollY;
    if (programmaticScrollSettleTimer !== null) {
      window.clearTimeout(programmaticScrollSettleTimer);
    }
    programmaticScrollSettleTimer = window.setTimeout(() => {
      isProgrammaticScrollActive = false;
      lastKnownScrollY = window.scrollY;
      programmaticScrollSettleTimer = null;
    }, 900);
  }

  function extendProgrammaticScrollSettle(): void {
    if (!isProgrammaticScrollActive) {
      return;
    }
    if (programmaticScrollSettleTimer !== null) {
      window.clearTimeout(programmaticScrollSettleTimer);
    }
    programmaticScrollSettleTimer = window.setTimeout(() => {
      isProgrammaticScrollActive = false;
      lastKnownScrollY = window.scrollY;
      programmaticScrollSettleTimer = null;
    }, 220);
  }

  function cancelProgrammaticScrollByUser(): void {
    if (!isProgrammaticScrollActive) {
      return;
    }
    isProgrammaticScrollActive = false;
    if (programmaticScrollSettleTimer !== null) {
      window.clearTimeout(programmaticScrollSettleTimer);
      programmaticScrollSettleTimer = null;
    }
  }

  /* ------------------------------------------------------------------------ */
  /* Activity & Scroll Evaluation                                             */
  /* ------------------------------------------------------------------------ */

  function recordGenuineActivity(): void {
    if (!checkAuthorized()) {
      return;
    }
    const now = Date.now();
    ensureActiveSession(now, true);
  }

  function markManualScrollIntent(): void {
    lastManualScrollIntentAt = Date.now();
    cancelProgrammaticScrollByUser();
    recordGenuineActivity();
  }

  function getBrochureContainerElement(): HTMLElement | null {
    if (typeof document === 'undefined') {
      return null;
    }
    if (typeof document.getElementById === 'function') {
      const byId = document.getElementById(BROCHURE_CONTAINER_ID);
      if (byId) {
        return byId;
      }
    }
    if (typeof document.querySelector === 'function') {
      const byAttr = document.querySelector<HTMLElement>(
        '[data-brochure-container="true"]'
      );
      if (byAttr) {
        return byAttr;
      }
    }
    return null;
  }

  function getBrochureScrollMetrics(currentScrollY: number): {
    containerTop: number;
    containerHeight: number;
    maxScrollable: number;
  } | null {
    const container = getBrochureContainerElement();
    if (container && typeof container.getBoundingClientRect === 'function') {
      const rect = container.getBoundingClientRect();
      const containerHeight = rect.height;
      if (!Number.isFinite(containerHeight) || containerHeight <= 0) {
        return null;
      }
      const containerTop = rect.top + currentScrollY;
      const maxScrollable = containerHeight - window.innerHeight;
      return {
        containerTop,
        containerHeight,
        maxScrollable,
      };
    }

    // Fallback only when brochure container element is absent in minimal non-DOM harnesses
    const fallbackHeight = document.documentElement?.scrollHeight ?? 0;
    if (!Number.isFinite(fallbackHeight) || fallbackHeight <= 0) {
      return null;
    }
    return {
      containerTop: 0,
      containerHeight: fallbackHeight,
      maxScrollable: fallbackHeight - window.innerHeight,
    };
  }

  function evaluateManualScrollDepth(): void {
    if (!checkAuthorized()) {
      return;
    }

    const now = Date.now();
    const currentScrollY = window.scrollY;

    // Never evaluate during initial load grace window
    if (now - initializedAt < INITIAL_SCROLL_GRACE_MS) {
      lastKnownScrollY = currentScrollY;
      return;
    }

    // Suppress automatic / button-induced / anchor-induced scrolling completely
    if (isProgrammaticScrollActive) {
      lastKnownScrollY = currentScrollY;
      extendProgrammaticScrollSettle();
      return;
    }

    // Only genuine downward scrolling counts
    const previousScrollY = lastKnownScrollY;
    const isDownward = currentScrollY > previousScrollY;
    lastKnownScrollY = currentScrollY;

    if (!isDownward) {
      return;
    }

    // Require genuine manual scroll intent (active scrollbar drag OR recent wheel/touch/scroll key)
    const hasManualIntent =
      isScrollbarDragging ||
      now - lastManualScrollIntentAt <= MANUAL_SCROLL_INTENT_WINDOW_MS;
    if (!hasManualIntent) {
      return;
    }

    // Keep intent alive throughout continuous manual scrollbar dragging
    if (isScrollbarDragging) {
      lastManualScrollIntentAt = now;
    }

    // Update session activity timestamp on genuine manual scroll
    ensureActiveSession(now, true);

    const metrics = getBrochureScrollMetrics(currentScrollY);
    if (!metrics || metrics.maxScrollable <= 0) {
      return;
    }

    // Prevent image loading, resize, or container layout shifts from falsely triggering events
    if (
      lastLayoutShiftAt !== null &&
      now - lastLayoutShiftAt < LAYOUT_SHIFT_SETTLE_MS
    ) {
      lastMeasuredContainerHeight = metrics.containerHeight;
      return;
    }

    if (
      lastMeasuredContainerHeight !== null &&
      Math.abs(metrics.containerHeight - lastMeasuredContainerHeight) > 4
    ) {
      lastMeasuredContainerHeight = metrics.containerHeight;
      lastLayoutShiftAt = now;
      return;
    }

    lastMeasuredContainerHeight = metrics.containerHeight;

    // Genuine manual downward threshold crossings based on absolute brochure-container depth
    // (accounting for all 11 images and their 5px spacing, never cumulative scroll distance).
    // Programmatic jumps, anchor navigation, automatic scrolling, and scroll restoration update
    // lastKnownScrollY without firing events, so small manual scrolls afterward cannot retroactively
    // qualify skipped thresholds.
    const previousScrolled = Math.max(
      0,
      Math.min(metrics.maxScrollable, previousScrollY - metrics.containerTop)
    );
    const currentScrolled = Math.max(
      0,
      Math.min(metrics.maxScrollable, currentScrollY - metrics.containerTop)
    );

    const previousPercent = (previousScrolled / metrics.maxScrollable) * 100;
    const currentPercent = (currentScrolled / metrics.maxScrollable) * 100;

    const crossed50Downward =
      previousPercent < SCROLL_THRESHOLD_50_PERCENT &&
      currentPercent >= SCROLL_THRESHOLD_50_PERCENT;
    const crossed99Downward =
      previousPercent < SCROLL_THRESHOLD_100_PERCENT &&
      currentPercent >= SCROLL_THRESHOLD_100_PERCENT;

    if (crossed50Downward) {
      fireCustomEventOnce('Florence_50Percent', {
        params: { scroll_depth_threshold: SCROLL_THRESHOLD_50_PERCENT },
        touchActivity: true,
        synchronous: true,
      });
    }

    if (crossed99Downward) {
      fireCustomEventOnce('Florence_100Percent', {
        params: { scroll_depth_threshold: SCROLL_THRESHOLD_100_PERCENT },
        requiresEvent: 'Florence_50Percent',
        touchActivity: true,
        synchronous: true,
      });
    }
  }

  /* ------------------------------------------------------------------------ */
  /* Initialization & Lifecycle                                               */
  /* ------------------------------------------------------------------------ */

  function initMetaPixelTracking(): () => void {
    if (typeof window === 'undefined') {
      return () => {};
    }

    // Expose read-only inspection / consent API even when disabled
    window.florenceTracking = {
      isAuthorized: checkAuthorized,
      setConsent: setTrackingConsent,
      hasConsent: hasTrackingConsent,
      getSessionSnapshot: () => (checkAuthorized() ? readLatestState() : null),
    };

    // STRICT PRODUCTION AUTHORIZATION GATE:
    // On unauthorized hostnames or when VITE_META_TRACKING_ENABLED !== 'true',
    // attach ZERO listeners, create ZERO sessions, touch ZERO storage, fire ZERO events.
    if (!checkAuthorized()) {
      return () => {};
    }

    if (isInitialized && cleanupListeners) {
      return cleanupListeners;
    }

    isInitialized = true;
    initializedAt = Date.now();
    lastKnownScrollY = window.scrollY;
    lastLayoutShiftAt = null;
    const initialMetrics = getBrochureScrollMetrics(lastKnownScrollY);
    lastMeasuredContainerHeight = initialMetrics?.containerHeight ?? null;

    const brochureContainer = getBrochureContainerElement();
    if (brochureContainer && typeof ResizeObserver !== 'undefined') {
      try {
        brochureResizeObserver = new ResizeObserver((entries) => {
          for (const entry of entries) {
            const nextHeight =
              entry.contentRect?.height ??
              brochureContainer.getBoundingClientRect().height;
            if (
              lastMeasuredContainerHeight !== null &&
              Math.abs(nextHeight - lastMeasuredContainerHeight) > 4
            ) {
              lastLayoutShiftAt = Date.now();
              lastKnownScrollY = window.scrollY;
            }
            if (Number.isFinite(nextHeight) && nextHeight > 0) {
              lastMeasuredContainerHeight = nextHeight;
            }
          }
        });
        brochureResizeObserver.observe(brochureContainer);
      } catch {
        brochureResizeObserver = null;
      }
    }

    // Cross-tab BroadcastChannel (isolated to v2 schema)
    if (typeof BroadcastChannel !== 'undefined') {
      try {
        broadcastChannel = new BroadcastChannel(BROADCAST_CHANNEL_NAME);
        broadcastChannel.addEventListener(
          'message',
          (event: MessageEvent<BroadcastMessage>) => {
            const msg = event.data;
            if (!msg) return;
            if (msg.type === 'STATE_SYNC') {
              if (msg.state?.schemaVersion !== SESSION_SCHEMA_VERSION) {
                return;
              }
              mergeExternalState(msg.state);
            } else if (msg.type === 'EVENT_FIRED') {
              if (
                msg.schemaVersion !== SESSION_SCHEMA_VERSION ||
                !VALID_FLORENCE_EVENT_NAMES.has(msg.eventName)
              ) {
                return;
              }
              firedInMemory.add(`${msg.sessionId}:${msg.eventName}`);
              const current = readLatestState();
              if (current && current.sessionId === msg.sessionId) {
                memoryState = {
                  ...current,
                  events: {
                    ...current.events,
                    [msg.eventName]: msg.record,
                  },
                };
              }
            }
          }
        );
      } catch {
        broadcastChannel = null;
      }
    }

    // Cross-tab storage event listener
    const handleStorage = (event: StorageEvent) => {
      if (event.key !== SESSION_STORAGE_KEY || !event.newValue) {
        return;
      }
      const incoming = parseSessionState(event.newValue);
      if (incoming) {
        mergeExternalState(incoming);
      }
    };

    // Genuine user interaction listeners (never extend session via timers/animations)
    const handleClick = (event: MouseEvent) => {
      const target = event.target instanceof Element ? event.target : null;
      const anchor = target?.closest('a[href^="#"]');
      if (anchor) {
        beginProgrammaticScroll();
      }
      recordGenuineActivity();
    };

    const handlePointerDown = (event: PointerEvent) => {
      const docWidth = document.documentElement.clientWidth;
      if (event.clientX >= docWidth - 4 && docWidth > 0) {
        isScrollbarDragging = true;
        markManualScrollIntent();
        return;
      }
      recordGenuineActivity();
    };

    const handlePointerRelease = () => {
      if (isScrollbarDragging) {
        isScrollbarDragging = false;
        lastManualScrollIntentAt = Date.now();
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        isScrollbarDragging = false;
      }
    };

    const handleWheel = (event: WheelEvent) => {
      if (event.deltaY > 0) {
        markManualScrollIntent();
      } else if (event.deltaY < 0) {
        cancelProgrammaticScrollByUser();
        recordGenuineActivity();
      }
    };

    const handleTouchStart = (event: TouchEvent) => {
      if (event.touches.length > 0) {
        lastTouchClientY = event.touches[0].clientY;
      }
      recordGenuineActivity();
    };

    const handleTouchMove = (event: TouchEvent) => {
      if (event.touches.length === 0 || lastTouchClientY === null) {
        return;
      }
      const currentY = event.touches[0].clientY;
      const delta = lastTouchClientY - currentY; // Positive = finger dragged up = scroll down
      lastTouchClientY = currentY;
      if (delta > 2) {
        markManualScrollIntent();
      } else if (delta < -2) {
        cancelProgrammaticScrollByUser();
        recordGenuineActivity();
      }
    };

    const handleTouchEnd = () => {
      lastTouchClientY = null;
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      const scrollDownKeys = new Set(['ArrowDown', 'PageDown', 'End']);
      const isSpaceDown = event.key === ' ' && !event.shiftKey;
      if (scrollDownKeys.has(event.key) || isSpaceDown) {
        markManualScrollIntent();
        return;
      }
      if (event.key === 'ArrowUp' || event.key === 'PageUp' || event.key === 'Home') {
        cancelProgrammaticScrollByUser();
      }
      recordGenuineActivity();
    };

    const handleScroll = () => {
      if (scrollRafPending) {
        return;
      }
      scrollRafPending = true;
      window.requestAnimationFrame(() => {
        scrollRafPending = false;
        evaluateManualScrollDepth();
      });
    };

    const handleHashOrPopState = () => {
      beginProgrammaticScroll();
    };

    const handleScrollEnd = () => {
      if (isProgrammaticScrollActive) {
        isProgrammaticScrollActive = false;
        lastKnownScrollY = window.scrollY;
        if (programmaticScrollSettleTimer !== null) {
          window.clearTimeout(programmaticScrollSettleTimer);
          programmaticScrollSettleTimer = null;
        }
      }
    };

    // Safely reconcile and persist activity timestamp on page hide without overwriting newer sessions
    const handlePageHide = () => {
      isScrollbarDragging = false;
      const current = memoryState;
      if (!current || !checkAuthorized()) {
        return;
      }
      const now = Date.now();
      tryRunWithExclusiveSyncLock(() => {
        const stored = parseSessionState(safeReadStorage(SESSION_STORAGE_KEY));
        const { state: reconciled, shouldPersist } = reconcileTwoStates(
          current,
          stored,
          now
        );
        memoryState = reconciled;
        if (shouldPersist) {
          safeWriteStorage(SESSION_STORAGE_KEY, JSON.stringify(reconciled));
        }
      }, 0);
    };

    window.addEventListener('storage', handleStorage);
    window.addEventListener('click', handleClick, { passive: true });
    window.addEventListener('pointerdown', handlePointerDown, { passive: true });
    window.addEventListener('pointerup', handlePointerRelease, { passive: true });
    window.addEventListener('pointercancel', handlePointerRelease, { passive: true });
    window.addEventListener('blur', handlePointerRelease, { passive: true });
    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('wheel', handleWheel, { passive: true });
    window.addEventListener('touchstart', handleTouchStart, { passive: true });
    window.addEventListener('touchmove', handleTouchMove, { passive: true });
    window.addEventListener('touchend', handleTouchEnd, { passive: true });
    window.addEventListener('keydown', handleKeyDown, { passive: true });
    window.addEventListener('scroll', handleScroll, { passive: true });
    window.addEventListener('scrollend', handleScrollEnd, { passive: true });
    window.addEventListener('hashchange', handleHashOrPopState, { passive: true });
    window.addEventListener('popstate', handleHashOrPopState, { passive: true });
    window.addEventListener('pagehide', handlePageHide);

    // Establish / resume session and fire Florence_PageView once per session
    fireCustomEventOnce('Florence_PageView', {
      params: { project: 'Azizi Florence, Sharjah' },
      touchActivity: true,
      synchronous: false,
    });

    cleanupListeners = () => {
      window.removeEventListener('storage', handleStorage);
      window.removeEventListener('click', handleClick);
      window.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('pointerup', handlePointerRelease);
      window.removeEventListener('pointercancel', handlePointerRelease);
      window.removeEventListener('blur', handlePointerRelease);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('wheel', handleWheel);
      window.removeEventListener('touchstart', handleTouchStart);
      window.removeEventListener('touchmove', handleTouchMove);
      window.removeEventListener('touchend', handleTouchEnd);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('scroll', handleScroll);
      window.removeEventListener('scrollend', handleScrollEnd);
      window.removeEventListener('hashchange', handleHashOrPopState);
      window.removeEventListener('popstate', handleHashOrPopState);
      window.removeEventListener('pagehide', handlePageHide);
      isScrollbarDragging = false;
      for (const timerId of pendingRetryTimers) {
        window.clearTimeout(timerId);
      }
      pendingRetryTimers.clear();
      if (programmaticScrollSettleTimer !== null) {
        window.clearTimeout(programmaticScrollSettleTimer);
        programmaticScrollSettleTimer = null;
      }
      if (brochureResizeObserver) {
        brochureResizeObserver.disconnect();
        brochureResizeObserver = null;
      }
      lastMeasuredContainerHeight = null;
      lastLayoutShiftAt = null;
      if (broadcastChannel) {
        broadcastChannel.close();
        broadcastChannel = null;
      }
      isInitialized = false;
      cleanupListeners = null;
    };

    return cleanupListeners;
  }

  return {
    isTrackingAuthorized: checkAuthorized,
    hasTrackingConsent,
    setTrackingConsent,
    initMetaPixelTracking,
    trackViewPlan,
    trackWhatsAppInterest,
    trackRegistered,
    beginProgrammaticScroll,
  };
}

/* -------------------------------------------------------------------------- */
/* Default Production Singleton Exports                                       */
/* -------------------------------------------------------------------------- */

const defaultTracker = createMetaPixelTracker(getDefaultAuthorizationInput);

export const hasTrackingConsent = (): boolean =>
  defaultTracker.hasTrackingConsent();
export const setTrackingConsent = (granted: boolean): void =>
  defaultTracker.setTrackingConsent(granted);
export const initMetaPixelTracking = (): (() => void) =>
  defaultTracker.initMetaPixelTracking();
export const trackViewPlan = (): void => defaultTracker.trackViewPlan();
export const trackWhatsAppInterest = (): void =>
  defaultTracker.trackWhatsAppInterest();
export const trackRegistered = (apartmentPreference: string): void =>
  defaultTracker.trackRegistered(apartmentPreference);
export const beginProgrammaticScroll = (): void =>
  defaultTracker.beginProgrammaticScroll();
