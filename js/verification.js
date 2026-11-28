import { CLINIC_NAME, CLINIC_CONFIG } from "../config.js";

/**
 * Encodes a UTF-8 string into URL-safe Base64URL (RFC 4648 §5, no padding).
 * Safe for Unicode characters such as ₹, em/en dashes, and international names.
 *
 * @param {string} str
 * @returns {string}
 */
export function encodeBase64Url(str) {
  const bytes = new TextEncoder().encode(str);
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

/**
 * Decodes a Base64URL string back into a UTF-8 string.
 * Throws an Error if the token contains invalid characters or invalid UTF-8/Base64.
 *
 * @param {string} token
 * @returns {string}
 */
export function decodeBase64Url(token) {
  if (typeof token !== "string" || token.trim().length === 0) {
    throw new Error("Empty verification token.");
  }
  // Strictly validate Base64URL alphabet
  if (!/^[A-Za-z0-9_-]+$/.test(token)) {
    throw new Error("Token contains invalid Base64URL characters.");
  }

  let base64 = token.replace(/-/g, "+").replace(/_/g, "/");
  const pad = base64.length % 4;
  if (pad === 1) {
    throw new Error("Malformed Base64URL token length.");
  }
  if (pad > 0) {
    base64 += "=".repeat(4 - pad);
  }

  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }

  return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
}

/**
 * Packages finalized booking & payment data into a compact verification token.
 *
 * @param {object} booking
 * @returns {string} Base64URL-encoded JSON payload
 */
export function createVerificationToken(booking) {
  const payload = {
    txnId: booking.txnId,
    clinicName: booking.clinicName || CLINIC_NAME,
    patientName: booking.patientName,
    email: booking.email,
    treatment: booking.treatment,
    date: booking.date,
    slot: booking.slot,
    amount: Number(booking.amount),
    status: booking.status || "PAID",
    paidAt: booking.paidAt,
  };

  return encodeBase64Url(JSON.stringify(payload));
}

/**
 * Decodes and validates a verification token from `/verify?token=...`.
 *
 * @param {string | null} token
 * @returns {{ valid: true, payload: object } | { valid: false, reason: string }}
 */
export function verifyBookingToken(token) {
  if (!token || typeof token !== "string" || token.trim() === "") {
    return {
      valid: false,
      reason: "No verification token was provided in the link.",
    };
  }

  let parsed;
  try {
    const json = decodeBase64Url(token.trim());
    parsed = JSON.parse(json);
  } catch {
    return {
      valid: false,
      reason: "The receipt token is malformed, incomplete, or has been tampered with.",
    };
  }

  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return {
      valid: false,
      reason: "Receipt payload structure is invalid.",
    };
  }

  const requiredStrings = [
    "txnId",
    "patientName",
    "email",
    "treatment",
    "date",
    "slot",
    "paidAt",
  ];

  for (const field of requiredStrings) {
    if (typeof parsed[field] !== "string" || parsed[field].trim().length === 0) {
      return {
        valid: false,
        reason: `Receipt is missing required field: ${field}.`,
      };
    }
  }

  if (parsed.status !== "PAID") {
    return {
      valid: false,
      reason: "Payment status is not marked as PAID.",
    };
  }

  if (typeof parsed.amount !== "number" || !Number.isFinite(parsed.amount) || parsed.amount <= 0) {
    return {
      valid: false,
      reason: "Payment amount in the receipt is invalid.",
    };
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(parsed.date)) {
    return {
      valid: false,
      reason: "Appointment date format in the receipt is invalid.",
    };
  }

  const paidTimestamp = Date.parse(parsed.paidAt);
  if (Number.isNaN(paidTimestamp)) {
    return {
      valid: false,
      reason: "Payment timestamp in the receipt is invalid.",
    };
  }

  return {
    valid: true,
    payload: {
      ...parsed,
      clinicName:
        typeof parsed.clinicName === "string" && parsed.clinicName.trim()
          ? parsed.clinicName
          : CLINIC_NAME,
    },
  };
}

/**
 * Builds the verification URL: `<origin>/verify?token=<base64url_payload>`
 * Falls back cleanly to a relative `verify/index.html?token=...` path if opened via file://.
 *
 * @param {string} token
 * @returns {string}
 */
export function buildVerifyUrl(token) {
  const encodedToken = encodeURIComponent(token);
  if (
    typeof window !== "undefined" &&
    window.location.origin &&
    window.location.origin !== "null" &&
    window.location.protocol.startsWith("http")
  ) {
    return `${window.location.origin}/verify?token=${encodedToken}`;
  }
  return `verify/index.html?token=${encodedToken}`;
}

/**
 * Generates a scannable QR code image URL pointing to the verification link.
 *
 * @param {string} verifyUrl
 * @param {number} [size=180]
 * @returns {string}
 */
export function buildQrCodeUrl(verifyUrl, size = 180) {
  return `https://api.qrserver.com/v1/create-qr-code/?size=${size}x${size}&margin=8&data=${encodeURIComponent(
    verifyUrl
  )}`;
}

/**
 * Generates a realistic unique transaction ID such as `TXN-2026-8492A`.
 *
 * @returns {string}
 */
export function generateTransactionId() {
  const year = new Date().getFullYear();
  const digits = String(Math.floor(1000 + Math.random() * 9000));
  const letters = "ABCDEFGHJKLMNPQRSTUVWXYZ";
  const suffix = letters[Math.floor(Math.random() * letters.length)];
  return `TXN-${year}-${digits}${suffix}`;
}

/**
 * Formats an amount in INR (e.g., `₹1,000`).
 *
 * @param {number} amount
 * @returns {string}
 */
export function formatCurrency(amount) {
  const num = Number(amount) || 0;
  return `${CLINIC_CONFIG.currencySymbol}${num.toLocaleString("en-IN")}`;
}

/**
 * Formats an ISO YYYY-MM-DD date string into a readable local date (e.g., `Sun, 22 Nov 2026`).
 *
 * @param {string} isoDate
 * @returns {string}
 */
export function formatReadableDate(isoDate) {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return isoDate || "";
  const [y, m, d] = isoDate.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

/**
 * Formats an ISO timestamp string into readable local date + time.
 *
 * @param {string} isoTimestamp
 * @returns {string}
 */
export function formatTimestamp(isoTimestamp) {
  const dt = new Date(isoTimestamp);
  if (Number.isNaN(dt.getTime())) return isoTimestamp || "";
  return dt.toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });
}
