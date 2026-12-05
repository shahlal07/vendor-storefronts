import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function cleanPath(value: unknown) {
  if (typeof value !== "string" || !value.startsWith("/")) return "/";
  const path = value.split("?")[0].split("#")[0].slice(0, 512);
  return path.split("/").map((segment) => {
    if (segment.length > 48 || /^\d{5,}$/.test(segment) || /^[a-z0-9_-]{24,}$/i.test(segment)) return "[redacted]";
    return segment;
  }).join("/");
}
function cleanReferrer(value: unknown) {
  if (typeof value !== "string" || value.length > 255) return null;
  return /^[a-z0-9.-]+$/i.test(value) ? value.toLowerCase() : null;
}

export async function POST(request: NextRequest) {
  const origin = request.headers.get("origin");
  const host = request.headers.get("host");
  if (origin && host) {
    try {
      if (new URL(origin).host !== host) return NextResponse.json({ error: "Origin not allowed" }, { status: 403 });
    } catch {
      return NextResponse.json({ error: "Invalid origin" }, { status: 400 });
    }
  }

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const visitorId = body.visitorId;
  const sessionId = body.sessionId;
  const event = body.event;
  if (typeof visitorId !== "string" || !UUID.test(visitorId) || typeof sessionId !== "string" || !UUID.test(sessionId)) {
    return NextResponse.json({ error: "Invalid visitor session" }, { status: 400 });
  }
  if (event !== "page_view" && event !== "heartbeat" && event !== "location_capture") return NextResponse.json({ error: "Unsupported event" }, { status: 400 });
  const isLocationCapture = event === "location_capture";
  const latitude = body.latitude;
  const longitude = body.longitude;
  const accuracyM = body.accuracyM;
  if (isLocationCapture && (
    typeof latitude !== "number" || !Number.isFinite(latitude) || latitude < -90 || latitude > 90 ||
    typeof longitude !== "number" || !Number.isFinite(longitude) || longitude < -180 || longitude > 180 ||
    typeof accuracyM !== "number" || !Number.isFinite(accuracyM) || accuracyM < 0 || accuracyM > 100000
  )) return NextResponse.json({ error: "Invalid location capture" }, { status: 400 });

  const preciseLatitude = isLocationCapture ? latitude as number : undefined;
  const preciseLongitude = isLocationCapture ? longitude as number : undefined;
  const preciseAccuracyM = isLocationCapture ? accuracyM as number : undefined;
  const now = new Date().toISOString();
  const headers = request.headers;
  const hostname = (host ?? "").toLowerCase().slice(0, 255);
  const rawCity = headers.get("x-vercel-ip-city");
  let city: string | null = null;
  if (rawCity) {
    try { city = decodeURIComponent(rawCity).slice(0, 100); } catch { city = null; }
  }
  const region = headers.get("x-vercel-ip-country-region");
  const country = headers.get("x-vercel-ip-country");
  const admin = createAdminClient();
  const session = {
    session_id: sessionId,
    visitor_id: visitorId,
    store_host: hostname,
    current_path: cleanPath(body.path),
    referrer_host: cleanReferrer(body.referrer),
    country_code: country?.slice(0, 2) ?? null,
    region_code: region?.slice(0, 16) ?? null,
    city,
    last_seen: now,
    ...(isLocationCapture ? {
      precise_latitude: preciseLatitude,
      precise_longitude: preciseLongitude,
      precise_accuracy_m: preciseAccuracyM,
      precise_location_captured_at: now,
    } : {}),
  };

  const { error: insertError } = await admin.from("visitor_sessions").upsert(
    { ...session, first_seen: now },
    { onConflict: "session_id", ignoreDuplicates: true },
  );
  if (insertError) return NextResponse.json({ error: "Could not record visit" }, { status: 503 });
  const { error: updateError } = await admin.from("visitor_sessions").update({
    current_path: session.current_path,
    last_seen: now,
    country_code: session.country_code,
    region_code: session.region_code,
    city: session.city,
    ...(isLocationCapture ? {
      precise_latitude: preciseLatitude,
      precise_longitude: preciseLongitude,
      precise_accuracy_m: preciseAccuracyM,
      precise_location_captured_at: now,
    } : {}),
  }).eq("session_id", sessionId);
  if (updateError) return NextResponse.json({ error: "Could not update visit" }, { status: 503 });

  if (event === "page_view") {
    const { error: eventError } = await admin.from("visitor_events").insert({
      session_id: sessionId,
      visitor_id: visitorId,
      store_host: hostname,
      event_name: "page_view",
      page_path: session.current_path,
      created_at: now,
    });
    if (eventError) return NextResponse.json({ error: "Could not record page view" }, { status: 503 });
  }
  return NextResponse.json({ ok: true }, { status: 202 });
}
