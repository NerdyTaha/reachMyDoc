# Clinic Slot Booking App (Frontend Prototype)

A clean, responsive, zero-backend static web application prototype for single-doctor clinic slot booking — designed for live white-label client demos.

## Quick Start

No dependencies or build step required. Run locally with Node.js:

```bash
npm run dev
```

Then open [http://localhost:3000](http://localhost:3000).

## White-Label Customization

Open `config.js` at the project root and update `CLINIC_NAME` (and optionally doctor details, address, hours, or treatments):

```js
export const CLINIC_NAME = "XYZ Clinic";
```

Changing `CLINIC_NAME` automatically updates the landing heading (`Welcome to XYZ Clinic`), navigation header, booking flow, mock payment modal, Admin Dashboard, EmailJS payload, and `/verify` digital pass.

## EmailJS Setup (Optional for Live Receipt Emails)

1. Create a free account at [emailjs.com](https://www.emailjs.com/), connect an email service, and create an email template.
2. Replace the placeholders in `config.js`:

```js
export const EMAILJS_CONFIG = {
  SERVICE_ID: "YOUR_EMAILJS_SERVICE_ID",
  TEMPLATE_ID: "YOUR_EMAILJS_TEMPLATE_ID",
  PUBLIC_KEY: "YOUR_EMAILJS_PUBLIC_KEY",
};
```

3. Use these template variables in your EmailJS HTML template (set **To Email** to `{{to_email}}`):

```html
<h2>Booking Confirmed — {{clinic_name}}</h2>
<p>Hi {{patient_name}},</p>
<p>Your appointment with <strong>{{doctor_name}}</strong> is confirmed.</p>
<ul>
  <li><strong>Treatment:</strong> {{treatment}}</li>
  <li><strong>Date:</strong> {{appointment_date}}</li>
  <li><strong>Time Slot:</strong> {{time_slot}}</li>
  <li><strong>Amount Paid:</strong> {{amount_paid}}</li>
  <li><strong>Transaction ID:</strong> {{transaction_id}}</li>
</ul>
<p>
  <a href="{{verify_url}}" style="display:inline-block;padding:10px 18px;background:#0f766e;color:#fff;text-decoration:none;border-radius:8px;">
    Verify Booking Pass
  </a>
</p>
<p>Or scan this QR code at clinic reception:</p>
<img src="{{qr_code_url}}" alt="Booking Verification QR Code" width="180" height="180" />
```

## Static Deployment

Deploy the folder directly to **Vercel**, **Netlify**, **Cloudflare Pages**, or **AWS S3 + CloudFront**. Both `vercel.json` and `netlify.toml` are pre-configured so `/verify?token=<base64url_payload>` resolves cleanly.
