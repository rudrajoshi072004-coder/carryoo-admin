import * as Sentry from "@sentry/react";

const REDACTED = "[redacted]";

const SENSITIVE_PARTS = [
  "password",
  "token",
  "otp",
  "authorization",
  "cookie",
  "pan",
  "aadhaar",
  "aadhar",
  "bank",
  "account",
  "ifsc",
  "gstin",
  "secret",
  "refresh",
  "address",
  "pickup",
  "drop",
  "latitude",
  "longitude",
];

const EXACT_KEYS = new Set(["lat", "lng", "location"]);

const reported = new Set<string>();
let active = false;

function keySensitive(key: string): boolean {
  const lowered = key.toLowerCase().split("-").join("_");
  if (EXACT_KEYS.has(lowered)) return true;
  return SENSITIVE_PARTS.some((part) => lowered.includes(part));
}

export function scrubAdminTelemetry(value: unknown, key?: string): unknown {
  if (key && keySensitive(key)) return REDACTED;
  if (Array.isArray(value)) return value.map((item) => scrubAdminTelemetry(item));
  if (value && typeof value === "object") {
    const output: Record<string, unknown> = {};
    for (const [itemKey, itemValue] of Object.entries(value)) {
      output[itemKey] = scrubAdminTelemetry(itemValue, itemKey);
    }
    return output;
  }
  if (typeof value === "string") {
    const lowered = value.toLowerCase();
    if (lowered.includes("bearer ") || value.includes("eyJ") || value.includes("X-Amz-") || /otp[=:]\s*\d{4,8}/i.test(value)) {
      return REDACTED;
    }
  }
  return value;
}

export function shouldReportHttpStatus(status: number | undefined): boolean {
  if (status == null) return true;
  return status >= 500;
}

export function initAdminMonitoring(): void {
  if (active) return;
  const dsn = String(import.meta.env.VITE_SENTRY_DSN ?? "").trim();
  if (!dsn) return;
  const environment = String(import.meta.env.VITE_SENTRY_ENVIRONMENT ?? "").trim() || "local";
  const release = String(import.meta.env.VITE_SENTRY_RELEASE ?? "").trim() || undefined;
  try {
    Sentry.init({
      dsn,
      environment,
      release,
      sendDefaultPii: false,
      tracesSampleRate: 0,
      beforeSend(event) {
        return scrubAdminTelemetry(event) as typeof event;
      },
    });
    active = true;
  } catch {
    active = false;
  }
}

export function reportAdminException(error: unknown, source: string): void {
  const name = error instanceof Error ? error.name : "Error";
  const fingerprint = `${source}:${name}`;
  if (reported.has(fingerprint)) return;
  reported.add(fingerprint);
  if (!active) return;
  try {
    Sentry.withScope((scope) => {
      scope.setTag('source', source)
      scope.setFingerprint([fingerprint])
      Sentry.captureException(error)
    })
  } catch {
    active = false;
  }
}
