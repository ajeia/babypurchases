import { useEffect, useRef } from 'react';

interface BackStackEntry {
  id: symbol;
  onBack: () => void;
}

const backStack: BackStackEntry[] = [];
let initialized = false;
let historyDepth = 0;
let pendingTrim = 0;
let syncScheduled = false;

function isAndroidWebView(): boolean {
  return typeof window !== 'undefined' && Boolean((window as unknown as { AndroidBridge?: unknown }).AndroidBridge);
}

function triggerHistoryTrim() {
  if (pendingTrim <= 0 || typeof window === 'undefined') return;
  try {
    window.history.back();
  } catch {
    pendingTrim = 0;
  }
}

function syncBrowserHistory() {
  syncScheduled = false;
  if (typeof window === 'undefined' || isAndroidWebView()) return;

  const targetDepth = backStack.length;
  if (targetDepth > historyDepth) {
    const delta = targetDepth - historyDepth;
    for (let i = 0; i < delta; i += 1) {
      try {
        window.history.pushState({ __malishBackLayer: historyDepth + i + 1 }, '');
      } catch {
        break;
      }
    }
    historyDepth = targetDepth;
  } else if (targetDepth < historyDepth) {
    const delta = historyDepth - targetDepth;
    historyDepth = targetDepth;
    pendingTrim += delta;
    triggerHistoryTrim();
  }
}

function scheduleHistorySync() {
  if (syncScheduled || typeof window === 'undefined' || isAndroidWebView()) return;
  syncScheduled = true;
  queueMicrotask(syncBrowserHistory);
}

export function handleTopBackLayer(): boolean {
  if (backStack.length === 0) return false;
  const top = backStack.pop();
  if (!top) return false;
  top.onBack();
  return true;
}

function ensureBackListeners() {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;

  const win = window as unknown as {
    __handleAndroidBack?: () => boolean;
  };

  win.__handleAndroidBack = () => {
    return handleTopBackLayer();
  };

  window.addEventListener('popstate', () => {
    if (isAndroidWebView()) return;

    if (pendingTrim > 0) {
      pendingTrim -= 1;
      if (pendingTrim > 0) {
        triggerHistoryTrim();
      }
      return;
    }

    historyDepth = Math.max(0, historyDepth - 1);
    handleTopBackLayer();
  });
}

/**
 * Registers an active modal, sheet, or sub-view onto the LIFO back-navigation stack.
 * Works seamlessly with both Android WebView (`window.__handleAndroidBack`)
 * and mobile browsers / PWAs (`history.pushState` + `popstate`).
 */
export function useBackLayer(active: boolean, onBack: () => void) {
  const onBackRef = useRef(onBack);
  onBackRef.current = onBack;

  useEffect(() => {
    ensureBackListeners();
  }, []);

  useEffect(() => {
    if (!active) return;
    ensureBackListeners();

    const id = Symbol('backLayer');
    backStack.push({
      id,
      onBack: () => onBackRef.current(),
    });
    scheduleHistorySync();

    return () => {
      const idx = backStack.findIndex((entry) => entry.id === id);
      if (idx !== -1) {
        backStack.splice(idx, 1);
        scheduleHistorySync();
      }
    };
  }, [active]);
}
