// Email checks for signup.
// 1. Basic format check.
// 2. Block temporary email domains.
// 3. Check that the domain has a mail server (DNS MX record).

const dns = require("dns").promises;

const EMAIL_RE =
  /^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)+$/;

const DISPOSABLE_DOMAINS = new Set([
  "mailinator.com",
  "guerrillamail.com",
  "guerrillamail.net",
  "guerrillamail.org",
  "guerrillamail.de",
  "guerrillamailblock.com",
  "sharklasers.com",
  "grr.la",
  "10minutemail.com",
  "10minutemail.net",
  "tempmail.com",
  "temp-mail.org",
  "temp-mail.io",
  "tempail.com",
  "throwawaymail.com",
  "yopmail.com",
  "yopmail.fr",
  "yopmail.net",
  "trashmail.com",
  "trashmail.org",
  "maildrop.cc",
  "getnada.com",
  "getnada.cc",
  "nada.email",
  "fakeinbox.com",
  "mintemail.com",
  "mailcatch.com",
  "spam4.me",
  "dispostable.com",
  "mailnesia.com",
  "mytemp.email",
  "mohmal.com",
  "emailondeck.com",
  "burnermail.io",
  "inboxkitten.com",
  "mail.tm",
  "cock.li",
  "tempr.email",
  "discard.email",
  "mailnull.com",
  "spamgourmet.com",
  "33mail.com",
  "harakirimail.com",
  "mailsac.com",
  "mail7.io",
  "mailpoof.com",
]);

const cache = new Map();
const CACHE_MS = 10 * 60 * 1000;

function normalizeEmail(email) {
  return String(email || "").trim().toLowerCase();
}

async function domainCanReceiveMail(domain) {
  const hit = cache.get(domain);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.ok;

  let ok = false;

  try {
    const mx = await dns.resolveMx(domain);
    ok = Array.isArray(mx) && mx.length > 0;
  } catch (error) {
    const code = error && error.code;
    if (code === "ENOTFOUND" || code === "ENODATA") {
      ok = false;
    } else {
      // Some domains accept mail through an A record. Check that too.
      try {
        const a = await dns.resolve(domain);
        ok = Array.isArray(a) && a.length > 0;
      } catch {
        ok = false;
      }
    }
  }

  cache.set(domain, { ok, at: Date.now() });
  return ok;
}

async function validateEmail(email) {
  const normalized = normalizeEmail(email);

  if (!normalized) {
    return { ok: false, message: "Email is required" };
  }

  if (normalized.length > 254) {
    return { ok: false, message: "Email address is too long" };
  }

  if (!EMAIL_RE.test(normalized)) {
    return { ok: false, message: "Enter a valid email address" };
  }

  const [local, domain] = normalized.split("@");

  if (
    local.length > 64 ||
    local.startsWith(".") ||
    local.endsWith(".") ||
    local.includes("..") ||
    !domain.includes(".")
  ) {
    return { ok: false, message: "Enter a valid email address" };
  }

  if (DISPOSABLE_DOMAINS.has(domain)) {
    return {
      ok: false,
      message:
        "Use a permanent email address. Temporary email domains are not allowed.",
    };
  }

  const hasMailServer = await domainCanReceiveMail(domain);

  if (!hasMailServer) {
    return {
      ok: false,
      message: "This email domain cannot receive mail. Check the address.",
    };
  }

  return { ok: true, email: normalized };
}

module.exports = { validateEmail, normalizeEmail };
