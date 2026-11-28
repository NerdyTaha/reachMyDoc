import { CLINIC_NAME, CLINIC_CONFIG, TREATMENTS } from "../config.js";
import {
  createVerificationToken,
  buildVerifyUrl,
  buildQrCodeUrl,
  generateTransactionId,
  formatCurrency,
  formatReadableDate,
  formatTimestamp,
} from "./verification.js";
import {
  getRelativeIsoDate,
  getBookingsForDate,
  getBookingCountsByDate,
  getSlotsForDateAndDuration,
  saveSessionBooking,
  getSessionBookings,
  clearSessionBookings,
} from "./storage.js";
import { sendBookingReceiptEmail } from "./email.js";

/* ==========================================================================
   Application State (Client-Side Only)
   ========================================================================== */

const state = {
  view: "landing", // 'landing' | 'patient-auth' | 'patient-book' | 'patient-confirmed' | 'admin-auth' | 'admin-dashboard'
  patient: null,   // { name, email } — kept in client memory/session only
  adminSignedIn: false,

  bookingDraft: {
    treatmentId: TREATMENTS[0].id,
    date: getRelativeIsoDate(0),
    slot: null, // { startMinutes, endMinutes, label }
  },

  paymentTab: "UPI", // 'UPI' | 'Card'
  isProcessingPayment: false,

  lastConfirmation: null, // { booking, token, verifyUrl, qrCodeUrl, emailStatus }

  adminSelectedDate: getRelativeIsoDate(0),
  adminCalendarMonth: (() => {
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() };
  })(),
};

/* ==========================================================================
   Helpers
   ========================================================================== */

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function getSelectedTreatment() {
  return (
    TREATMENTS.find((t) => t.id === state.bookingDraft.treatmentId) ||
    TREATMENTS[0]
  );
}

function hydrateBranding() {
  document.title = `${CLINIC_NAME} — Online Slot Booking`;
  document.querySelectorAll("[data-clinic-name]").forEach((el) => {
    el.textContent = CLINIC_NAME;
  });
  const footerHours = document.getElementById("footer-hours");
  if (footerHours) {
    footerHours.textContent = CLINIC_CONFIG.clinicHoursLabel;
  }
  const modalSub = document.getElementById("payment-modal-subtitle");
  if (modalSub) {
    modalSub.textContent = `${CLINIC_NAME} • Simulated Payment Gateway`;
  }
}

function setView(viewName) {
  state.view = viewName;
  render();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

/* ==========================================================================
   Topbar Navigation Rendering
   ========================================================================== */

function renderTopbar() {
  const nav = document.getElementById("topbar-actions");
  if (!nav) return;

  if (state.view === "landing") {
    nav.innerHTML = `
      <button type="button" class="btn btn-ghost btn-sm" id="nav-admin-btn">
        Clinic Admin
      </button>
      <button type="button" class="btn btn-primary btn-sm" id="nav-patient-btn">
        Book a Slot
      </button>
    `;
    document.getElementById("nav-patient-btn")?.addEventListener("click", () => {
      setView(state.patient ? "patient-book" : "patient-auth");
    });
    document.getElementById("nav-admin-btn")?.addEventListener("click", () => {
      setView(state.adminSignedIn ? "admin-dashboard" : "admin-auth");
    });
    return;
  }

  if (state.view.startsWith("patient")) {
    const pill = state.patient
      ? `<span class="session-pill"><span class="session-dot"></span>${escapeHtml(state.patient.name)}</span>`
      : "";
    nav.innerHTML = `
      ${pill}
      <button type="button" class="btn btn-ghost btn-sm" id="nav-switch-admin">Admin View</button>
      ${
        state.patient
          ? `<button type="button" class="btn btn-secondary btn-sm" id="nav-patient-signout">Sign Out</button>`
          : `<button type="button" class="btn btn-secondary btn-sm" id="nav-home">Home</button>`
      }
    `;
    document.getElementById("nav-switch-admin")?.addEventListener("click", () => {
      setView(state.adminSignedIn ? "admin-dashboard" : "admin-auth");
    });
    document.getElementById("nav-patient-signout")?.addEventListener("click", () => {
      state.patient = null;
      state.bookingDraft.slot = null;
      setView("landing");
    });
    document.getElementById("nav-home")?.addEventListener("click", () => setView("landing"));
    return;
  }

  if (state.view.startsWith("admin")) {
    nav.innerHTML = `
      ${
        state.adminSignedIn
          ? `<span class="session-pill"><span class="session-dot"></span>Clinic Admin</span>`
          : ""
      }
      <button type="button" class="btn btn-ghost btn-sm" id="nav-switch-patient">Patient View</button>
      ${
        state.adminSignedIn
          ? `<button type="button" class="btn btn-secondary btn-sm" id="nav-admin-signout">Sign Out</button>`
          : `<button type="button" class="btn btn-secondary btn-sm" id="nav-home">Home</button>`
      }
    `;
    document.getElementById("nav-switch-patient")?.addEventListener("click", () => {
      setView(state.patient ? "patient-book" : "patient-auth");
    });
    document.getElementById("nav-admin-signout")?.addEventListener("click", () => {
      state.adminSignedIn = false;
      setView("landing");
    });
    document.getElementById("nav-home")?.addEventListener("click", () => setView("landing"));
  }
}

/* ==========================================================================
   View 1: Landing Page
   ========================================================================== */

function renderLanding(root) {
  const treatmentsHtml = TREATMENTS.map(
    (t) => `
      <div class="service-preview-item">
        <div>
          <span class="badge badge-brand" style="margin-bottom:8px;">Option ${t.optionNumber} &middot; ${t.durationMinutes} min</span>
          <h3 class="service-preview-title">${escapeHtml(t.name)}</h3>
        </div>
        <div class="service-preview-meta">
          <span class="price-tag tabular">${escapeHtml(formatCurrency(t.price))}</span>
          <span style="color:var(--ink-muted);font-weight:500;">${escapeHtml(t.durationMinutes)} mins slot</span>
        </div>
      </div>
    `
  ).join("");

  root.innerHTML = `
    <section class="hero-shell">
      <div class="hero-eyebrow">
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2">
          <path d="M22 12h-4l-3 9L9 3l-3 9H2" />
        </svg>
        Instant Online Appointment Booking
      </div>

      <h1 class="hero-title">Welcome to ${escapeHtml(CLINIC_NAME)}</h1>
      <p class="hero-subtitle">
        ${escapeHtml(CLINIC_CONFIG.tagline)} Choose your treatment, pick an available slot with
        <strong>${escapeHtml(CLINIC_CONFIG.doctorName)}</strong>, and receive an instant verified QR receipt.
      </p>

      <div class="clinic-meta-strip">
        <span class="clinic-meta-item">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
            <circle cx="12" cy="7" r="4" />
          </svg>
          <strong>${escapeHtml(CLINIC_CONFIG.doctorName)}</strong> (${escapeHtml(CLINIC_CONFIG.doctorCredentials)})
        </span>
        <span class="clinic-meta-item">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <circle cx="12" cy="12" r="10" />
            <path d="M12 6v6l4 2" />
          </svg>
          ${escapeHtml(CLINIC_CONFIG.clinicHoursLabel)}
        </span>
        <span class="clinic-meta-item">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
            <circle cx="12" cy="10" r="3" />
          </svg>
          ${escapeHtml(CLINIC_CONFIG.clinicAddress)}
        </span>
      </div>
    </section>

    <section class="role-grid" aria-label="Choose your role">
      <div class="role-card">
        <div class="role-icon patient" aria-hidden="true">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <rect x="3" y="4" width="18" height="18" rx="2" />
            <path d="M16 2v4M8 2v4M3 10h18M9 16l2 2 4-4" />
          </svg>
        </div>
        <h2>Sign in as Patient</h2>
        <p>
          Select your treatment option, reserve a 30-minute or 60-minute slot, complete quick checkout,
          and get a verified QR pass emailed to you.
        </p>
        <ul class="role-perks">
          <li>
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M20 6 9 17l-5-5"/></svg>
            No password required — quick Name &amp; Email check-in
          </li>
          <li>
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M20 6 9 17l-5-5"/></svg>
            Real-time slot availability &amp; instant QR receipt
          </li>
        </ul>
        <button type="button" class="btn btn-primary btn-lg btn-full" id="enter-patient-btn">
          Sign in as Patient
        </button>
      </div>

      <div class="role-card">
        <div class="role-icon admin" aria-hidden="true">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <rect x="3" y="3" width="7" height="7" rx="1" />
            <rect x="14" y="3" width="7" height="7" rx="1" />
            <rect x="14" y="14" width="7" height="7" rx="1" />
            <rect x="3" y="14" width="7" height="7" rx="1" />
          </svg>
        </div>
        <h2>Sign in as Clinic Admin</h2>
        <p>
          Inspect daily appointment schedules on an interactive calendar, check treatment options,
          verify payment receipts, and track newly booked slots.
        </p>
        <ul class="role-perks">
          <li>
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M20 6 9 17l-5-5"/></svg>
            Interactive calendar with booked slot indicators
          </li>
          <li>
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M20 6 9 17l-5-5"/></svg>
            Pre-populated demo schedule + live session bookings
          </li>
        </ul>
        <button type="button" class="btn btn-secondary btn-lg btn-full" id="enter-admin-btn">
          Sign in as Clinic Admin
        </button>
      </div>
    </section>

    <section class="landing-services">
      <p class="section-kicker">Available Services</p>
      <h2 class="section-heading">Transparent Consultation &amp; Treatment Slots</h2>
      <div class="service-preview-grid">${treatmentsHtml}</div>
    </section>
  `;

  document.getElementById("enter-patient-btn")?.addEventListener("click", () => {
    setView(state.patient ? "patient-book" : "patient-auth");
  });

  document.getElementById("enter-admin-btn")?.addEventListener("click", () => {
    setView(state.adminSignedIn ? "admin-dashboard" : "admin-auth");
  });
}

/* ==========================================================================
   View 2: Patient Mock Sign-In
   ========================================================================== */

function renderPatientAuth(root) {
  root.innerHTML = `
    <div class="auth-wrap">
      <button type="button" class="back-link" id="back-to-landing">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2">
          <path d="m15 18-6-6 6-6" />
        </svg>
        Back to ${escapeHtml(CLINIC_NAME)}
      </button>

      <div class="card card-padded">
        <div class="auth-header">
          <span class="badge badge-brand">Patient Portal</span>
          <h1>Patient Sign-In</h1>
          <p>Enter your name and email to book an appointment slot with ${escapeHtml(CLINIC_CONFIG.doctorName)}.</p>
        </div>

        <form id="patient-signin-form" class="form-stack" novalidate>
          <div class="field">
            <label for="patient-name-input">Full Name</label>
            <input
              type="text"
              id="patient-name-input"
              class="input"
              placeholder="e.g., Aarav Mehta"
              required
              autocomplete="name"
            />
          </div>

          <div class="field">
            <label for="patient-email-input">Email Address</label>
            <input
              type="email"
              id="patient-email-input"
              class="input"
              placeholder="e.g., aarav.mehta@gmail.com"
              required
              autocomplete="email"
            />
            <span class="field-hint">
              Your booking confirmation receipt &amp; QR pass will be sent to this email via EmailJS.
            </span>
          </div>

          <div id="patient-auth-error" class="field-error hidden" role="alert"></div>

          <div class="info-banner">
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <circle cx="12" cy="12" r="10" />
              <path d="M12 16v-4M12 8h.01" />
            </svg>
            <span>
              <strong>Prototype Mode:</strong> No account is stored in a database. Your details stay in this browser session only.
            </span>
          </div>

          <button type="submit" class="btn btn-primary btn-lg btn-full">
            Continue to Slot Selection
          </button>
        </form>
      </div>
    </div>
  `;

  document.getElementById("back-to-landing")?.addEventListener("click", () => {
    setView("landing");
  });

  const form = document.getElementById("patient-signin-form");
  const errorBox = document.getElementById("patient-auth-error");

  form?.addEventListener("submit", (e) => {
    e.preventDefault();
    const nameInput = document.getElementById("patient-name-input");
    const emailInput = document.getElementById("patient-email-input");

    const name = nameInput.value.trim();
    const email = emailInput.value.trim();

    if (name.length < 2) {
      errorBox.textContent = "Please enter your full name (at least 2 characters).";
      errorBox.classList.remove("hidden");
      nameInput.focus();
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      errorBox.textContent = "Please enter a valid email address for your booking receipt.";
      errorBox.classList.remove("hidden");
      emailInput.focus();
      return;
    }

    errorBox.classList.add("hidden");
    state.patient = { name, email };
    state.bookingDraft.slot = null;
    setView("patient-book");
  });
}

/* ==========================================================================
   View 3: Patient Treatment & Slot Selection (No Doctor Selection)
   ========================================================================== */

function renderPatientBooking(root) {
  if (!state.patient) {
    setView("patient-auth");
    return;
  }

  const selectedTreatment = getSelectedTreatment();
  const todayIso = getRelativeIsoDate(0);
  const selectedDate = state.bookingDraft.date || todayIso;

  const quickDates = [0, 1, 2, 3, 4].map((offset) => {
    const iso = getRelativeIsoDate(offset);
    const [y, m, d] = iso.split("-").map(Number);
    const dt = new Date(y, m - 1, d);
    return {
      iso,
      dayLabel:
        offset === 0
          ? "Today"
          : offset === 1
          ? "Tmrw"
          : dt.toLocaleDateString("en-IN", { weekday: "short" }),
      num: d,
      month: dt.toLocaleDateString("en-IN", { month: "short" }),
    };
  });

  const slots = getSlotsForDateAndDuration(
    selectedDate,
    selectedTreatment.durationMinutes
  );

  // If the previously selected slot is no longer valid/available, clear it
  if (
    state.bookingDraft.slot &&
    !slots.some(
      (s) =>
        s.available &&
        s.startMinutes === state.bookingDraft.slot.startMinutes &&
        s.endMinutes === state.bookingDraft.slot.endMinutes
    )
  ) {
    state.bookingDraft.slot = null;
  }

  const morningSlots = slots.filter((s) => s.period === "Morning");
  const afternoonSlots = slots.filter((s) => s.period === "Afternoon");
  const availableCount = slots.filter((s) => s.available).length;

  const renderSlotButtons = (list) =>
    list
      .map((slot) => {
        const isSelected =
          state.bookingDraft.slot &&
          state.bookingDraft.slot.startMinutes === slot.startMinutes &&
          state.bookingDraft.slot.endMinutes === slot.endMinutes;
        return `
          <button
            type="button"
            class="slot-btn tabular ${isSelected ? "selected" : ""}"
            data-slot-start="${slot.startMinutes}"
            data-slot-end="${slot.endMinutes}"
            data-slot-label="${escapeHtml(slot.label)}"
            ${slot.available ? "" : "disabled"}
            aria-pressed="${isSelected ? "true" : "false"}"
          >
            <span>${escapeHtml(slot.label)}</span>
            ${
              slot.available
                ? ""
                : `<span class="slot-sub">Booked</span>`
            }
          </button>
        `;
      })
      .join("");

  const treatmentCardsHtml = TREATMENTS.map((t) => {
    const isSelected = t.id === selectedTreatment.id;
    return `
      <button
        type="button"
        class="treatment-option ${isSelected ? "selected" : ""}"
        data-treatment-id="${escapeHtml(t.id)}"
        role="radio"
        aria-checked="${isSelected ? "true" : "false"}"
      >
        <div class="treatment-option-left">
          <span class="radio-ring" aria-hidden="true"></span>
          <div>
            <p class="treatment-title">${escapeHtml(t.name)}</p>
            <p class="treatment-desc">${escapeHtml(t.description)}</p>
            <span class="badge ${t.optionNumber === 3 ? "badge-amber" : "badge-brand"}">
              Option ${t.optionNumber} &middot; ${escapeHtml(t.badge)}
            </span>
          </div>
        </div>
        <div class="treatment-price-col">
          <div class="treatment-price tabular">${escapeHtml(formatCurrency(t.price))}</div>
          <div class="treatment-duration">${t.durationMinutes} min</div>
        </div>
      </button>
    `;
  }).join("");

  const canProceed = Boolean(state.bookingDraft.slot);

  root.innerHTML = `
    <div class="page-header">
      <div>
        <h1>Book Your Slot at ${escapeHtml(CLINIC_NAME)}</h1>
        <p>
          Appointment with <strong>${escapeHtml(CLINIC_CONFIG.doctorName)}</strong>
          &middot; Signed in as <strong>${escapeHtml(state.patient.name)}</strong> (${escapeHtml(state.patient.email)})
        </p>
      </div>
      <button type="button" class="btn btn-ghost btn-sm" id="edit-patient-info-btn">
        Edit Name / Email
      </button>
    </div>

    <div class="booking-layout">
      <div>
        <!-- Step 1: Treatment Option -->
        <section class="step-card" aria-labelledby="step-treatment-heading">
          <div class="step-header">
            <span class="step-number">1</span>
            <h2 id="step-treatment-heading">Select Treatment / Booking Option</h2>
          </div>

          <div class="treatment-list" role="radiogroup" aria-labelledby="step-treatment-heading">
            ${treatmentCardsHtml}
          </div>
        </section>

        <!-- Step 2: Date & Time Slot -->
        <section class="step-card" aria-labelledby="step-slot-heading">
          <div class="step-header">
            <span class="step-number">2</span>
            <h2 id="step-slot-heading">
              Pick Date &amp; Available ${selectedTreatment.durationMinutes}-Minute Slot
            </h2>
          </div>

          <div class="date-controls">
            <div class="quick-dates" role="group" aria-label="Quick date selection">
              ${quickDates
                .map(
                  (qd) => `
                <button
                  type="button"
                  class="date-chip ${qd.iso === selectedDate ? "selected" : ""}"
                  data-date-iso="${qd.iso}"
                  aria-pressed="${qd.iso === selectedDate ? "true" : "false"}"
                >
                  <span class="date-chip-day">${escapeHtml(qd.dayLabel)}</span>
                  <span class="date-chip-num tabular">${qd.num}</span>
                  <span class="date-chip-month">${escapeHtml(qd.month)}</span>
                </button>
              `
                )
                .join("")}
            </div>

            <div class="custom-date-row">
              <label for="custom-date-picker">Or choose another date:</label>
              <input
                type="date"
                id="custom-date-picker"
                min="${todayIso}"
                value="${escapeHtml(selectedDate)}"
              />
            </div>
          </div>

          <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:14px;flex-wrap:wrap;">
            <span style="font-size:0.88rem;font-weight:600;color:var(--ink-secondary);">
              Showing ${selectedTreatment.durationMinutes}-min slots for <strong>${escapeHtml(formatReadableDate(selectedDate))}</strong>
            </span>
            <span class="badge ${availableCount > 0 ? "badge-emerald" : "badge-red"}">
              ${availableCount} ${availableCount === 1 ? "slot" : "slots"} available
            </span>
          </div>

          <div class="slot-period-group">
            <h3 class="slot-period-title">Morning (10:00 AM – 1:00 PM)</h3>
            <div class="slots-grid">${renderSlotButtons(morningSlots)}</div>
          </div>

          <div class="slot-period-group">
            <h3 class="slot-period-title">Afternoon (2:00 PM – 6:00 PM)</h3>
            <div class="slots-grid">${renderSlotButtons(afternoonSlots)}</div>
          </div>
        </section>
      </div>

      <!-- Sticky Booking Summary -->
      <aside class="summary-card" aria-label="Booking summary">
        <h2>Booking Summary</h2>
        <div class="summary-rows">
          <div class="summary-row">
            <span class="summary-label">Clinic</span>
            <span class="summary-value">${escapeHtml(CLINIC_NAME)}</span>
          </div>
          <div class="summary-row">
            <span class="summary-label">Patient</span>
            <span class="summary-value">${escapeHtml(state.patient.name)}</span>
          </div>
          <div class="summary-row">
            <span class="summary-label">Treatment</span>
            <span class="summary-value">${escapeHtml(selectedTreatment.shortLabel)}</span>
          </div>
          <div class="summary-row">
            <span class="summary-label">Duration</span>
            <span class="summary-value">${selectedTreatment.durationMinutes} minutes</span>
          </div>
          <div class="summary-row">
            <span class="summary-label">Date</span>
            <span class="summary-value tabular">${escapeHtml(formatReadableDate(selectedDate))}</span>
          </div>
          <div class="summary-row">
            <span class="summary-label">Time Slot</span>
            <span class="summary-value tabular">
              ${
                state.bookingDraft.slot
                  ? escapeHtml(state.bookingDraft.slot.label)
                  : `<span style="color:var(--ink-muted);font-weight:500;">Not selected</span>`
              }
            </span>
          </div>
        </div>

        <div class="summary-total">
          <span class="summary-total-label">Amount Payable</span>
          <span class="summary-total-amount tabular">${escapeHtml(formatCurrency(selectedTreatment.price))}</span>
        </div>

        <button
          type="button"
          class="btn btn-primary btn-lg btn-full"
          id="proceed-to-pay-btn"
          ${canProceed ? "" : "disabled"}
        >
          Proceed to Pay ${escapeHtml(formatCurrency(selectedTreatment.price))}
        </button>

        <p style="margin:12px 0 0;font-size:0.78rem;color:var(--ink-muted);text-align:center;">
          ${
            canProceed
              ? "Opens simulated UPI / Card checkout modal."
              : "Select an available time slot above to continue."
          }
        </p>
      </aside>
    </div>
  `;

  // Event listeners
  document.getElementById("edit-patient-info-btn")?.addEventListener("click", () => {
    setView("patient-auth");
  });

  root.querySelectorAll("[data-treatment-id]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const nextId = btn.getAttribute("data-treatment-id");
      if (nextId !== state.bookingDraft.treatmentId) {
        state.bookingDraft.treatmentId = nextId;
        state.bookingDraft.slot = null;
        render();
      }
    });
  });

  root.querySelectorAll("[data-date-iso]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const nextDate = btn.getAttribute("data-date-iso");
      if (nextDate && nextDate !== state.bookingDraft.date) {
        state.bookingDraft.date = nextDate;
        state.bookingDraft.slot = null;
        render();
      }
    });
  });

  document.getElementById("custom-date-picker")?.addEventListener("change", (e) => {
    const picked = e.target.value;
    if (picked) {
      state.bookingDraft.date = picked;
      state.bookingDraft.slot = null;
      render();
    }
  });

  root.querySelectorAll("[data-slot-start]").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (btn.disabled) return;
      state.bookingDraft.slot = {
        startMinutes: Number(btn.getAttribute("data-slot-start")),
        endMinutes: Number(btn.getAttribute("data-slot-end")),
        label: btn.getAttribute("data-slot-label"),
      };
      render();
    });
  });

  document.getElementById("proceed-to-pay-btn")?.addEventListener("click", () => {
    openPaymentModal();
  });
}

/* ==========================================================================
   Mock Payment Modal Logic (<dialog>)
   ========================================================================== */

const paymentDialog = document.getElementById("payment-modal");
const paymentFormContainer = document.getElementById("payment-form-container");
const paymentProcessingContainer = document.getElementById("payment-processing-container");
const paymentForm = document.getElementById("payment-form");
const paymentErrorEl = document.getElementById("payment-form-error");

function setPaymentTab(tabName) {
  state.paymentTab = tabName;
  const tabUpi = document.getElementById("tab-upi");
  const tabCard = document.getElementById("tab-card");
  const panelUpi = document.getElementById("panel-upi");
  const panelCard = document.getElementById("panel-card");

  const isUpi = tabName === "UPI";
  tabUpi?.classList.toggle("active", isUpi);
  tabCard?.classList.toggle("active", !isUpi);
  tabUpi?.setAttribute("aria-selected", String(isUpi));
  tabCard?.setAttribute("aria-selected", String(!isUpi));

  panelUpi?.classList.toggle("hidden", !isUpi);
  panelCard?.classList.toggle("hidden", isUpi);
  paymentErrorEl?.classList.add("hidden");
}

function openPaymentModal() {
  if (!paymentDialog || !state.patient || !state.bookingDraft.slot) return;

  const treatment = getSelectedTreatment();
  const amountFormatted = formatCurrency(treatment.price);

  document.getElementById("payment-summary-text").innerHTML = `
    <strong>${escapeHtml(treatment.shortLabel)}</strong><br/>
    ${escapeHtml(formatReadableDate(state.bookingDraft.date))} &middot; ${escapeHtml(state.bookingDraft.slot.label)}
  `;
  document.getElementById("payment-amount-display").textContent = amountFormatted;
  document.getElementById("pay-now-btn").textContent = `Pay Now • ${amountFormatted}`;

  // Reset form fields & state
  paymentForm.reset();
  paymentErrorEl.classList.add("hidden");
  paymentFormContainer.classList.remove("hidden");
  paymentProcessingContainer.classList.add("hidden");
  state.isProcessingPayment = false;
  setPaymentTab("UPI");

  paymentDialog.showModal();
}

function fillDemoPaymentDetails() {
  const cleanHandle = (state.patient?.name || "demo.patient")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ".")
    .replace(/^\.|\.$/g, "");

  if (state.paymentTab === "UPI") {
    document.getElementById("upi-id-input").value = `${cleanHandle || "patient"}@okaxis`;
  } else {
    document.getElementById("card-number-input").value = "4532 8910 2345 6789";
    document.getElementById("card-expiry-input").value = "08/29";
    document.getElementById("card-cvv-input").value = "427";
    document.getElementById("card-name-input").value = state.patient?.name || "Demo Patient";
  }
  paymentErrorEl.classList.add("hidden");
}

function validatePaymentInputs() {
  if (state.paymentTab === "UPI") {
    const upiVal = document.getElementById("upi-id-input").value.trim();
    if (!upiVal || !upiVal.includes("@") || upiVal.length < 5) {
      return "Please enter a valid UPI ID (e.g., name@okaxis) or click 'Fill Demo Details'.";
    }
    return null;
  }

  const cardNum = document.getElementById("card-number-input").value.replace(/\s+/g, "");
  const expiry = document.getElementById("card-expiry-input").value.trim();
  const cvv = document.getElementById("card-cvv-input").value.trim();
  const cardName = document.getElementById("card-name-input").value.trim();

  if (!/^\d{13,19}$/.test(cardNum)) {
    return "Please enter a valid 16-digit card number or click 'Fill Demo Details'.";
  }
  if (!/^(0[1-9]|1[0-2])\/\d{2}$/.test(expiry)) {
    return "Please enter card expiry in MM/YY format.";
  }
  if (!/^\d{3,4}$/.test(cvv)) {
    return "Please enter a valid 3 or 4 digit CVV.";
  }
  if (cardName.length < 2) {
    return "Please enter the cardholder's name.";
  }
  return null;
}

function setupPaymentModalListeners() {
  document.getElementById("payment-modal-close")?.addEventListener("click", () => {
    if (!state.isProcessingPayment) {
      paymentDialog?.close();
    }
  });

  // Prevent closing via Escape while payment is processing
  paymentDialog?.addEventListener("cancel", (e) => {
    if (state.isProcessingPayment) {
      e.preventDefault();
    }
  });

  document.querySelectorAll("[data-pay-tab]").forEach((btn) => {
    btn.addEventListener("click", () => {
      setPaymentTab(btn.getAttribute("data-pay-tab"));
    });
  });

  document.getElementById("fill-demo-btn")?.addEventListener("click", () => {
    fillDemoPaymentDetails();
  });

  document.querySelectorAll("[data-upi-suffix]").forEach((pill) => {
    pill.addEventListener("click", () => {
      const suffix = pill.getAttribute("data-upi-suffix");
      const input = document.getElementById("upi-id-input");
      const base =
        input.value.split("@")[0].trim() ||
        (state.patient?.name || "patient")
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, ".")
          .replace(/^\.|\.$/g, "") ||
        "patient";
      input.value = `${base}${suffix}`;
      paymentErrorEl.classList.add("hidden");
    });
  });

  // Friendly card number spacing
  document.getElementById("card-number-input")?.addEventListener("input", (e) => {
    const digits = e.target.value.replace(/\D/g, "").slice(0, 16);
    e.target.value = digits.replace(/(.{4})/g, "$1 ").trim();
  });

  // Friendly MM/YY formatting
  document.getElementById("card-expiry-input")?.addEventListener("input", (e) => {
    const digits = e.target.value.replace(/\D/g, "").slice(0, 4);
    e.target.value =
      digits.length > 2 ? `${digits.slice(0, 2)}/${digits.slice(2)}` : digits;
  });

  paymentForm?.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (state.isProcessingPayment) return;

    const errMsg = validatePaymentInputs();
    if (errMsg) {
      paymentErrorEl.textContent = errMsg;
      paymentErrorEl.classList.remove("hidden");
      return;
    }

    paymentErrorEl.classList.add("hidden");
    state.isProcessingPayment = true;
    paymentFormContainer.classList.add("hidden");
    paymentProcessingContainer.classList.remove("hidden");

    // Simulate 1.5-second gateway processing
    await new Promise((resolve) => setTimeout(resolve, 1500));

    const treatment = getSelectedTreatment();
    const booking = {
      txnId: generateTransactionId(),
      clinicName: CLINIC_NAME,
      patientName: state.patient.name,
      email: state.patient.email,
      treatmentId: treatment.id,
      treatment: treatment.name,
      treatmentShortLabel: treatment.shortLabel,
      treatmentOption: treatment.optionNumber,
      durationMinutes: treatment.durationMinutes,
      date: state.bookingDraft.date,
      startMinutes: state.bookingDraft.slot.startMinutes,
      endMinutes: state.bookingDraft.slot.endMinutes,
      slot: state.bookingDraft.slot.label,
      amount: treatment.price,
      paymentStatusLabel: treatment.paymentStatusLabel,
      paymentMethod: state.paymentTab,
      status: "PAID",
      paidAt: new Date().toISOString(),
    };

    // Persist in localStorage so it merges into Admin Dashboard & blocks double-booking
    saveSessionBooking(booking);

    // Build stateless verification token, link, and QR code
    const token = createVerificationToken(booking);
    const verifyUrl = buildVerifyUrl(token);
    const qrCodeUrl = buildQrCodeUrl(verifyUrl, 180);

    state.lastConfirmation = {
      booking,
      token,
      verifyUrl,
      qrCodeUrl,
      emailStatus: {
        status: "sending",
        message: `Sending confirmation receipt to ${booking.email}...`,
      },
    };

    // Sync admin selected date to the newly booked date for smoother demo transitions
    state.adminSelectedDate = booking.date;
    state.bookingDraft.slot = null;

    state.isProcessingPayment = false;
    paymentDialog.close();
    setView("patient-confirmed");

    // Send confirmation receipt email asynchronously via EmailJS
    const emailResult = await sendBookingReceiptEmail(booking, verifyUrl, qrCodeUrl);
    if (state.lastConfirmation && state.lastConfirmation.booking.txnId === booking.txnId) {
      state.lastConfirmation.emailStatus = emailResult;
      if (state.view === "patient-confirmed") {
        updateEmailStatusBanner(emailResult);
      }
    }
  });
}

function updateEmailStatusBanner(emailResult) {
  const banner = document.getElementById("email-status-banner");
  if (!banner) return;

  let toneClass = "info-banner";
  if (emailResult.status === "sent") toneClass = "info-banner emerald";
  if (emailResult.status === "demo") toneClass = "info-banner amber";
  if (emailResult.status === "error") toneClass = "info-banner red";

  banner.className = toneClass;
  banner.innerHTML = `
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
      <rect x="2" y="4" width="20" height="16" rx="2" />
      <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" />
    </svg>
    <span>${escapeHtml(emailResult.message)}</span>
  `;
}

/* ==========================================================================
   View 4: Booking Confirmed Screen
   ========================================================================== */

function renderPatientConfirmed(root) {
  if (!state.lastConfirmation) {
    setView("patient-book");
    return;
  }

  const { booking, verifyUrl, qrCodeUrl, emailStatus } = state.lastConfirmation;

  root.innerHTML = `
    <div class="confirmation-wrap">
      <article class="card">
        <div class="confirm-hero">
          <div class="check-circle" aria-hidden="true">
            <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">
              <path d="M20 6 9 17l-5-5" />
            </svg>
          </div>
          <h1>Booking Confirmed!</h1>
          <p>
            Your appointment at <strong>${escapeHtml(CLINIC_NAME)}</strong> is locked in.
            A receipt with your verification QR pass is being sent to <strong>${escapeHtml(booking.email)}</strong>.
          </p>
        </div>

        <div class="confirm-body">
          <div class="receipt-list">
            <div class="receipt-item full">
              <span class="receipt-key">Transaction ID</span>
              <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-top:2px;">
                <span class="txn-box" id="txn-id-text">${escapeHtml(booking.txnId)}</span>
                <button type="button" class="btn btn-ghost btn-sm" id="copy-txn-btn">Copy</button>
                <span class="badge badge-emerald">PAID</span>
              </div>
            </div>

            <div class="receipt-item">
              <span class="receipt-key">Patient Name</span>
              <span class="receipt-val">${escapeHtml(booking.patientName)}</span>
            </div>

            <div class="receipt-item">
              <span class="receipt-key">Email</span>
              <span class="receipt-val">${escapeHtml(booking.email)}</span>
            </div>

            <div class="receipt-item full">
              <span class="receipt-key">Booked Treatment</span>
              <span class="receipt-val">${escapeHtml(booking.treatment)}</span>
            </div>

            <div class="receipt-item">
              <span class="receipt-key">Appointment Date</span>
              <span class="receipt-val tabular">${escapeHtml(formatReadableDate(booking.date))}</span>
            </div>

            <div class="receipt-item">
              <span class="receipt-key">Time Slot</span>
              <span class="receipt-val tabular">${escapeHtml(booking.slot)}</span>
            </div>

            <div class="receipt-item">
              <span class="receipt-key">Amount Paid</span>
              <span class="receipt-val tabular" style="color:var(--brand-700);font-weight:800;">
                ${escapeHtml(formatCurrency(booking.amount))} (${escapeHtml(booking.paymentMethod)})
              </span>
            </div>

            <div class="receipt-item">
              <span class="receipt-key">Paid At</span>
              <span class="receipt-val tabular">${escapeHtml(formatTimestamp(booking.paidAt))}</span>
            </div>
          </div>

          <div class="qr-panel">
            <div class="qr-frame">
              <img
                src="${escapeHtml(qrCodeUrl)}"
                alt="QR code to verify booking receipt ${escapeHtml(booking.txnId)}"
                width="164"
                height="164"
              />
            </div>
            <span class="qr-caption">
              Scan at clinic reception or click below to open your stateless verified digital pass.
            </span>
            <a
              href="${escapeHtml(verifyUrl)}"
              target="_blank"
              rel="noopener noreferrer"
              class="btn btn-soft btn-sm btn-full"
            >
              Open Verify Pass ↗
            </a>
          </div>
        </div>

        <div class="confirm-footer">
          <div id="email-status-banner" class="info-banner" role="status"></div>

          <div class="confirm-actions">
            <button type="button" class="btn btn-primary" id="book-another-btn">
              Book Another Slot
            </button>
            <button type="button" class="btn btn-secondary" id="view-in-admin-btn">
              View in Admin Dashboard
            </button>
            <button type="button" class="btn btn-ghost" id="copy-verify-link-btn">
              Copy Verification Link
            </button>
          </div>
        </div>
      </article>
    </div>
  `;

  updateEmailStatusBanner(emailStatus);

  document.getElementById("copy-txn-btn")?.addEventListener("click", async (e) => {
    try {
      await navigator.clipboard.writeText(booking.txnId);
      e.target.textContent = "Copied!";
      setTimeout(() => (e.target.textContent = "Copy"), 1800);
    } catch {
      // Fallback ignored
    }
  });

  document.getElementById("copy-verify-link-btn")?.addEventListener("click", async (e) => {
    try {
      await navigator.clipboard.writeText(verifyUrl);
      e.target.textContent = "Link Copied!";
      setTimeout(() => (e.target.textContent = "Copy Verification Link"), 1800);
    } catch {
      // Fallback ignored
    }
  });

  document.getElementById("book-another-btn")?.addEventListener("click", () => {
    setView("patient-book");
  });

  document.getElementById("view-in-admin-btn")?.addEventListener("click", () => {
    state.adminSignedIn = true;
    setView("admin-dashboard");
  });
}

/* ==========================================================================
   View 5: Clinic Admin Mock Sign-In
   ========================================================================== */

function renderAdminAuth(root) {
  root.innerHTML = `
    <div class="auth-wrap">
      <button type="button" class="back-link" id="admin-back-landing">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2">
          <path d="m15 18-6-6 6-6" />
        </svg>
        Back to ${escapeHtml(CLINIC_NAME)}
      </button>

      <div class="card card-padded">
        <div class="auth-header">
          <span class="badge badge-slate">Clinic Staff Portal</span>
          <h1>Clinic Admin Sign-In</h1>
          <p>Access the ${escapeHtml(CLINIC_NAME)} daily schedule and confirmed payment dashboard.</p>
        </div>

        <form id="admin-signin-form" class="form-stack" novalidate>
          <div class="field">
            <label for="admin-email-input">Admin Email</label>
            <input
              type="email"
              id="admin-email-input"
              class="input"
              value="${escapeHtml(CLINIC_CONFIG.demoAdmin.email)}"
              required
            />
          </div>

          <div class="field">
            <label for="admin-password-input">Passcode</label>
            <input
              type="password"
              id="admin-password-input"
              class="input"
              value="${escapeHtml(CLINIC_CONFIG.demoAdmin.password)}"
              required
            />
            <span class="field-hint">
              Mock admin auth — pre-filled with demo credentials for quick presentations.
            </span>
          </div>

          <button type="submit" class="btn btn-primary btn-lg btn-full">
            Open Bookings Dashboard
          </button>
        </form>
      </div>
    </div>
  `;

  document.getElementById("admin-back-landing")?.addEventListener("click", () => {
    setView("landing");
  });

  document.getElementById("admin-signin-form")?.addEventListener("submit", (e) => {
    e.preventDefault();
    state.adminSignedIn = true;
    const [y, m] = state.adminSelectedDate.split("-").map(Number);
    state.adminCalendarMonth = { year: y, month: m - 1 };
    setView("admin-dashboard");
  });
}

/* ==========================================================================
   View 6: Clinic Admin Bookings Dashboard
   ========================================================================== */

function renderAdminCalendarHtml(countsByDate) {
  const { year, month } = state.adminCalendarMonth;
  const firstOfMonth = new Date(year, month, 1);
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const startWeekday = firstOfMonth.getDay(); // 0 = Sun
  const todayIso = getRelativeIsoDate(0);

  const monthLabel = firstOfMonth.toLocaleDateString("en-IN", {
    month: "long",
    year: "numeric",
  });

  let cellsHtml = "";
  for (let i = 0; i < startWeekday; i++) {
    cellsHtml += `<span class="cal-day empty" aria-hidden="true"></span>`;
  }

  for (let day = 1; day <= daysInMonth; day++) {
    const iso = `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    const count = countsByDate[iso] || 0;
    const isToday = iso === todayIso;
    const isSelected = iso === state.adminSelectedDate;

    const classes = ["cal-day", "tabular"];
    if (isToday) classes.push("today");
    if (isSelected) classes.push("selected");

    cellsHtml += `
      <button
        type="button"
        class="${classes.join(" ")}"
        data-cal-date="${iso}"
        aria-label="${escapeHtml(formatReadableDate(iso))}${count ? `, ${count} bookings` : ""}"
        aria-pressed="${isSelected ? "true" : "false"}"
      >
        <span>${day}</span>
        ${count > 0 ? `<span class="cal-dot" title="${count} bookings"></span>` : ""}
      </button>
    `;
  }

  return `
    <aside class="calendar-card" aria-label="Calendar date selector">
      <div class="cal-header">
        <span class="cal-month-label">${escapeHtml(monthLabel)}</span>
        <div class="cal-nav">
          <button type="button" class="cal-nav-btn" id="cal-prev-month" aria-label="Previous month">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="m15 18-6-6 6-6"/></svg>
          </button>
          <button type="button" class="cal-nav-btn" id="cal-next-month" aria-label="Next month">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="m9 18 6-6-6-6"/></svg>
          </button>
        </div>
      </div>

      <div class="cal-weekdays" aria-hidden="true">
        <span>Su</span><span>Mo</span><span>Tu</span><span>We</span><span>Th</span><span>Fr</span><span>Sa</span>
      </div>

      <div class="cal-days">${cellsHtml}</div>

      <div class="cal-footer">
        <span style="display:inline-flex;align-items:center;gap:6px;">
          <span class="cal-dot" style="margin:0;"></span> Has bookings
        </span>
        <button type="button" class="btn btn-soft btn-sm" id="cal-jump-today">Today</button>
      </div>
    </aside>
  `;
}

function renderAdminDashboard(root) {
  if (!state.adminSignedIn) {
    setView("admin-auth");
    return;
  }

  const selectedDate = state.adminSelectedDate;
  const bookings = getBookingsForDate(selectedDate);
  const countsByDate = getBookingCountsByDate();
  const sessionBookingsCount = getSessionBookings().length;

  const totalRevenue = bookings.reduce((sum, b) => sum + (Number(b.amount) || 0), 0);
  const fullPaymentCount = bookings.filter((b) => b.treatmentOption !== 3).length;
  const openSlots30 = getSlotsForDateAndDuration(selectedDate, 30).filter(
    (s) => s.available
  ).length;

  const bookingsHtml =
    bookings.length === 0
      ? `
        <div class="empty-state">
          <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" style="margin:0 auto;color:var(--ink-muted);">
            <rect x="3" y="4" width="18" height="18" rx="2" />
            <path d="M16 2v4M8 2v4M3 10h18" />
          </svg>
          <h3>No bookings scheduled for ${escapeHtml(formatReadableDate(selectedDate))}</h3>
          <p style="margin:4px 0 0;font-size:0.88rem;">
            Pick a date with a teal indicator dot on the calendar, or book a new slot in Patient View.
          </p>
        </div>
      `
      : bookings
          .map((b) => {
            const token = createVerificationToken(b);
            const verifyUrl = buildVerifyUrl(token);
            const isOption3 = b.treatmentOption === 3;
            const paymentLabel =
              b.paymentStatusLabel ||
              (isOption3 ? "Confirmation amount paid" : "Complete payment made");

            return `
              <article class="booking-row-card ${b.isSeeded ? "" : "is-new"}">
                <div class="booking-slot-col">
                  <span class="booking-time tabular">${escapeHtml(b.slot)}</span>
                  <span class="badge badge-slate" style="width:fit-content;">
                    ${b.durationMinutes || 30} min slot
                  </span>
                </div>

                <div>
                  <div class="booking-patient-name">
                    ${escapeHtml(b.patientName)}
                    ${
                      b.isSeeded
                        ? ""
                        : `<span class="badge badge-brand">New Session Booking</span>`
                    }
                  </div>
                  <div class="booking-treatment-line">
                    <strong>Option ${b.treatmentOption || 1}:</strong>
                    ${escapeHtml(b.treatmentShortLabel || b.treatment)}
                  </div>
                  <div class="booking-email-line">${escapeHtml(b.email)}</div>
                </div>

                <div class="booking-payment-col">
                  <span class="badge ${isOption3 ? "badge-amber" : "badge-emerald"}">
                    ${escapeHtml(paymentLabel)} (${escapeHtml(formatCurrency(b.amount))})
                  </span>
                  <span class="booking-txn-code">${escapeHtml(b.txnId)}</span>
                  <a
                    href="${escapeHtml(verifyUrl)}"
                    target="_blank"
                    rel="noopener noreferrer"
                    style="font-size:0.78rem;font-weight:600;"
                  >
                    Verify Receipt Pass ↗
                  </a>
                </div>
              </article>
            `;
          })
          .join("");

  root.innerHTML = `
    <div class="page-header">
      <div>
        <h1>${escapeHtml(CLINIC_NAME)} — Bookings Dashboard</h1>
        <p>
          Schedule for <strong>${escapeHtml(CLINIC_CONFIG.doctorName)}</strong>
          &middot; Viewing <strong>${escapeHtml(formatReadableDate(selectedDate))}</strong>
        </p>
      </div>
      <div style="display:flex;gap:10px;flex-wrap:wrap;">
        ${
          sessionBookingsCount > 0
            ? `<button type="button" class="btn btn-ghost btn-sm" id="reset-session-btn">
                 Reset Demo Bookings (${sessionBookingsCount})
               </button>`
            : ""
        }
        <button type="button" class="btn btn-primary btn-sm" id="admin-new-booking-btn">
          + New Patient Booking
        </button>
      </div>
    </div>

    <section class="stats-grid" aria-label="Selected day summary">
      <div class="stat-card">
        <div class="stat-label">Appointments</div>
        <div class="stat-value tabular">${bookings.length}</div>
        <div class="stat-sub">Confirmed on selected date</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">Collected Amount</div>
        <div class="stat-value tabular" style="color:var(--brand-700);">${escapeHtml(formatCurrency(totalRevenue))}</div>
        <div class="stat-sub">All bookings marked PAID</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">Treatment Bookings</div>
        <div class="stat-value tabular">${fullPaymentCount}</div>
        <div class="stat-sub">${bookings.length - fullPaymentCount} general slot confirmation(s)</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">Open 30-Min Slots</div>
        <div class="stat-value tabular">${openSlots30}</div>
        <div class="stat-sub">Remaining on this day</div>
      </div>
    </section>

    <div class="admin-layout">
      ${renderAdminCalendarHtml(countsByDate)}

      <section class="schedule-card" aria-label="Appointments for selected date">
        <div class="schedule-header">
          <div>
            <h2>${escapeHtml(formatReadableDate(selectedDate))}</h2>
            <span style="font-size:0.82rem;color:var(--ink-muted);">
              ${bookings.length} confirmed ${bookings.length === 1 ? "appointment" : "appointments"}
            </span>
          </div>
          <div style="display:flex;gap:8px;align-items:center;">
            <button type="button" class="btn btn-secondary btn-sm" id="admin-prev-day">← Prev Day</button>
            <button type="button" class="btn btn-secondary btn-sm" id="admin-next-day">Next Day →</button>
          </div>
        </div>

        <div class="schedule-list">${bookingsHtml}</div>
      </section>
    </div>
  `;

  // Calendar events
  document.getElementById("cal-prev-month")?.addEventListener("click", () => {
    const dt = new Date(state.adminCalendarMonth.year, state.adminCalendarMonth.month - 1, 1);
    state.adminCalendarMonth = { year: dt.getFullYear(), month: dt.getMonth() };
    render();
  });

  document.getElementById("cal-next-month")?.addEventListener("click", () => {
    const dt = new Date(state.adminCalendarMonth.year, state.adminCalendarMonth.month + 1, 1);
    state.adminCalendarMonth = { year: dt.getFullYear(), month: dt.getMonth() };
    render();
  });

  document.getElementById("cal-jump-today")?.addEventListener("click", () => {
    const today = getRelativeIsoDate(0);
    const [y, m] = today.split("-").map(Number);
    state.adminSelectedDate = today;
    state.adminCalendarMonth = { year: y, month: m - 1 };
    render();
  });

  root.querySelectorAll("[data-cal-date]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.adminSelectedDate = btn.getAttribute("data-cal-date");
      render();
    });
  });

  document.getElementById("admin-prev-day")?.addEventListener("click", () => {
    const prev = getRelativeIsoDate(-1, state.adminSelectedDate);
    const [y, m] = prev.split("-").map(Number);
    state.adminSelectedDate = prev;
    state.adminCalendarMonth = { year: y, month: m - 1 };
    render();
  });

  document.getElementById("admin-next-day")?.addEventListener("click", () => {
    const next = getRelativeIsoDate(1, state.adminSelectedDate);
    const [y, m] = next.split("-").map(Number);
    state.adminSelectedDate = next;
    state.adminCalendarMonth = { year: y, month: m - 1 };
    render();
  });

  document.getElementById("admin-new-booking-btn")?.addEventListener("click", () => {
    setView(state.patient ? "patient-book" : "patient-auth");
  });

  document.getElementById("reset-session-btn")?.addEventListener("click", () => {
    clearSessionBookings();
    render();
  });
}

/* ==========================================================================
   Main Render Loop & Init
   ========================================================================== */

function render() {
  renderTopbar();
  const root = document.getElementById("app-root");
  if (!root) return;

  switch (state.view) {
    case "landing":
      renderLanding(root);
      break;
    case "patient-auth":
      renderPatientAuth(root);
      break;
    case "patient-book":
      renderPatientBooking(root);
      break;
    case "patient-confirmed":
      renderPatientConfirmed(root);
      break;
    case "admin-auth":
      renderAdminAuth(root);
      break;
    case "admin-dashboard":
      renderAdminDashboard(root);
      break;
    default:
      renderLanding(root);
  }
}

function init() {
  hydrateBranding();
  setupPaymentModalListeners();

  document.getElementById("brand-home-btn")?.addEventListener("click", () => {
    setView("landing");
  });

  render();
}

init();
