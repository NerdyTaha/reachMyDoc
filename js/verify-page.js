import { CLINIC_NAME, CLINIC_CONFIG } from "../config.js";
import {
  verifyBookingToken,
  formatCurrency,
  formatReadableDate,
  formatTimestamp,
} from "./verification.js";

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function getHomeHref() {
  return window.location.protocol === "file:" ? "../index.html" : "/";
}

function initVerifyPage() {
  const homeHref = getHomeHref();
  document.getElementById("verify-home-link")?.setAttribute("href", homeHref);
  document.getElementById("verify-back-btn")?.setAttribute("href", homeHref);

  const params = new URLSearchParams(window.location.search);
  const token = params.get("token");
  const result = verifyBookingToken(token);

  const activeClinicName = result.valid
    ? result.payload.clinicName || CLINIC_NAME
    : CLINIC_NAME;

  document.title = result.valid
    ? `Payment Verified — ${activeClinicName}`
    : `Invalid Receipt — ${activeClinicName}`;

  document.querySelectorAll("[data-clinic-name]").forEach((el) => {
    el.textContent = activeClinicName;
  });

  const root = document.getElementById("verify-root");
  if (!root) return;

  if (result.valid) {
    const p = result.payload;
    root.innerHTML = `
      <article class="pass-card">
        <div class="pass-banner verified">
          <div class="pass-seal" aria-hidden="true">
            <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
              <path d="M20 6 9 17l-5-5" />
            </svg>
          </div>
          <h1>Payment Verified</h1>
          <p>Confirmed Appointment Pass &middot; ${escapeHtml(activeClinicName)}</p>
        </div>

        <div class="pass-details">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:20px;flex-wrap:wrap;">
            <span class="badge badge-emerald">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
                <path d="M20 6 9 17l-5-5" />
              </svg>
              STATUS: PAID
            </span>
            <span class="txn-box">${escapeHtml(p.txnId)}</span>
          </div>

          <div class="pass-grid">
            <div class="receipt-item">
              <span class="receipt-key">Patient Name</span>
              <span class="receipt-val">${escapeHtml(p.patientName)}</span>
            </div>

            <div class="receipt-item">
              <span class="receipt-key">Email Address</span>
              <span class="receipt-val">${escapeHtml(p.email)}</span>
            </div>

            <div class="receipt-item full">
              <span class="receipt-key">Treatment / Booking Option</span>
              <span class="receipt-val">${escapeHtml(p.treatment)}</span>
            </div>

            <div class="receipt-item">
              <span class="receipt-key">Appointment Date</span>
              <span class="receipt-val tabular">${escapeHtml(formatReadableDate(p.date))}</span>
            </div>

            <div class="receipt-item">
              <span class="receipt-key">Time Slot</span>
              <span class="receipt-val tabular">${escapeHtml(p.slot)}</span>
            </div>

            <div class="receipt-item">
              <span class="receipt-key">Amount Paid</span>
              <span class="receipt-val tabular" style="color:var(--brand-700);font-size:1.15rem;font-weight:800;">
                ${escapeHtml(formatCurrency(p.amount))}
              </span>
            </div>

            <div class="receipt-item">
              <span class="receipt-key">Verified Payment Time</span>
              <span class="receipt-val tabular">${escapeHtml(formatTimestamp(p.paidAt))}</span>
            </div>

            <div class="receipt-item full">
              <span class="receipt-key">Clinic &amp; Specialist</span>
              <span class="receipt-val">
                ${escapeHtml(activeClinicName)} &mdash; ${escapeHtml(CLINIC_CONFIG.doctorName)}
              </span>
            </div>
          </div>

          <div class="pass-footer no-print">
            <span style="font-size:0.8rem;color:var(--ink-muted);">
              Show this digital pass at the clinic reception desk.
            </span>
            <div style="display:flex;gap:10px;flex-wrap:wrap;">
              <button type="button" class="btn btn-secondary btn-sm" id="print-pass-btn">
                Print / Save Pass
              </button>
              <a href="${escapeHtml(homeHref)}" class="btn btn-primary btn-sm">
                Book Another Slot
              </a>
            </div>
          </div>
        </div>
      </article>
    `;

    document.getElementById("print-pass-btn")?.addEventListener("click", () => {
      window.print();
    });
  } else {
    root.innerHTML = `
      <article class="pass-card">
        <div class="pass-banner invalid">
          <div class="pass-seal" aria-hidden="true">
            <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
              <circle cx="12" cy="12" r="10" />
              <path d="m15 9-6 6M9 9l6 6" />
            </svg>
          </div>
          <h1>Invalid or Unverified Receipt</h1>
          <p>We could not verify this booking pass.</p>
        </div>

        <div class="pass-details">
          <div class="info-banner red" style="margin-bottom:20px;">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <circle cx="12" cy="12" r="10" />
              <path d="M12 8v4M12 16h.01" />
            </svg>
            <div>
              <strong>Verification Failed:</strong> ${escapeHtml(result.reason)}
            </div>
          </div>

          <p style="margin:0 0 22px;color:var(--ink-secondary);font-size:0.93rem;">
            Please check that you opened the complete verification link from your confirmation email
            or scanned the full QR code issued by <strong>${escapeHtml(activeClinicName)}</strong>.
          </p>

          <div class="pass-footer">
            <a href="${escapeHtml(homeHref)}" class="btn btn-primary">
              Return to ${escapeHtml(activeClinicName)}
            </a>
          </div>
        </div>
      </article>
    `;
  }
}

initVerifyPage();
