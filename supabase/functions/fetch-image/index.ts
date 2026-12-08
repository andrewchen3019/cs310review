// Supabase Edge Function: fetch-image
//
// Browsers may only download a picture from another website if that website allows it,
// and most don't. This function downloads the picture on Supabase's side instead, where
// that browser rule doesn't apply, and saves it into the signed-in user's own folder in
// the organizer-images bucket. It returns the stored path; the page builds the public URL.
//
// Deploy: supabase functions deploy fetch-image   (see README.md)

import { createClient } from "npm:@supabase/supabase-js@2.45.4";

const BUCKET = "organizer-images";
const MAX_BYTES = 10 * 1024 * 1024;
const TYPES: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/gif": "gif",
  "image/webp": "webp",
};
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

class Refused extends Error {}

// Loopback, private, link-local, carrier-grade NAT, multicast and reserved ranges.
function isPrivateIp(ip: string): boolean {
  if (ip.includes(":")) {
    const v = ip.toLowerCase();
    return v === "::" || v === "::1" || v.startsWith("fc") || v.startsWith("fd") || v.startsWith("fe80") ||
      v.startsWith("::ffff:");
  }
  const p = ip.split(".").map(Number);
  if (p.length !== 4 || p.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return true;
  const [a, b] = p;
  return a === 0 || a === 10 || a === 127 || a >= 224 ||
    (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127);
}

// Only public http(s) addresses: never this server's own network.
async function checkUrl(raw: string): Promise<URL> {
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    throw new Refused("That isn't a web address");
  }
  if (u.protocol !== "https:" && u.protocol !== "http:") throw new Refused("Only web addresses can be fetched");
  if (u.username || u.password) throw new Refused("Address not allowed");
  const host = u.hostname.replace(/^\[|\]$/g, "");
  if (/^localhost$|\.localhost$|\.local$|\.internal$/i.test(host)) throw new Refused("Address not allowed");
  if (/^[\d.]+$/.test(host) || host.includes(":")) {
    if (isPrivateIp(host)) throw new Refused("Address not allowed");
    return u;
  }
  let ips: string[] = [];
  try {
    const [v4, v6] = await Promise.all([
      Deno.resolveDns(host, "A").catch(() => [] as string[]),
      Deno.resolveDns(host, "AAAA").catch(() => [] as string[]),
    ]);
    ips = [...v4, ...v6];
  } catch {
    // DNS lookups unavailable in this runtime: rely on the name checks above.
  }
  if (ips.some(isPrivateIp)) throw new Refused("Address not allowed");
  return u;
}

async function download(start: URL): Promise<{ bytes: Uint8Array; type: string }> {
  let url = start;
  for (let hop = 0; hop < 5; hop++) {
    const r = await fetch(url, {
      redirect: "manual",
      signal: AbortSignal.timeout(15000),
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; ReviewMapImageFetcher/1.0)",
        "Accept": "image/webp,image/png,image/jpeg,image/gif,image/*;q=0.8",
        // Many sites only serve pictures to their own pages.
        "Referer": url.origin + "/",
      },
    });
    const loc = r.headers.get("location");
    if (r.status >= 300 && r.status < 400 && loc) {
      await r.body?.cancel();
      url = await checkUrl(new URL(loc, url).href); // re-check every redirect
      continue;
    }
    if (!r.ok) throw new Refused(`The site refused (${r.status})`);
    const type = (r.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
    if (!TYPES[type]) {
      await r.body?.cancel();
      throw new Refused("That address isn't a PNG, JPEG, GIF or WebP picture");
    }
    if (Number(r.headers.get("content-length") || 0) > MAX_BYTES) {
      await r.body?.cancel();
      throw new Refused("The picture is larger than 10 MB");
    }
    const reader = r.body!.getReader();
    const chunks: Uint8Array[] = [];
    let size = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > MAX_BYTES) {
        await reader.cancel();
        throw new Refused("The picture is larger than 10 MB");
      }
      chunks.push(value);
    }
    const bytes = new Uint8Array(size);
    let at = 0;
    for (const c of chunks) {
      bytes.set(c, at);
      at += c.length;
    }
    return { bytes, type };
  }
  throw new Refused("Too many redirects");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "Use POST" }, 405);

  // Act as the signed-in user, so the bucket's own rules decide where they may save.
  const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: who } = await sb.auth.getUser(token);
  const user = who?.user;
  if (!user) return json({ error: "Sign in first" }, 401);

  let body: { url?: unknown };
  try {
    body = await req.json();
  } catch {
    return json({ error: "Bad request" }, 400);
  }
  const raw = typeof body.url === "string" ? body.url.trim() : "";
  if (!raw || raw.length > 2000) return json({ error: "Missing picture address" }, 400);

  try {
    const { bytes, type } = await download(await checkUrl(raw));
    const path = `${user.id}/${Date.now()}-${crypto.randomUUID().slice(0, 8)}.${TYPES[type]}`;
    const { error } = await sb.storage.from(BUCKET).upload(path, bytes, { contentType: type, upsert: false });
    if (error) return json({ error: "Couldn't save the picture: " + error.message }, 500);
    return json({ path });
  } catch (e) {
    if (!(e instanceof Refused)) console.error("fetch-image:", raw, e);
    const msg = e instanceof Refused ? e.message : "Couldn't download that picture";
    return json({ error: msg }, 422);
  }
});
