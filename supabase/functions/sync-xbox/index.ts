import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const headers = {
  "Access-Control-Allow-Origin": Deno.env.get("ALLOWED_ORIGIN") ?? "https://your-domain.example",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-sync-secret",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json"
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers });
  if (req.method !== "POST") return new Response(JSON.stringify({ error: "POST required" }), { status: 405, headers });

  const secret = Deno.env.get("SYNC_SECRET");
  if (!secret || req.headers.get("x-sync-secret") !== secret) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401, headers });
  }

  const sourceUrl = Deno.env.get("XBOX_DEALS_API_URL");
  const apiKey = Deno.env.get("XBOX_DEALS_API_KEY");
  const sourceName = Deno.env.get("XBOX_DEALS_SOURCE_NAME") ?? "configured-xbox-provider";
  if (!sourceUrl || !apiKey) {
    return new Response(JSON.stringify({
      success: false,
      status: "not_configured",
      message: "No Xbox data provider is configured. Connect an authorized Xbox catalog or affiliate feed; this function deliberately does not invent Xbox offers."
    }), { status: 503, headers });
  }

  // Provider-specific mapping must be implemented against the provider's documented contract.
  // This generic adapter expects { deals: [{ externalId,title,price,regularPrice,currency,url,imageUrl,discountPercent }] }.
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const run = await db.from("ingestion_runs").insert({ source: sourceName, status: "running" }).select("id").single();
  try {
    const upstream = await fetch(sourceUrl, { headers: { Authorization: `Bearer ${apiKey}`, Accept: "application/json" } });
    if (!upstream.ok) throw new Error(`Xbox provider returned HTTP ${upstream.status}`);
    const payload = await upstream.json();
    if (!Array.isArray(payload.deals)) throw new Error("Provider response must contain a deals array.");
    // No generic upsert is attempted until the provider's actual response schema is mapped and reviewed.
    await db.from("ingestion_runs").update({
      status: "failed",
      error_message: "Provider reachable, but its response has not yet been mapped to the normalized offer schema.",
      records_processed: 0, finished_at: new Date().toISOString()
    }).eq("id", run.data.id);
    return new Response(JSON.stringify({ success: false, message: "Provider connected. Implement and test its documented field mapping before enabling ingestion." }), { status: 501, headers });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Xbox sync failed";
    if (run.data?.id) await db.from("ingestion_runs").update({
      status: "failed", error_message: message, finished_at: new Date().toISOString()
    }).eq("id", run.data.id);
    return new Response(JSON.stringify({ success: false, error: message }), { status: 502, headers });
  }
});
