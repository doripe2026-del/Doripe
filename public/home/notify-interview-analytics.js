import { startInterview } from './notify-interview-api.js';

const LEGACY_QUEUE_KEY = 'doripe_interview_event_queue_v1';
const EVENT_KEY_PREFIX = 'doripe_interview_event_v1:';
const SESSION_KEY = 'doripe_interview_session_id';
const CONSENT_KEY = 'doripe_interview_consent_v1';
const MAX_QUEUED_EVENTS = 80;
const MAX_EVENT_AGE_MS = 24 * 60 * 60 * 1000;
const RETRY_BASE_MS = 200;
const RETRY_MAX_MS = 4_000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const QUESTION_KEY = /^q(0[1-9]|1[0-3])$/;
const PROFILE_KEYS = new Set(['gender', 'ageBand', 'relationshipStatus', 'activityRegion']);
const RESUME_KEYS = new Set(['consent', 'profile', ...PROFILE_KEYS, 'contact', 'complete']);

let initializationPromise = null;
let flushPromise = null;
let retryTimer = null;
let retryTimerDueAt = Number.POSITIVE_INFINITY;
let lastOccurredAtMs = 0;
const retryAttempts = new Map();
const retryAfter = new Map();

export function sessionId({ create = false } = {}) {
  let value = localStorage.getItem(SESSION_KEY);
  if (!value && create) {
    value = crypto.randomUUID();
    localStorage.setItem(SESSION_KEY, value);
  }
  return value && UUID.test(value) ? value : null;
}

export function hasInterviewConsent() {
  const value = sessionId();
  return Boolean(value && localStorage.getItem(CONSENT_KEY) === value);
}

export function markInterviewConsent(value) {
  if (value && value === sessionId()) localStorage.setItem(CONSENT_KEY, value);
}

function isApprovedPosition(name, stepKey, elementKey) {
  if (name === 'landing_view') return stepKey === 'landing' && elementKey === 'page_view';
  if (name === 'interview_cta_click') return stepKey === 'landing' && ['header_cta', 'hero_cta', 'variety_cta'].includes(elementKey);
  if (name === 'consent_view') return stepKey === 'consent' && elementKey === 'consent_screen';
  if (name === 'consent_accept') return stepKey === 'consent' && elementKey === 'consent_accept';
  if (name === 'profile_view') return stepKey === 'profile' && elementKey === 'profile_screen';
  if (name === 'profile_select') return PROFILE_KEYS.has(stepKey) && elementKey === 'profile_option';
  if (name === 'question_view') return QUESTION_KEY.test(stepKey) && elementKey === 'question';
  if (name === 'answer_submit') return QUESTION_KEY.test(stepKey) && elementKey === 'answer_send';
  if (name === 'contact_view') return stepKey === 'contact' && elementKey === 'contact_screen';
  if (name === 'contact_submit') return stepKey === 'contact' && elementKey === 'contact_submit';
  if (name === 'interview_complete') return stepKey === 'complete' && elementKey === 'complete_screen';
  return name === 'resume' && (RESUME_KEYS.has(stepKey) || QUESTION_KEY.test(stepKey)) && elementKey === 'resume';
}

function isSemanticEvent(value, expectedSessionId) {
  if (!value || typeof value !== 'object') return false;
  if (Object.keys(value).sort().join(',') !== 'elementKey,eventId,name,occurredAt,sessionId,stepKey') return false;
  const occurredAt = Date.parse(value.occurredAt);
  return UUID.test(value.eventId)
    && value.sessionId === expectedSessionId
    && isApprovedPosition(value.name, value.stepKey, value.elementKey)
    && Number.isFinite(occurredAt)
    && occurredAt >= Date.now() - MAX_EVENT_AGE_MS;
}

function eventStorageKey(eventId) {
  return `${EVENT_KEY_PREFIX}${eventId}`;
}

function safeSet(key, value) {
  try { localStorage.setItem(key, value); } catch { /* Analytics cannot block the interview. */ }
}

function safeRemove(key) {
  try { localStorage.removeItem(key); } catch { /* Analytics cannot block the interview. */ }
}

function storageKeys() {
  const keys = [];
  try {
    for (let index = 0; index < localStorage.length; index += 1) {
      const key = localStorage.key(index);
      if (key) keys.push(key);
    }
  } catch {
    return [];
  }
  return keys;
}

function migrateLegacyQueue(expectedSessionId) {
  let legacy = [];
  try {
    const value = JSON.parse(localStorage.getItem(LEGACY_QUEUE_KEY) || '[]');
    if (Array.isArray(value)) legacy = value;
  } catch {
    legacy = [];
  }
  for (const event of legacy) {
    if (isSemanticEvent(event, expectedSessionId)) {
      const key = eventStorageKey(event.eventId);
      if (!localStorage.getItem(key)) safeSet(key, JSON.stringify(event));
    }
  }
  safeRemove(LEGACY_QUEUE_KEY);
}

function queuedEvents() {
  const expectedSessionId = sessionId();
  if (!expectedSessionId) return [];
  migrateLegacyQueue(expectedSessionId);
  const valid = [];
  for (const key of storageKeys().filter((value) => value.startsWith(EVENT_KEY_PREFIX))) {
    try {
      const event = JSON.parse(localStorage.getItem(key) || 'null');
      if (!isSemanticEvent(event, expectedSessionId) || key !== eventStorageKey(event.eventId)) {
        safeRemove(key);
        continue;
      }
      valid.push(event);
    } catch {
      safeRemove(key);
    }
  }
  valid.sort((left, right) => Date.parse(left.occurredAt) - Date.parse(right.occurredAt)
    || left.eventId.localeCompare(right.eventId));
  const excess = valid.slice(0, Math.max(0, valid.length - MAX_QUEUED_EVENTS));
  for (const event of excess) safeRemove(eventStorageKey(event.eventId));
  return valid.slice(excess.length);
}

function enqueueEvent(payload) {
  safeSet(eventStorageKey(payload.eventId), JSON.stringify(payload));
  queuedEvents();
}

function removeQueuedEvent(eventId) {
  safeRemove(eventStorageKey(eventId));
  retryAttempts.delete(eventId);
  retryAfter.delete(eventId);
}

function nextOccurredAt() {
  const occurredAtMs = Math.max(Date.now(), lastOccurredAtMs + 1);
  lastOccurredAtMs = occurredAtMs;
  return new Date(occurredAtMs).toISOString();
}

function scheduleFlush(delayMs) {
  const dueAt = Date.now() + delayMs;
  if (retryTimer && dueAt >= retryTimerDueAt) return;
  if (retryTimer) clearTimeout(retryTimer);
  retryTimerDueAt = dueAt;
  retryTimer = setTimeout(() => {
    retryTimer = null;
    retryTimerDueAt = Number.POSITIVE_INFINITY;
    flushQueuedEvents();
  }, delayMs);
}

function retryLater(eventId) {
  const attempts = (retryAttempts.get(eventId) ?? 0) + 1;
  retryAttempts.set(eventId, attempts);
  const delay = Math.min(RETRY_BASE_MS * (2 ** Math.min(attempts - 1, 8)), RETRY_MAX_MS);
  retryAfter.set(eventId, Date.now() + delay);
  scheduleFlush(delay);
}

async function flushQueuedEvents() {
  if (!hasInterviewConsent()) return null;
  if (flushPromise) return flushPromise;
  flushPromise = (async () => {
    const initialized = await initializeInterviewSession();
    if (!initialized) return null;

    while (true) {
      const payload = queuedEvents()[0];
      if (!payload) return initialized;
      const waitMs = (retryAfter.get(payload.eventId) ?? 0) - Date.now();
      if (waitMs > 0) {
        scheduleFlush(waitMs);
        return initialized;
      }
      try {
        const response = await fetch('/api/interview/events', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
          keepalive: true
        });
        if (response.ok || (response.status >= 400 && response.status < 500 && response.status !== 429)) {
          removeQueuedEvent(payload.eventId);
          continue;
        }
      } catch {
        // The same stable event ID remains queued for the bounded retry below.
      }
      retryLater(payload.eventId);
      return initialized;
    }
  })().finally(() => { flushPromise = null; });
  return flushPromise;
}

export function initializeInterviewSession({ create = false } = {}) {
  if (!create && !hasInterviewConsent()) return Promise.resolve(null);
  if (!initializationPromise) {
    const currentSessionId = sessionId({ create });
    if (!currentSessionId) return Promise.resolve(null);
    initializationPromise = startInterview({ sessionId: currentSessionId }).catch(() => null);
    initializationPromise.then((initialized) => {
      if (initialized) flushQueuedEvents();
    });
  }
  return initializationPromise;
}

export function recordInterviewEvent(name, stepKey, elementKey) {
  if (!hasInterviewConsent()) return null;
  const currentSessionId = sessionId();
  if (!currentSessionId) return null;
  const payload = {
    eventId: crypto.randomUUID(),
    sessionId: currentSessionId,
    name,
    stepKey,
    elementKey,
    occurredAt: nextOccurredAt()
  };
  if (!isSemanticEvent(payload, payload.sessionId)) return null;
  enqueueEvent(payload);
  initializeInterviewSession();
  return flushQueuedEvents();
}

if (typeof addEventListener === 'function') {
  addEventListener('storage', (event) => {
    if (event.key?.startsWith(EVENT_KEY_PREFIX) || event.key === LEGACY_QUEUE_KEY) flushQueuedEvents();
  });
  addEventListener('online', () => flushQueuedEvents());
}
