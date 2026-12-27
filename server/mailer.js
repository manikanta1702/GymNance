// Sends account emails.
// Option 1 (works for any recipient, no domain needed): Gmail SMTP.
//   Set GMAIL_USER and GMAIL_APP_PASSWORD in server/.env.
// Option 2: Resend (https://resend.com).
//   Set RESEND_API_KEY in server/.env. The test sender onboarding@resend.dev
//   only sends to the Resend account owner. Verify a domain in Resend for other users.

const nodemailer = require("nodemailer");

const RESEND_URL = "https://api.resend.com/emails";

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

async function sendWithGmail({ to, subject, html, text }) {
  const user = process.env.GMAIL_USER;
  const pass = process.env.GMAIL_APP_PASSWORD;
  const fromName = process.env.MAIL_FROM_NAME || "GymNance";

  const transporter = nodemailer.createTransport({
    service: "gmail",
    auth: { user, pass },
  });

  try {
    const info = await transporter.sendMail({
      from: `${fromName} <${user}>`,
      to,
      subject,
      html,
      text,
    });

    return { ok: true, id: info.messageId };
  } catch (error) {
    return { ok: false, error: error.message || "Gmail SMTP error" };
  }
}

async function sendWithResend({ to, subject, html, text }) {
  const apiKey = process.env.RESEND_API_KEY;

  try {
    const response = await fetch(RESEND_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: process.env.MAIL_FROM || "GymNance <onboarding@resend.dev>",
        to: [to],
        subject,
        html,
        text,
      }),
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      return {
        ok: false,
        error: data.message || `Resend error ${response.status}`,
      };
    }

    return { ok: true, id: data.id };
  } catch (error) {
    return { ok: false, error: error.message || "Network error" };
  }
}

async function sendEmail({ to, subject, html, text }) {
  const hasGmail = process.env.GMAIL_USER && process.env.GMAIL_APP_PASSWORD;
  const hasResend = process.env.RESEND_API_KEY;

  if (hasGmail) {
    return sendWithGmail({ to, subject, html, text });
  }

  if (hasResend) {
    return sendWithResend({ to, subject, html, text });
  }

  return {
    ok: false,
    error: "Set GMAIL_USER and GMAIL_APP_PASSWORD (or RESEND_API_KEY) in server/.env",
  };
}

const OTP_COPY = {
  verify: {
    subject: "Your GymNance verification code",
    title: "Verify your email",
    lead: "Enter this code to turn on your GymNance account:",
    note: "Did you not create a GymNance account? Ignore this email. The account stays locked and unused.",
  },
  login: {
    subject: "Your GymNance sign-in code",
    title: "Your sign-in code",
    lead: "Enter this code to finish signing in to GymNance:",
    note: "Did you not try to sign in? Ignore this email and change your password. Someone else may know it.",
  },
  reset: {
    subject: "Reset your GymNance password",
    title: "Reset your password",
    lead: "Enter this code to set a new GymNance password:",
    note: "Did you not ask for a password reset? Ignore this email. Your password stays the same.",
  },
};

async function sendOtpEmail(email, fullName, code, purpose) {
  const copy = OTP_COPY[purpose] || OTP_COPY.verify;
  const firstName =
    String(fullName || "Athlete").trim().split(/\s+/)[0] || "Athlete";
  const safeName = escapeHtml(firstName);
  const safeCode = escapeHtml(code);
  const codeStyle =
    "margin:0;font-size:34px;font-weight:bold;letter-spacing:10px;color:#D4AF37;";

  const html = `
    <div style="background:#070609;padding:32px;font-family:Arial,Helvetica,sans-serif;color:#F7F3EA;">
      <div style="max-width:520px;margin:0 auto;background:#111016;border:1px solid #D4AF37;border-radius:16px;padding:32px;">
        <p style="margin:0 0 8px;font-size:12px;letter-spacing:3px;text-transform:uppercase;color:#D4AF37;">
          GymNance
        </p>
        <h1 style="margin:0 0 16px;font-size:24px;">${copy.title}</h1>
        <p style="margin:0 0 20px;font-size:15px;line-height:1.6;color:#C5C0CA;">
          Hi ${safeName}, ${copy.lead}
        </p>
        <p style="margin:0 0 20px;padding:18px 0;text-align:center;background:#070609;border:1px dashed #D4AF37;border-radius:12px;">
          <span style="${codeStyle}">${safeCode}</span>
        </p>
        <p style="margin:0 0 16px;font-size:13px;line-height:1.6;color:#8F8998;">
          The code works for 10 minutes and only once. Do not share it with anyone.
        </p>
        <p style="margin:0;font-size:12px;color:#5E5964;">${copy.note}</p>
      </div>
    </div>
  `;

  const text = [
    `Hi ${firstName},`,
    "",
    copy.lead,
    "",
    `    ${code}`,
    "",
    "The code works for 10 minutes and only once. Do not share it with anyone.",
    "",
    copy.note,
  ].join("\n");

  return sendEmail({
    to: email,
    subject: copy.subject,
    html,
    text,
  });
}

module.exports = { sendOtpEmail };
