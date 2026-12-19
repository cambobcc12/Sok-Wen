/**
 * Hidden Admin Dashboard Gmail Allowlist.
 * Only users signed in with one of these verified Google (Gmail) accounts
 * can see and open the Admin Panel.
 */
export const ADMIN_GMAIL_ALLOWLIST: readonly string[] = [
  'rokikacambo@gmail.com',
  'swen93562@gmail.com',
  'rovistarbot@gmail.com',
];

export function isAuthorizedAdminEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  const normalized = email.trim().toLowerCase();
  return ADMIN_GMAIL_ALLOWLIST.some((allowed) => allowed.toLowerCase() === normalized);
}
