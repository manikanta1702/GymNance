// One-time codes (OTP) for email verification, login, and password reset.
// Codes are 6 digits, work for 10 minutes, allow 5 tries, and wait 30 seconds between sends.

const crypto = require("crypto");
const bcrypt = require("bcrypt");

const OTP_TTL_MINUTES = 10;
const OTP_MAX_TRIES = 5;
const OTP_COOLDOWN_SECONDS = 30;

async function ensureOtpTable(pool) {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS email_otps (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      purpose TEXT NOT NULL,
      code_hash TEXT NOT NULL,
      expires_at TIMESTAMPTZ NOT NULL,
      attempts INTEGER NOT NULL DEFAULT 0,
      created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `);

  await pool.query(
    "CREATE INDEX IF NOT EXISTS email_otps_user_purpose_idx ON email_otps (user_id, purpose)"
  );
}

// Returns { ok: true, code } or { ok: false, waitSeconds } during the cooldown.
async function createOtp(pool, userId, purpose) {
  const last = await pool.query(
    `SELECT created_at FROM email_otps
      WHERE user_id = $1 AND purpose = $2
      ORDER BY created_at DESC
      LIMIT 1`,
    [userId, purpose]
  );

  if (last.rows.length > 0) {
    const sentAt = new Date(last.rows[0].created_at).getTime();
    const waitMs = OTP_COOLDOWN_SECONDS * 1000 - (Date.now() - sentAt);

    if (waitMs > 0) {
      return { ok: false, waitSeconds: Math.ceil(waitMs / 1000) };
    }
  }

  const code = String(crypto.randomInt(0, 1000000)).padStart(6, "0");
  const codeHash = await bcrypt.hash(code, 8);
  const expiresAt = new Date(Date.now() + OTP_TTL_MINUTES * 60 * 1000);

  await pool.query(
    "DELETE FROM email_otps WHERE user_id = $1 AND purpose = $2",
    [userId, purpose]
  );

  await pool.query(
    `INSERT INTO email_otps (user_id, purpose, code_hash, expires_at)
     VALUES ($1, $2, $3, $4)`,
    [userId, purpose, codeHash, expiresAt]
  );

  return { ok: true, code };
}

// Returns { ok: true } or { ok: false, message }.
async function verifyOtp(pool, userId, purpose, code) {
  const cleanCode = String(code || "").trim();

  if (!/^\d{6}$/.test(cleanCode)) {
    return { ok: false, message: "Enter the 6-digit code from your email." };
  }

  const result = await pool.query(
    `SELECT id, code_hash, expires_at, attempts
       FROM email_otps
      WHERE user_id = $1 AND purpose = $2
      ORDER BY created_at DESC
      LIMIT 1`,
    [userId, purpose]
  );

  if (result.rows.length === 0) {
    return { ok: false, message: "No code is active. Ask for a new code." };
  }

  const otp = result.rows[0];

  if (new Date(otp.expires_at).getTime() <= Date.now()) {
    await pool.query("DELETE FROM email_otps WHERE id = $1", [otp.id]);
    return { ok: false, message: "This code expired. Ask for a new code." };
  }

  if (otp.attempts >= OTP_MAX_TRIES) {
    await pool.query("DELETE FROM email_otps WHERE id = $1", [otp.id]);
    return { ok: false, message: "Too many wrong tries. Ask for a new code." };
  }

  const match = await bcrypt.compare(cleanCode, otp.code_hash);

  if (!match) {
    await pool.query("UPDATE email_otps SET attempts = attempts + 1 WHERE id = $1", [
      otp.id,
    ]);
    return { ok: false, message: "Wrong code. Check the email and try again." };
  }

  await pool.query(
    "DELETE FROM email_otps WHERE user_id = $1 AND purpose = $2",
    [userId, purpose]
  );

  return { ok: true };
}

module.exports = {
  ensureOtpTable,
  createOtp,
  verifyOtp,
  OTP_TTL_MINUTES,
};
