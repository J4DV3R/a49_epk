import { createHmac, randomBytes } from 'node:crypto';
import { isIPv4, isIPv6 } from 'node:net';

/**
 * Hash de la IP con sal diaria (diseño 4.6): HMAC-SHA-256 con un secreto del servidor y la
 * fecha (UTC). La IP nunca se guarda en claro y el hash de un día no se puede relacionar con
 * el del día siguiente. Lo usan el rate limit (WP3) y la auditoría (WP4).
 */
export type IpHasher = (ip: string, now: Date) => string;

/** Los 8 grupos de 16 bits de una IPv6 (admite `::` y una IPv4 al final), o `null`. */
function ipv6Groups(ip: string): number[] | null {
  let text = ip;
  const tail = /:(\d+\.\d+\.\d+\.\d+)$/.exec(text);
  if (tail?.[1]) {
    const [a = 0, b = 0, c = 0, d = 0] = tail[1].split('.').map(Number);
    text = `${text.slice(0, tail.index)}:${((a << 8) | b).toString(16)}:${((c << 8) | d).toString(16)}`;
  }
  const halves = text.split('::');
  if (halves.length > 2) return null;
  const parse = (part: string | undefined) =>
    part ? part.split(':').map((group) => Number.parseInt(group, 16)) : [];
  const head = parse(halves[0]);
  const rest = parse(halves[1]);
  const fill = halves.length === 2 ? 8 - head.length - rest.length : 0;
  const groups = [...head, ...Array<number>(Math.max(fill, 0)).fill(0), ...rest];
  return groups.length === 8 && groups.every((g) => g >= 0 && g <= 0xffff) ? groups : null;
}

/**
 * Clave de red de una IP para el rate limit y la auditoría:
 * - IPv4: la dirección tal cual;
 * - IPv4 mapeada en IPv6 (`::ffff:a.b.c.d`): como IPv4;
 * - IPv6: su prefijo /64, porque un cliente suele tener un /64 entero y podría rotar la
 *   dirección para saltarse el límite.
 * Lo que no es una IP (p. ej., `unknown`) se usa tal cual.
 */
export function networkKey(address: string): string {
  const ip = address
    .trim()
    .replace(/^\[|\]$/g, '')
    .replace(/%.*$/, '');
  if (isIPv4(ip)) return ip;
  if (!isIPv6(ip)) return address;
  const groups = ipv6Groups(ip.toLowerCase());
  if (!groups) return address;
  const isMapped = groups.slice(0, 5).every((g) => g === 0) && groups[5] === 0xffff;
  if (isMapped) {
    const [hi = 0, lo = 0] = groups.slice(6);
    return [hi >> 8, hi & 0xff, lo >> 8, lo & 0xff].join('.');
  }
  return `${groups
    .slice(0, 4)
    .map((g) => g.toString(16))
    .join(':')}::/64`;
}

export function dailySalt(now: Date): string {
  return now.toISOString().slice(0, 10);
}

export function createIpHasher(secret: string): IpHasher {
  if (!secret) throw new Error('El secreto del hash de IP no puede estar vacío.');
  return (ip, now) =>
    createHmac('sha256', secret)
      .update(`${dailySalt(now)}|${ip}`)
      .digest('base64url');
}

/**
 * Hasher con un secreto aleatorio del proceso, para desarrollo sin `IP_HASH_SECRET`. Cada
 * instancia tiene su propio secreto, así que en producción el secreto debe estar definido.
 */
export function createEphemeralIpHasher(): IpHasher {
  return createIpHasher(randomBytes(32).toString('base64url'));
}
