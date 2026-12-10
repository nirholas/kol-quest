/**
 * Public URL of a request that reached the app through a reverse proxy.
 *
 * In production the Next.js server runs inside Cloud Run behind the Cloudflare Worker in
 * deploy/cloudflare-proxy, so `request.url` carries the container's own host and port
 * (https://localhost:8080/...). The Worker sets X-Forwarded-Host and X-Forwarded-Proto to
 * what the visitor used. Anything that echoes the request URL to a client (the x402
 * payment requirement's `resource`, for one) must use the public URL instead.
 *
 * Forwarded headers are client-controllable, so a forwarded host is only honoured when it
 * is one of the configured public hosts. Anything else falls back to the configured site
 * URL. The Host header is never used.
 */

const DEFAULT_PUBLIC_ORIGIN = "https://kol.quest";

type Env = Record<string, string | undefined>;

function originOf(value: string | undefined): URL | null {
  if (!value) return null;
  try {
    const url = new URL(value.trim());
    return url.protocol === "https:" || url.protocol === "http:" ? url : null;
  } catch {
    return null;
  }
}

function firstValue(header: string | null): string {
  return (header ?? "").split(",")[0].trim().toLowerCase();
}

/** The site's canonical origin from configuration, e.g. https://kol.quest. */
export function configuredOrigin(env: Env = process.env): string {
  const candidates = [env.NEXT_PUBLIC_URL, env.NEXT_PUBLIC_BASE_URL, env.NEXT_PUBLIC_APP_URL, env.BETTER_AUTH_URL, env.NEXT_PUBLIC_BETTER_AUTH_URL];
  for (const candidate of candidates) {
    const url = originOf(candidate);
    if (url) return url.origin;
  }
  return DEFAULT_PUBLIC_ORIGIN;
}

function trustedHosts(env: Env): Set<string> {
  const hosts = new Set<string>([new URL(configuredOrigin(env)).host]);
  const listed = [env.NEXT_PUBLIC_URL, env.NEXT_PUBLIC_BASE_URL, env.NEXT_PUBLIC_APP_URL, env.BETTER_AUTH_URL, env.NEXT_PUBLIC_BETTER_AUTH_URL];
  listed.push(...(env.BETTER_AUTH_TRUSTED_ORIGINS ?? "").split(","));
  for (const value of listed) {
    const url = originOf(value);
    if (url) hosts.add(url.host);
  }
  return hosts;
}

/** The origin (scheme and host) the visitor used, restricted to the configured public hosts. */
export function publicOrigin(headers: Headers, env: Env = process.env): string {
  const host = firstValue(headers.get("x-forwarded-host"));
  const proto = firstValue(headers.get("x-forwarded-proto"));
  if (host && (proto === "https" || proto === "http") && trustedHosts(env).has(host)) {
    return `${proto}://${host}`;
  }
  return configuredOrigin(env);
}

/** `requestUrl` with its origin replaced by the public origin. Path and query are kept. */
export function publicRequestUrl(requestUrl: string, headers: Headers, env: Env = process.env): string {
  const url = new URL(requestUrl);
  return `${publicOrigin(headers, env)}${url.pathname}${url.search}`;
}
