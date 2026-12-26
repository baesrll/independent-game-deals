import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { parseFeatured } from "./parse.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": Deno.env.get("ALLOWED_ORIGIN") ?? "https://your-domain.example",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-sync-secret",
  "Access-Control-Allow-Methods": "POST, OPTIONS"
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

function slugify(value: string) {
  return value.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 90);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "POST required" }, 405);

  const secret = Deno.env.get("SYNC_SECRET");
  if (!secret || req.headers.get("x-sync-secret") !== secret) return json({ error: "Unauthorized" }, 401);

  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const db = createClient(supabaseUrl, serviceKey);
  const run = await db.from("ingestion_runs").insert({ source: "steam-featured", status: "running" }).select("id").single();
  if (run.error) return json({ error: run.error.message }, 500);

  let processed = 0;
  let failed = 0;
  try {
    const country = Deno.env.get("STEAM_COUNTRY") ?? "US";
    const language = Deno.env.get("STEAM_LANGUAGE") ?? "english";
    const endpoint = `https://store.steampowered.com/api/featuredcategories/?cc=${encodeURIComponent(country)}&l=${encodeURIComponent(language)}`;
    const response = await fetch(endpoint, { headers: { "User-Agent": "IndependentGameDeals/0.1 contact: admin" } });
    if (!response.ok) throw new Error(`Steam storefront returned HTTP ${response.status}`);
    const payload = await response.json();

    // Steam's featured categories response is a storefront feed, not a guaranteed complete catalog.
    const { offers, fullPrice } = parseFeatured(payload, country);

    const { data: store, error: storeError } = await db.from("stores").select("id").eq("code", "steam").single();
    if (storeError || !store) throw new Error("Steam store row is missing. Apply the initial migration.");

    for (const item of offers) {
      try {
        const slug = `${slugify(item.title)}-${item.appId}`;
        const url = `https://store.steampowered.com/app/${encodeURIComponent(item.appId)}/`;
        const checkedAt = new Date().toISOString();

        const { data: game, error: gameError } = await db.from("games").upsert({
          title: item.title, slug, cover_image: item.cover, steam_app_id: item.appId
        }, { onConflict: "steam_app_id" }).select("id").single();
        if (gameError || !game) throw gameError ?? new Error("Game upsert failed");

        const { data: offer, error: offerError } = await db.from("offers").upsert({
          game_id: game.id,
          store_id: store.id,
          external_id: item.appId,
          regular_price: item.regular,
          sale_price: item.sale,
          currency: item.currency,
          discount_percent: item.discount,
          product_url: url,
          expires_at: item.expiresAt,
          status: "active",
          last_verified_at: checkedAt,
          source_updated_at: checkedAt
        }, { onConflict: "store_id,external_id" }).select("id").single();
        if (offerError || !offer) throw offerError ?? new Error("Offer upsert failed");

        const { error: historyError } = await db.from("price_history").insert({
          offer_id: offer.id, price: item.sale, currency: item.currency
        });
        if (historyError) throw historyError;
        processed++;
      } catch {
        failed++;
      }
    }

    // Retire offers that are back at full price, or that the feed has not listed for 24 hours.
    const expire = () => db.from("offers").update({ status: "expired", updated_at: new Date().toISOString() })
      .eq("store_id", store.id).eq("status", "active");
    if (fullPrice.length) {
      const { error } = await expire().in("external_id", fullPrice);
      if (error) throw error;
    }
    const cutoff = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    const { error: staleError } = await expire().lt("last_verified_at", cutoff);
    if (staleError) throw staleError;

    await db.from("ingestion_runs").update({
      status: failed ? "partial" : "success",
      records_processed: processed,
      records_failed: failed,
      finished_at: new Date().toISOString()
    }).eq("id", run.data.id);

    return json({ success: true, processed, failed, note: "Only items returned by the Steam featured storefront feed were ingested." });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown synchronization error";
    await db.from("ingestion_runs").update({
      status: "failed", records_processed: processed, records_failed: failed,
      error_message: message, finished_at: new Date().toISOString()
    }).eq("id", run.data.id);
    return json({ success: false, error: message }, 502);
  }
});
