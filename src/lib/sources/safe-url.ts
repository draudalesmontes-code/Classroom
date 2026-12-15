import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { UserError } from "../errors";

export type ResolvedAddress = { address: string };
export type ResolveHost = (hostname: string) => Promise<ResolvedAddress[]>;

const BLOCKED_HOSTS = new Set([
  "localhost",
  "localhost.localdomain",
  "metadata",
  "metadata.google.internal",
  "instance-data",
]);

export async function assertPublicHttpsUrl(raw: string, resolve: ResolveHost = defaultResolve): Promise<string> {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    throw new UserError("That link is not a valid URL.");
  }
  if (url.protocol !== "https:") throw new UserError("Links need to start with https.");
  if (url.username || url.password) throw new UserError("Remove the username and password from the link.");
  if (url.port && url.port !== "443") throw new UserError("Links need to use the standard https port.");
  const host = url.hostname.replace(/\.+$/, "").toLowerCase();
  if (!host) throw new UserError("That link is missing a host.");
  if (BLOCKED_HOSTS.has(host) || host.endsWith(".local") || host.endsWith(".localhost") || host.endsWith(".internal") || host.endsWith(".localdomain")) {
    throw new UserError("That link points at a private address. Paste a public page.");
  }
  if (/^\d+$/.test(host) || (/^[\d.]+$/.test(host) && isIP(host) === 0)) {
    throw new UserError("That link points at a private address. Paste a public page.");
  }
  if (isIP(host)) {
    if (isPrivateAddress(host)) throw new UserError("That link points at a private address. Paste a public page.");
  } else {
    let records: ResolvedAddress[];
    try {
      records = await resolve(host);
    } catch {
      throw new UserError("Couldn't find that host. Check the link and try again.");
    }
    if (records.length === 0 || records.some((record) => isPrivateAddress(record.address))) {
      throw new UserError("That link points at a private address. Paste a public page.");
    }
  }
  url.hash = "";
  return url.href;
}

export function isPrivateAddress(address: string): boolean {
  const ip = address.toLowerCase().split("%")[0] ?? "";
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(ip);
  if (mapped?.[1]) return isPrivateAddress(mapped[1]);
  if (ip.includes(":")) {
    if (ip === "::" || ip === "::1") return true;
    if (ip.startsWith("fc") || ip.startsWith("fd")) return true;
    if (/^fe[89ab]/.test(ip)) return true;
    if (ip.startsWith("ff")) return true;
    if (ip.startsWith("2001:db8")) return true;
    return false;
  }
  const parts = ip.split(".").map((part) => Number(part));
  if (parts.length !== 4 || parts.some((part) => !Number.isInteger(part) || part < 0 || part > 255)) return true;
  const a = parts[0] ?? 0;
  const b = parts[1] ?? 0;
  const c = parts[2] ?? 0;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 192 && b === 0 && (c === 0 || c === 2)) return true;
  if (a === 198 && (b === 18 || b === 19)) return true;
  if (a === 198 && b === 51 && c === 100) return true;
  if (a === 203 && b === 0 && c === 113) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  if (a >= 224) return true;
  return false;
}

async function defaultResolve(hostname: string): Promise<ResolvedAddress[]> {
  const records = await lookup(hostname, { all: true, verbatim: true });
  return records.map((record) => ({ address: record.address }));
}
