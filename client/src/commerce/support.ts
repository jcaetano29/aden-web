export interface SupportDestination {
  readonly href: string;
  readonly hostname: string;
}

/** Public, build-time destination only. No account or payment state lives here. */
export function getSupportDestination(): SupportDestination | null {
  return resolveSupportDestination(import.meta.env.VITE_SUPPORT_URL);
}

export function resolveSupportDestination(value: unknown): SupportDestination | null {
  if (typeof value !== 'string') return null;
  // URL() otherwise normalizes controls and backslashes, concealing mistakes.
  if (/[\u0000-\u001f\u007f\\]/.test(value) || /%(?:0[0-9a-f]|1[0-9a-f]|7f)/i.test(value)) return null;
  const candidate = value.trim();
  const authority = /^https:\/\/([^/?#]+)/i.exec(candidate)?.[1];
  if (!authority || authority.includes('@')) return null;
  try {
    const url = new URL(candidate);
    if (url.protocol !== 'https:' || !url.hostname || url.username || url.password) return null;
    return { href: url.href, hostname: url.hostname };
  } catch {
    return null;
  }
}
