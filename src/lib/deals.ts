import { supabase } from "./supabase";
import type { Coupon, Deal, Platform } from "../types";

type DealRow = {
  id: string;
  regular_price: number | null;
  sale_price: number;
  currency: string;
  discount_percent: number | null;
  product_url: string;
  expires_at: string | null;
  last_verified_at: string | null;
  game: { id: string; title: string; slug: string; cover_image: string | null } | null;
  store: { name: string; code: string; platform: Platform } | null;
};

export async function getActiveDeals(): Promise<Deal[]> {
  if (!supabase) throw new Error("Supabase is not configured.");
  const { data, error } = await supabase
    .from("offers")
    .select("id,regular_price,sale_price,currency,discount_percent,product_url,expires_at,last_verified_at,game:games(id,title,slug,cover_image),store:stores(name,code,platform)")
    .eq("status", "active")
    .or(`expires_at.is.null,expires_at.gt.${new Date().toISOString()}`)
    .order("last_verified_at", { ascending: false })
    .limit(200);
  if (error) throw error;

  return ((data ?? []) as unknown as DealRow[])
    .filter((row) => row.game && row.store)
    .map((row) => ({
      id: row.id,
      title: row.game!.title,
      slug: row.game!.slug,
      cover_image: row.game!.cover_image,
      store_name: row.store!.name,
      store_code: row.store!.code,
      platform: row.store!.platform,
      regular_price: row.regular_price,
      sale_price: row.sale_price,
      currency: row.currency,
      discount_percent: row.discount_percent,
      product_url: row.product_url,
      expires_at: row.expires_at,
      last_verified_at: row.last_verified_at
    }));
}

export async function getVerifiedCoupons(): Promise<Coupon[]> {
  if (!supabase) return [];
  // Row Level Security already limits this to verified, unexpired codes; the filter states the intent.
  const { data, error } = await supabase
    .from("coupons")
    .select("id,code,description,expires_at,store:stores(name)")
    .eq("verification_status", "verified")
    .order("created_at", { ascending: false })
    .limit(20);
  if (error) throw error;
  return (data ?? []) as unknown as Coupon[];
}
