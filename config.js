/**
 * =============================================================================
 * WHITE-LABEL CLINIC CONFIGURATION
 * =============================================================================
 * Change `CLINIC_NAME` (and any optional details below) to instantly rebrand
 * the entire application — landing page, patient booking flow, payment modal,
 * admin dashboard, emails, and verification pass.
 */

export const CLINIC_NAME = "XYZ Clinic";

export const CLINIC_CONFIG = {
  clinicName: CLINIC_NAME,
  tagline: "Trusted single-doctor care with instant online slot booking.",
  doctorName: "Dr. Ananya Sharma",
  doctorCredentials: "BDS, MDS • Lead Specialist",
  clinicAddress: "24 Wellness Avenue, Indiranagar, Bengaluru",
  clinicPhone: "+91 98765 43210",
  clinicHoursLabel: "Mon – Sat • 10:00 AM – 6:00 PM",
  currencySymbol: "₹",
  currencyCode: "INR",

  /**
   * Clinic daily working hours (24-hour minutes from midnight).
   * Lunch break is automatically excluded when generating slots.
   */
  schedule: {
    openMinutes: 10 * 60,       // 10:00 AM
    closeMinutes: 18 * 60,      // 6:00 PM
    breakStartMinutes: 13 * 60, // 1:00 PM
    breakEndMinutes: 14 * 60,   // 2:00 PM
  },

  /**
   * Demo admin credentials shown as a hint on the mock Admin Login screen.
   */
  demoAdmin: {
    email: "admin@xyzclinic.com",
    password: "demo123",
  },
};

/**
 * =============================================================================
 * TREATMENT / BOOKING OPTIONS
 * =============================================================================
 * Hardcoded options for the prototype. Slot durations automatically adapt
 * (60 minutes vs 30 minutes) based on the chosen option.
 */
export const TREATMENTS = [
  {
    id: "root-canal",
    optionNumber: 1,
    name: "Root Canal",
    shortLabel: "Root Canal",
    description:
      "Complete endodontic root canal procedure with digital diagnostics and post-care guidance.",
    price: 1000,
    durationMinutes: 60,
    paymentStatusLabel: "Complete payment made",
    badge: "60 min • Full Payment",
  },
  {
    id: "pigmentation",
    optionNumber: 2,
    name: "Pigmentation: Consultation and Medicines",
    shortLabel: "Pigmentation: Consultation & Medicines",
    description:
      "In-depth skin evaluation, customized pigmentation treatment plan, and prescribed starter medicines.",
    price: 1000,
    durationMinutes: 30,
    paymentStatusLabel: "Complete payment made",
    badge: "30 min • Full Payment",
  },
  {
    id: "general-slot",
    optionNumber: 3,
    name: "Just want to book a slot for something else? Pay ₹100 and confirm your slot",
    shortLabel: "Consultation booking only",
    description:
      "Reserve a 30-minute consultation slot for any other concern. Pay a ₹100 confirmation amount to lock your time.",
    price: 100,
    durationMinutes: 30,
    paymentStatusLabel: "Confirmation amount paid",
    badge: "30 min • Slot Confirmation",
  },
];

/**
 * =============================================================================
 * EMAILJS CONFIGURATION (Client-Side Receipt Emails)
 * =============================================================================
 * Replace these placeholders with your EmailJS credentials from:
 * https://dashboard.emailjs.com/
 *
 * Template variables sent automatically by this app:
 *   {{to_email}}, {{patient_name}}, {{clinic_name}}, {{doctor_name}},
 *   {{treatment}}, {{appointment_date}}, {{time_slot}}, {{amount_paid}},
 *   {{transaction_id}}, {{paid_at}}, {{verify_url}}, {{qr_code_url}}
 */
export const EMAILJS_CONFIG = {
  SERVICE_ID: "proto_reachMyDoc",
  TEMPLATE_ID: "template_4gkhsg8",
  PUBLIC_KEY: "zlTwQ4tC09xNl5YK1",
};
