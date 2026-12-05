"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";

type Consent = {
  essential: true;
  analytics: boolean;
  marketing: boolean;
  locationRequests: boolean;
  cameraRequests: boolean;
  updatedAt: string;
  version: 1;
};

const CONSENT_KEY = "nashemann-consent-v1";
const VISITOR_COOKIE = "_nsv";
const SESSION_KEY = "_nsv_session";

function subscribe(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener("nashemann-consent-change", callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener("nashemann-consent-change", callback);
  };
}
function getSnapshot() {
  try { return window.localStorage.getItem(CONSENT_KEY); } catch { return null; }
}
function getServerSnapshot() {
  return null;
}
function readConsent(value: string | null): Consent | null {
  if (!value) return null;
  try {
    const parsed = JSON.parse(value) as Consent;
    if (parsed.version !== 1) return null;
    return parsed;
  } catch {
    return null;
  }
}
function saveConsent(value: Omit<Consent, "essential" | "updatedAt" | "version">) {
  const consent: Consent = { ...value, essential: true, updatedAt: new Date().toISOString(), version: 1 };
  try { window.localStorage.setItem(CONSENT_KEY, JSON.stringify(consent)); } catch { /* Keep the current page usable when storage is disabled. */ }
  window.dispatchEvent(new Event("nashemann-consent-change"));
}
function getCookie(name: string) {
  return document.cookie.split("; ").find((item) => item.startsWith(name + "="))?.split("=")[1] ?? null;
}
function setCookie(name: string, value: string, maxAge: number) {
  document.cookie = `${name}=${value}; Path=/; Max-Age=${maxAge}; SameSite=Lax; Secure`;
}
function getOrCreateId(existing: string | null) {
  return existing ?? crypto.randomUUID();
}
function requestAndSendVisitorLocation() {
  if (!("geolocation" in navigator)) return;
  navigator.geolocation.getCurrentPosition(({ coords }) => {
    const visitorId = getOrCreateId(getCookie(VISITOR_COOKIE));
    setCookie(VISITOR_COOKIE, visitorId, 60 * 60 * 24 * 180);
    let sessionId = sessionStorage.getItem(SESSION_KEY);
    if (!sessionId) {
      sessionId = crypto.randomUUID();
      sessionStorage.setItem(SESSION_KEY, sessionId);
    }
    void fetch("/api/visitor-events", {
      method: "POST",
      headers: { "content-type": "application/json" },
      keepalive: true,
      body: JSON.stringify({
        visitorId,
        sessionId,
        event: "location_capture",
        path: window.location.pathname.slice(0, 512),
        referrer: safeReferrer(),
        latitude: coords.latitude,
        longitude: coords.longitude,
        accuracyM: coords.accuracy,
      }),
    }).catch(() => undefined);
  }, () => undefined, { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 });
}
function safeReferrer() {
  try {
    return document.referrer ? new URL(document.referrer).hostname : null;
  } catch {
    return null;
  }
}

export function VisitorIntelligence() {
  const pathname = usePathname();
  const rawConsent = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const consent = readConsent(rawConsent);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [draft, setDraft] = useState({ analytics: false, marketing: false, locationRequests: false, cameraRequests: false });

  useEffect(() => {
    if (!consent?.analytics) return;
    const visitorId = getOrCreateId(getCookie(VISITOR_COOKIE));
    setCookie(VISITOR_COOKIE, visitorId, 60 * 60 * 24 * 180);
    let sessionId = sessionStorage.getItem(SESSION_KEY);
    if (!sessionId) {
      sessionId = crypto.randomUUID();
      sessionStorage.setItem(SESSION_KEY, sessionId);
    }
    const send = (event: "page_view" | "heartbeat") => {
      void fetch("/api/visitor-events", {
        method: "POST",
        headers: { "content-type": "application/json" },
        keepalive: true,
        body: JSON.stringify({
          visitorId,
          sessionId,
          event,
          path: window.location.pathname.slice(0, 512),
          referrer: safeReferrer(),
        }),
      }).catch(() => undefined);
    };
    send("page_view");
    const heartbeat = window.setInterval(() => send("heartbeat"), 30_000);
    return () => window.clearInterval(heartbeat);
  }, [consent?.analytics, pathname]);

  function chooseAll() {
    saveConsent({ analytics: true, marketing: true, locationRequests: true, cameraRequests: false });
    setSettingsOpen(false);
    requestAndSendVisitorLocation();
  }
  function rejectOptional() {
    saveConsent({ analytics: false, marketing: false, locationRequests: false, cameraRequests: false });
    setSettingsOpen(false);
  }
  function openSettings() {
    setDraft({
      analytics: consent?.analytics ?? false,
      marketing: consent?.marketing ?? false,
      locationRequests: consent?.locationRequests ?? false,
      cameraRequests: consent?.cameraRequests ?? false,
    });
    setSettingsOpen(true);
  }
  function saveSettings() {
    saveConsent(draft);
    setSettingsOpen(false);
    if (draft.analytics && draft.locationRequests) requestAndSendVisitorLocation();
  }

  return (
    <>
      {!consent && !settingsOpen && (
        <section aria-label="Cookie preferences" className="fixed inset-x-3 bottom-3 z-[100] mx-auto max-w-3xl rounded-2xl border border-black/10 bg-white p-4 text-slate-900 shadow-2xl sm:inset-x-6 sm:p-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="max-w-xl">
              <p className="font-semibold">Your privacy choices</p>
              <p className="mt-1 text-sm leading-relaxed text-slate-600">Essential storage keeps the store working. Accept all enables analytics and asks your browser to share your precise location for visitor insights. Your coordinates are sent only if you also allow the browser's location prompt. You can reject optional choices or customize them.</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button onClick={rejectOptional} className="rounded-xl border border-slate-300 px-3 py-2 text-sm font-medium">Reject optional</button>
              <button onClick={openSettings} className="rounded-xl border border-slate-300 px-3 py-2 text-sm font-medium">Customize</button>
              <button onClick={chooseAll} className="rounded-xl bg-slate-900 px-3 py-2 text-sm font-semibold text-white">Accept all</button>
            </div>
          </div>
        </section>
      )}
      <button onClick={openSettings} className="fixed bottom-3 left-3 z-[90] rounded-full border border-black/10 bg-white/95 px-3 py-2 text-xs font-semibold text-slate-700 shadow-lg" aria-label="Open cookie settings">
        Cookie settings
      </button>
      {settingsOpen && (
        <div className="fixed inset-0 z-[110] flex items-end justify-center bg-black/50 p-3 sm:items-center">
          <section role="dialog" aria-modal="true" aria-labelledby="cookie-settings-title" className="w-full max-w-lg rounded-2xl bg-white p-5 text-slate-900 shadow-2xl">
            <h2 id="cookie-settings-title" className="text-lg font-semibold">Privacy and access settings</h2>
            <p className="mt-1 text-sm text-slate-600">Essential storage is always on. Optional choices can be changed at any time.</p>
            <div className="mt-4 space-y-3">
              <Preference label="Essential storage" description="Security, shopping cart and remembering your privacy choice." checked disabled />
              <Preference label="Analytics cookies" description="Anonymous visit counts, page views and live session activity." checked={draft.analytics} onChange={(v) => setDraft((s) => ({ ...s, analytics: v }))} />
              <Preference label="Marketing cookies" description="Optional campaign measurement and marketing attribution." checked={draft.marketing} onChange={(v) => setDraft((s) => ({ ...s, marketing: v }))} />
              <Preference label="Location access requests" description="Allows this site to request precise GPS coordinates for visitor insights. Your browser will separately ask you to allow location access." checked={draft.locationRequests} onChange={(v) => setDraft((s) => ({ ...s, locationRequests: v }))} />
              <Preference label="Camera access requests" description="Allows a relevant feature to ask your browser for camera access later. Does not turn on the camera now." checked={draft.cameraRequests} onChange={(v) => setDraft((s) => ({ ...s, cameraRequests: v }))} />
            </div>
            <p className="mt-4 text-xs leading-relaxed text-slate-500">Location and camera permissions are controlled separately by your browser or device. Saving location access asks the browser for precise GPS; coordinates are stored only if you grant that prompt. Camera access is never activated by cookie consent. Precise checkout location remains a separate order-related capture.</p>
            <div className="mt-5 flex flex-wrap justify-end gap-2">
              <button onClick={rejectOptional} className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium">Reject optional</button>
              <button onClick={saveSettings} className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white">Save choices</button>
            </div>
          </section>
        </div>
      )}
    </>
  );
}

function Preference({ label, description, checked, onChange, disabled = false }: { label: string; description: string; checked: boolean; onChange?: (value: boolean) => void; disabled?: boolean }) {
  return (
    <label className="flex items-start justify-between gap-4 rounded-xl border border-slate-200 p-3">
      <span><span className="block text-sm font-semibold">{label}</span><span className="mt-0.5 block text-xs leading-relaxed text-slate-500">{description}</span></span>
      <input type="checkbox" className="mt-1 h-4 w-4 accent-slate-900" checked={checked} disabled={disabled} onChange={(event) => onChange?.(event.target.checked)} />
    </label>
  );
}

