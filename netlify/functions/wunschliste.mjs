// Netlify Function: speichert, welche Geschenke schon reserviert sind.
// Daten liegen in Netlify Blobs (Store "wunschliste"), ein Eintrag pro Geschenk-ID.
// Ansehen/Löschen: Netlify-Dashboard → dein Projekt → Blobs → "wunschliste".
import { getStore } from "@netlify/blobs";

const headers = { "content-type": "application/json", "cache-control": "no-store" };
const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers });
const validId = (id) => typeof id === "string" && /^[a-z0-9-]{1,60}$/.test(id);

export default async (req) => {
  const store = getStore({ name: "wunschliste", consistency: "strong" });

  if (req.method === "GET") {
    const { blobs } = await store.list();
    // Nur die IDs rausgeben – keine Namen, keine Tokens
    return json({ claimed: blobs.map((b) => b.key) });
  }

  let body;
  try { body = await req.json(); } catch { return json({ error: "Ungültige Anfrage" }, 400); }
  const id = body?.id;
  const token = String(body?.token || "").slice(0, 80);
  if (!validId(id) || !token) return json({ error: "Ungültige Anfrage" }, 400);

  if (req.method === "POST") {
    if (await store.get(id)) return json({ error: "Schon vergeben" }, 409);
    const name = String(body?.name || "").slice(0, 60);
    const res = await store.setJSON(id, { name, token, at: new Date().toISOString() }, { onlyIfNew: true });
    if (res && res.modified === false) return json({ error: "Schon vergeben" }, 409);
    return json({ ok: true });
  }

  if (req.method === "DELETE") {
    const entry = await store.get(id, { type: "json" });
    if (!entry) return json({ ok: true });
    if (entry.token !== token) return json({ error: "Nicht erlaubt" }, 403);
    await store.delete(id);
    return json({ ok: true });
  }

  return json({ error: "Methode nicht erlaubt" }, 405);
};

export const config = { path: "/api/wunschliste" };
