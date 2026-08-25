import "server-only";

// Common disposable/temporary email provider domains to block during signup
const DISPOSABLE_DOMAINS = new Set([
  "tempmail.com",
  "mailinator.com",
  "10minutemail.com",
  "guerrillamail.com",
  "dispostable.com",
  "trashmail.com",
  "yopmail.com",
  "getairmail.com",
  "sharklasers.com",
  "temp-mail.org",
  "fakeinbox.com",
  "throwawaymail.com",
  "mytemp.email",
]);

/**
 * Checks if an email address belongs to a known temporary/disposable domain.
 */
export function isDisposableEmail(email: string): boolean {
  if (!email || !email.includes("@")) return false;
  const domain = email.split("@")[1]?.toLowerCase().trim();
  return domain ? DISPOSABLE_DOMAINS.has(domain) : false;
}
