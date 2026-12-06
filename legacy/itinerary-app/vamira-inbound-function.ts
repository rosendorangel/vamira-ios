// Supabase Edge Function: "inbound"
// Receives a forwarded confirmation email (from the inbound-email provider webhook),
// identifies the user by the sender's email, parses it with Gemini, and files it into
// that user's trip. Protected by an INBOUND_TOKEN query param (set verify_jwt = false).

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const MONTHFULL = ["January","February","March","April","May","June","July","August","September","October","November","December"];
const WK = ["Sun","Mon","Tue","Wed","Thu","Fri","Sat"];
const TYPES = ["flight","hotel","food","tour","train","car","event"];

function reservationToItem(r: any) {
  if (!r || (!r.title && !r.type && !r.date)) return null;
  const t = TYPES.includes(r.type) ? r.type : "event";
  let dateObj: Date | null = null;
  if (r.date && /^\d{4}-\d{2}-\d{2}/.test(r.date)) {
    const p = String(r.date).split("-");
    dateObj = new Date(+p[0], +p[1] - 1, +String(p[2]).slice(0, 2));
  }
  let hr = "—", ap = "", mins = 1440;
  if (r.time && /^\d{1,2}:\d{2}/.test(r.time)) {
    const p = String(r.time).split(":");
    const h = +p[0]; const mn = String(p[1]).slice(0, 2);
    ap = h < 12 ? "AM" : "PM"; let h12 = h % 12; if (h12 === 0) h12 = 12;
    hr = h12 + ":" + mn; mins = h * 60 + (+mn);
  }
  const det: any = {};
  if (r.confirmation) det.Confirmation = r.confirmation;
  if (dateObj) det.Date = dateObj.getDate() + " " + MONTHFULL[dateObj.getMonth()];
  if (r.time && hr !== "—") det.Time = hr + " " + ap;
  if (r.address) det.Address = r.address;
  if (r.phone) det.Phone = r.phone;
  if (r.notes) det.Notes = r.notes;
  det.Source = "Forwarded email";
  const sl = [t.charAt(0).toUpperCase() + t.slice(1), r.address ? String(r.address).split(",")[0] : ""].filter(Boolean).join(" · ").slice(0, 46) || "Tap to review";
  const item: any = { t, dateObj: dateObj ? dateObj.getTime() : null, mins, hr, ap, tt: r.title || "Reservation", sl, chip: ["ok", "Added"], when: [det.Date, det.Time].filter(Boolean).join(" · ") || "Details inside", det, passes: [] };
  if ((t === "flight" || t === "train") && r.from_code && r.to_code) {
    item.route = { from: r.from_code, fc: r.from_code, ft: det.Time || "", to: r.to_code, tc: r.to_code, tt: "" };
  }
  return item;
}

function mergeIntoDays(days: any[], item: any) {
  const key = item.dateObj ? item.dateObj : Infinity;
  let day = days.find((d) => d._key === key);
  if (!day) {
    const dt = item.dateObj ? new Date(item.dateObj) : null;
    day = dt
      ? { _key: key, d: dt.getDate() + " " + MONTHFULL[dt.getMonth()], lbl: WK[dt.getDay()], sub: "", items: [] }
      : { _key: key, d: "Unscheduled", lbl: "—", sub: "add a date", items: [] };
    days.push(day);
  }
  day.items.push(item);
  day.items.sort((a: any, b: any) => (a.mins || 0) - (b.mins || 0));
  days.sort((a: any, b: any) => a._key - b._key);
  return days;
}

async function geminiParse(text: string, key: string) {
  const prompt =
    "You are a travel assistant. Extract the reservation from the email below and return ONLY a JSON object with these fields " +
    "(use null if unknown): type (one of: flight, hotel, food, tour, train, car, event), title, date (YYYY-MM-DD), time (HH:MM 24h), " +
    "confirmation, address, phone, from_code, to_code, notes.\n\nEMAIL:\n" + text.slice(0, 8000);
  const url = "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=" + key;
  const res = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], generationConfig: { responseMimeType: "application/json", temperature: 0 } }),
  });
  const data = await res.json();
  const out = data?.candidates?.[0]?.content?.parts?.[0]?.text || "{}";
  console.log("GEMINI status", res.status, "raw", JSON.stringify(data).slice(0, 500), "out", out.slice(0, 300));
  try { return JSON.parse(out); } catch { return {}; }
}

const GATE = "VLVar0sbVGQJgjcnSTHrIezL3hPcU-lX"; // shared gate token for the inbound webhook URL

Deno.serve(async (req) => {
  const url = new URL(req.url);
  if (url.searchParams.get("token") !== GATE) {
    return new Response("forbidden", { status: 403 });
  }
  try {
    const p = await req.json();
    const fromRaw = p?.FromFull?.Email || p.From || p.sender || p?.envelope?.from || p.from || "";
    const body = p.TextBody || p["body-plain"] || p.plain || p.text || p.StrippedTextReply || "";
    const sender = (String(fromRaw).match(/[\w.+-]+@[\w.-]+/) || [""])[0].toLowerCase();
    if (!sender || !body) return Response.json({ ok: false, reason: "missing sender or body" });

    const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

    // find the user by their email (the address they forwarded from)
    const { data: list } = await sb.auth.admin.listUsers();
    const user = list?.users?.find((u: any) => (u.email || "").toLowerCase() === sender);
    if (!user) return Response.json({ ok: false, reason: "no account for " + sender });

    console.log("INBOUND sender", sender, "bodyLen", body.length, "keySet", !!Deno.env.get("GEMINI_KEY"));
    const r = await geminiParse(body, Deno.env.get("GEMINI_KEY")!);
    console.log("PARSED reservation", JSON.stringify(r));
    const item = reservationToItem(r);
    if (!item) return Response.json({ ok: false, reason: "could not parse" });

    const { data: row } = await sb.from("trips").select("data").eq("user_id", user.id).maybeSingle();
    const tripData = (row && row.data) ? row.data : { name: "My Trip", days: [] };
    tripData.days = mergeIntoDays(tripData.days || [], item);

    await sb.from("trips").upsert({ user_id: user.id, data: tripData, updated_at: new Date().toISOString() });
    return Response.json({ ok: true, added: item.tt });
  } catch (e) {
    return Response.json({ ok: false, error: String(e) }, { status: 500 });
  }
});
