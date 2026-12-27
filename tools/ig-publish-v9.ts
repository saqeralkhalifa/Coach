// Publishes one image post, one carousel or one reel to the Team Bahrain Triathlon Instagram account
// through the Instagram API. The access token lives only in the Edge Function secret IG_ACCESS_TOKEN.
// Callers must send the header x-publish-key, which matches private.ig_publish_key.
// Body: { image_url?, images?, caption, collaborators?: string[], source?, dry? }
// Reel (26 Dec 2026): { video_url, cover_url?, caption, collaborators?, source? } posts a reel that is also shown in the grid.
//   If Instagram is still processing the video after about 90 seconds the answer is { ok:false, pending:true, creation_id };
//   then call { action: "publish_container", creation_id, source?, caption? } to finish it.
// { action: "dry_reel", video_url, cover_url? } has Instagram process the video without publishing it (format check).
// Other actions: { action: "check_url", url } checks that an allowed image URL is live (used after a GitHub Pages push);
// { action: "recent", limit? } lists the account's newest posts (used to avoid posting twice in a day).
// Music (27 Dec 2026, Dr. Saqer's request): { action: "audio_search", search_query?, audio_type?: "music" | "original_sound", limit? }
//   lists songs from Instagram's library that Instagram allows for this account through the API (trending first when no
//   search_query). { action: "audio_info", audio_id } returns one track. A reel body may add audio_id, audio_volume (0-100,
//   default 100) and video_volume (0-100, default 0 when audio_id is given, so the built-in music is muted). If Instagram
//   refuses the song, the reel is posted with its own sound and the answer says audio: "refused" with audio_error.
import postgres from "https://deno.land/x/postgresjs@v3.4.5/mod.js";

const IG_USER_ID = "17841443102819404";
const ALLOWED_HOSTS = [
  "nvzdniisxdllohxfsjil.supabase.co",
  "rptntnofsuozxnmtzulk.supabase.co",
  "arabianmethod.com",
  "market.saqeralkhalifa.com",
  "saqeralkhalifa.com",
  "saqeralkhalifa.github.io",
];

const sql = postgres(Deno.env.get("SUPABASE_DB_URL")!, { prepare: false, max: 1 });

function token() {
  const t = (Deno.env.get("IG_ACCESS_TOKEN") || "").replace(/\s+/g, "").replace(/^["']|["']$/g, "");
  if (!t) throw new Error("IG_ACCESS_TOKEN secret is not set");
  return t;
}
function base() {
  return token().startsWith("IG") ? "https://graph.instagram.com/v23.0" : "https://graph.facebook.com/v23.0";
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

function allowed(u: string) {
  try {
    const url = new URL(u);
    return url.protocol === "https:" && ALLOWED_HOSTS.includes(url.hostname);
  } catch { return false; }
}

async function graph(path: string, params: Record<string, string>, method = "POST") {
  const qs = new URLSearchParams({ ...params, access_token: token() });
  const res = method === "GET"
    ? await fetch(`${base()}/${path}?${qs}`)
    : await fetch(`${base()}/${path}`, { method, body: qs });
  const data = await res.json();
  if (!res.ok || data.error) throw new Error(data?.error?.message || `HTTP ${res.status}`);
  return data;
}

async function waitReady(id: string, tries = 20) {
  for (let i = 0; i < tries; i++) {
    const s = await graph(id, { fields: "status_code" }, "GET");
    if (s.status_code === "FINISHED") return;
    if (s.status_code === "ERROR" || s.status_code === "EXPIRED") throw new Error(`Container ${s.status_code}`);
    await new Promise((r) => setTimeout(r, 3000));
  }
  throw new Error("Container not ready in time");
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "POST only" }, 405);
  const key = req.headers.get("x-publish-key") || "";
  const [{ ok }] = await sql`select private.ig_check_key(${key}) as ok`;
  if (!ok) return json({ error: "unauthorized" }, 401);

  let body: any;
  try { body = await req.json(); } catch { return json({ error: "invalid JSON" }, 400); }

  if (body.action === "check_url") {
    if (!allowed(String(body.url || ""))) return json({ ok: false, error: "host not allowed" }, 400);
    try {
      const r = await fetch(String(body.url), { method: "GET", headers: { "Cache-Control": "no-cache" } });
      const buf = await r.arrayBuffer();
      return json({ ok: r.ok, status: r.status, type: r.headers.get("content-type"), bytes: buf.byteLength });
    } catch (e) {
      return json({ ok: false, error: (e as Error).message }, 502);
    }
  }

  if (body.action === "recent") {
    try {
      const d = await graph(`${IG_USER_ID}/media`, { fields: "id,timestamp,permalink,caption", limit: String(Math.min(Number(body.limit) || 3, 10)) }, "GET");
      return json({ ok: true, media: (d.data || []).map((m: any) => ({ id: m.id, timestamp: m.timestamp, permalink: m.permalink, caption_start: (m.caption || "").slice(0, 120) })) });
    } catch (e) {
      return json({ ok: false, error: (e as Error).message }, 502);
    }
  }

  if (body.action === "audio_search") {
    try {
      const p: Record<string, string> = { user_id: IG_USER_ID, audio_type: body.audio_type === "original_sound" ? "original_sound" : "music" };
      if (body.search_query) p.search_query = String(body.search_query).slice(0, 100);
      const d = await graph("ig_audio", p, "GET");
      const raw = Array.isArray(d.data) ? d.data : (Array.isArray(d.audio) ? d.audio : (Array.isArray(d.results) ? d.results : []));
      const list = raw.slice(0, Math.min(Number(body.limit) || 25, 50));
      // when Instagram returns nothing, say which fields it did return (never the paging links, which hold the token)
      const shape = list.length ? undefined : Object.fromEntries(Object.entries(d).filter(([k]) => k !== "paging").map(([k, v]) => [k, Array.isArray(v) ? `array(${v.length})` : typeof v]));
      return json({ ok: true, count: list.length, audio: list, shape });
    } catch (e) {
      return json({ ok: false, error: (e as Error).message }, 502);
    }
  }

  if (body.action === "audio_info") {
    const id = String(body.audio_id || "").replace(/[^0-9]/g, "");
    if (!id) return json({ ok: false, error: "audio_id missing" }, 400);
    try {
      return json({ ok: true, audio: await graph(id, { user_id: IG_USER_ID }, "GET") });
    } catch (e) {
      return json({ ok: false, error: (e as Error).message }, 502);
    }
  }

  async function publishAndLog(creation: string, kind: string, caption: string, collab: string, collabError: string | null, extra: Record<string, unknown> = {}) {
    const pub = await graph(`${IG_USER_ID}/media_publish`, { creation_id: creation });
    const info = await graph(pub.id, { fields: "permalink" }, "GET");
    const notes = [collabError ? "collaborator refused: " + collabError : "", extra.audio_error ? "audio refused: " + extra.audio_error : ""].filter(Boolean).join("; ");
    await sql`insert into private.ig_publish_log (source, kind, caption_start, media_id, permalink, error)
      values (${body.source || null}, ${kind}, ${caption.slice(0, 80)}, ${pub.id}, ${info.permalink || null}, ${notes || null})`;
    return json({ ok: true, kind, media_id: pub.id, permalink: info.permalink, collab, collab_error: collabError, ...extra });
  }

  if (body.action === "publish_container") {
    const id = String(body.creation_id || "").replace(/[^0-9]/g, "");
    if (!id) return json({ ok: false, error: "creation_id missing" }, 400);
    try {
      await waitReady(id, 30);
      return await publishAndLog(id, "reel", String(body.caption || ""), String(body.collab || "unknown"), null,
        body.audio ? { audio: String(body.audio), audio_id: body.audio_id || null } : {});
    } catch (e) {
      return json({ ok: false, creation_id: id, error: (e as Error).message }, 502);
    }
  }

  if (body.video_url || body.action === "dry_reel") {
    const video = String(body.video_url || "");
    const cover = body.cover_url ? String(body.cover_url) : "";
    const caption: string = (body.caption || "").toString();
    if (!allowed(video) || (cover && !allowed(cover))) return json({ error: "video or cover host not allowed" }, 400);
    if (caption.length > 2200) return json({ error: "caption longer than 2200 characters" }, 400);
    const collaborators: string[] = Array.isArray(body.collaborators) ? body.collaborators.slice(0, 3).map((c: string) => String(c).replace(/[^A-Za-z0-9._]/g, "")).filter(Boolean) : [];
    const dry = body.action === "dry_reel";
    const audioId = String(body.audio_id || "").replace(/[^0-9]/g, "");
    const vol = (v: unknown, d: number) => String(Math.max(0, Math.min(100, Number.isFinite(Number(v)) && v !== null && v !== undefined && v !== "" ? Math.round(Number(v)) : d)));
    const wantCollab = collaborators.length > 0 && !dry;
    let collab = "none";
    let collabError: string | null = null;
    let audio = audioId ? "requested" : "none";
    let audioError: string | null = null;
    async function reelContainer(withCollab: boolean, withAudio: boolean): Promise<string> {
      const p: Record<string, string> = { media_type: "REELS", video_url: video, share_to_feed: "true" };
      if (!dry) p.caption = caption;
      if (cover) p.cover_url = cover;
      if (withCollab) p.collaborators = JSON.stringify(collaborators);
      if (withAudio) p.audio_configuration = JSON.stringify({ audio_id: audioId, audio_volume: Number(vol(body.audio_volume, 100)), video_volume: Number(vol(body.video_volume, 0)) });
      const c = await graph(`${IG_USER_ID}/media`, p);
      return c.id;
    }
    // try with everything asked for, then drop the song, then the collaborator, so the post still goes out
    const combos: [boolean, boolean][] = [];
    for (const c of wantCollab ? [true, false] : [false]) for (const a of audioId ? [true, false] : [false]) combos.push([c, a]);
    let creation = "";
    let used: [boolean, boolean] = [false, false];
    try {
      const errs = new Map<string, string>();
      let lastErr: Error | null = null;
      for (const [c, a] of combos) {
        try {
          creation = await reelContainer(c, a);
          used = [c, a];
          lastErr = null;
          break;
        } catch (e) {
          lastErr = e as Error;
          errs.set(`${c}${a}`, lastErr.message);
        }
      }
      if (lastErr) throw lastErr;
      collab = wantCollab ? (used[0] ? "sent" : "refused") : "none";
      collabError = wantCollab && !used[0] ? (errs.get("truefalse") || errs.get("truetrue") || null) : null;
      audio = audioId ? (used[1] ? "attached" : "refused") : "none";
      audioError = audioId && !used[1] ? (errs.get(`${used[0]}true`) || null) : null;
      try {
        await waitReady(creation, 30);
      } catch (e) {
        const msg = (e as Error).message;
        if (msg === "Container not ready in time") return json({ ok: false, pending: true, creation_id: creation, collab, collab_error: collabError, audio, audio_error: audioError, dry }, 202);
        if (used[1] && msg.startsWith("Container ")) {  // Instagram failed to process the reel with the song: once more without it
          audio = "refused"; audioError = "processing " + msg;
          creation = await reelContainer(used[0], false);
          await waitReady(creation, 30);
        } else throw e;
      }
      const extra = audioId ? { audio, audio_id: audioId, audio_error: audioError } : {};
      if (dry) return json({ ok: true, dry: true, creation_id: creation, status: "FINISHED", ...extra });
      return await publishAndLog(creation, "reel", caption, collab, collabError, extra);
    } catch (e) {
      const msg = (e as Error).message;
      if (!dry) await sql`insert into private.ig_publish_log (source, kind, caption_start, error)
        values (${body.source || null}, ${"reel"}, ${caption.slice(0, 80)}, ${msg})`;
      return json({ ok: false, creation_id: creation || null, error: msg, dry, audio, audio_error: audioError }, 502);
    }
  }

  const images: string[] = body.images?.length ? body.images : (body.image_url ? [body.image_url] : []);
  const caption: string = (body.caption || "").toString();
  if (!images.length || images.length > 10) return json({ error: "give image_url or 1 to 10 images" }, 400);
  if (!images.every(allowed)) return json({ error: "image host not allowed" }, 400);
  if (caption.length > 2200) return json({ error: "caption longer than 2200 characters" }, 400);
  const collaborators: string[] = Array.isArray(body.collaborators) ? body.collaborators.slice(0, 3).map((c: string) => String(c).replace(/[^A-Za-z0-9._]/g, "")).filter(Boolean) : [];

  if (body.dry) {
    try {
      const me = await graph(IG_USER_ID, { fields: "username" }, "GET");
      return json({ ok: true, dry: true, account: me.username, host: base().includes("instagram") ? "instagram" : "facebook", token_length: token().length, images: images.length });
    } catch (e) {
      return json({ ok: false, dry: true, error: (e as Error).message }, 502);
    }
  }

  const kind = images.length === 1 ? "image" : "carousel";
  let collab = collaborators.length ? "requested" : "none";
  let collabError: string | null = null;
  try {
    // Create the post container; if Instagram refuses the collaborator (private account, collabs off), retry without it.
    async function container(withCollab: boolean): Promise<string> {
      const extra = withCollab && collaborators.length ? { collaborators: JSON.stringify(collaborators) } : {};
      if (kind === "image") {
        const c = await graph(`${IG_USER_ID}/media`, { image_url: images[0], caption, ...extra });
        return c.id;
      }
      const children: string[] = [];
      for (const u of images) {
        const c = await graph(`${IG_USER_ID}/media`, { image_url: u, is_carousel_item: "true" });
        await waitReady(c.id);
        children.push(c.id);
      }
      const c = await graph(`${IG_USER_ID}/media`, { media_type: "CAROUSEL", children: children.join(","), caption, ...extra });
      return c.id;
    }
    let creation: string;
    try {
      creation = await container(true);
      if (collaborators.length) collab = "sent";
    } catch (e) {
      if (!collaborators.length) throw e;
      collabError = (e as Error).message;
      creation = await container(false);
      collab = "refused";
    }
    await waitReady(creation);
    const pub = await graph(`${IG_USER_ID}/media_publish`, { creation_id: creation });
    const info = await graph(pub.id, { fields: "permalink" }, "GET");
    await sql`insert into private.ig_publish_log (source, kind, caption_start, media_id, permalink, error)
      values (${body.source || null}, ${kind}, ${caption.slice(0, 80)}, ${pub.id}, ${info.permalink || null}, ${collabError ? "collaborator refused: " + collabError : null})`;
    return json({ ok: true, media_id: pub.id, permalink: info.permalink, collab, collab_error: collabError });
  } catch (e) {
    const msg = (e as Error).message;
    await sql`insert into private.ig_publish_log (source, kind, caption_start, error)
      values (${body.source || null}, ${kind}, ${caption.slice(0, 80)}, ${msg})`;
    return json({ ok: false, error: msg }, 502);
  }
});

