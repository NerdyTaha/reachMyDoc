import { CLINIC_NAME, CLINIC_CONFIG, EMAILJS_CONFIG } from "../config.js";
import { formatCurrency, formatReadableDate, formatTimestamp } from "./verification.js";

/**
 * Checks whether the user has replaced the default EmailJS placeholder credentials.
 *
 * @returns {boolean}
 */
export function isEmailJsConfigured() {
  const { SERVICE_ID, TEMPLATE_ID, PUBLIC_KEY } = EMAILJS_CONFIG;
  return Boolean(
    SERVICE_ID &&
      TEMPLATE_ID &&
      PUBLIC_KEY &&
      !SERVICE_ID.startsWith("YOUR_") &&
      !TEMPLATE_ID.startsWith("YOUR_") &&
      !PUBLIC_KEY.startsWith("YOUR_")
  );
}

/**
 * Sends a booking confirmation email via EmailJS containing:
 *  - Patient Name, Treatment, Date/Time Slot, Amount Paid, and Transaction ID
 *  - Clickable Verify Booking link (`/verify?token=...`)
 *  - Embedded QR Code image URL
 *
 * @param {object} booking
 * @param {string} verifyUrl
 * @param {string} qrCodeUrl
 * @returns {Promise<{ status: "sent" | "demo" | "error", message: string }>}
 */
export async function sendBookingReceiptEmail(booking, verifyUrl, qrCodeUrl) {
  if (!isEmailJsConfigured()) {
    return {
      status: "demo",
      message: `Receipt generated for ${booking.email}. Add your EmailJS keys in config.js to send live emails.`,
    };
  }

  if (typeof window === "undefined" || !window.emailjs) {
    return {
      status: "error",
      message:
        "EmailJS SDK could not be loaded (check internet connection). Your digital receipt and QR pass are still ready below.",
    };
  }

  const templateParams = {
    to_email: booking.email,
    patient_name: booking.patientName,
    clinic_name: CLINIC_NAME,
    doctor_name: CLINIC_CONFIG.doctorName,
    treatment: booking.treatment,
    appointment_date: formatReadableDate(booking.date),
    time_slot: booking.slot,
    amount_paid: formatCurrency(booking.amount),
    transaction_id: booking.txnId,
    paid_at: formatTimestamp(booking.paidAt),
    verify_url: verifyUrl,
    qr_code_url: qrCodeUrl,
  };

  try {
    window.emailjs.init({ publicKey: EMAILJS_CONFIG.PUBLIC_KEY });
    await window.emailjs.send(
      EMAILJS_CONFIG.SERVICE_ID,
      EMAILJS_CONFIG.TEMPLATE_ID,
      templateParams
    );

    return {
      status: "sent",
      message: `Confirmation receipt & QR pass emailed to ${booking.email}.`,
    };
  } catch (err) {
    console.error("EmailJS send failed:", err);
    return {
      status: "error",
      message:
        "Could not deliver email via EmailJS right now. Please verify your Service ID, Template ID, and Public Key in config.js.",
    };
  }
}
