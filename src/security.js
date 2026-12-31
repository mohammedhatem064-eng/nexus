import { createHash, timingSafeEqual } from 'node:crypto';

function digest(value) {
  return createHash('sha256').update(value).digest();
}

export function validateAuth(auth) {
  if (auth == null) return null;
  if (typeof auth.user !== 'string' || !auth.user.trim() ||
      typeof auth.password !== 'string' || auth.password.length < 16) {
    throw new Error('NEXUS_AUTH_USER and a NEXUS_AUTH_PASSWORD of at least 16 characters are required together.');
  }
  return { user: auth.user, password: auth.password };
}

export function isAuthorized(header, auth) {
  if (!auth) return true;
  if (typeof header !== 'string' || !header.startsWith('Basic ')) return false;
  let decoded;
  try {
    const encoded = header.slice(6);
    decoded = Buffer.from(encoded, 'base64').toString('utf8');
    if (Buffer.from(decoded, 'utf8').toString('base64') !== encoded) return false;
  } catch {
    return false;
  }
  const separator = decoded.indexOf(':');
  if (separator < 1) return false;
  const user = decoded.slice(0, separator);
  const password = decoded.slice(separator + 1);
  return timingSafeEqual(digest(user), digest(auth.user)) &&
    timingSafeEqual(digest(password), digest(auth.password));
}

export function isLoopbackHost(host) {
  return ['127.0.0.1', '::1', 'localhost'].includes(String(host).toLowerCase());
}

export function assertSafeBinding(host, auth) {
  auth = validateAuth(auth);
  if (!isLoopbackHost(host) && !auth) {
    throw new Error('Refusing remote bind without NEXUS_AUTH_USER and NEXUS_AUTH_PASSWORD. Configure both, use a password of at least 16 characters, and place NEXUS behind HTTPS.');
  }
}

export function createAuthRateLimiter({ limit = 10, windowMs = 5 * 60_000, maxKeys = 10_000 } = {}) {
  const failures = new Map();
  return {
    blocked(key, now = Date.now()) {
      const record = failures.get(key);
      if (!record || record.until <= now) {
        failures.delete(key);
        return false;
      }
      return record.count >= limit;
    },
    fail(key, now = Date.now()) {
      let record = failures.get(key);
      if (!record || record.until <= now) record = { count:0, until:now + windowMs };
      record.count++;
      failures.delete(key);
      failures.set(key, record);
      if (failures.size > maxKeys) failures.delete(failures.keys().next().value);
    },
    succeed(key) { failures.delete(key); },
  };
}

export function setSecurityHeaders(res) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Permissions-Policy', 'camera=(self), microphone=(self), display-capture=(self)');
}
