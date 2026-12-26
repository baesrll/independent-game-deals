// Pure mapping of Steam's featuredcategories response. No Deno or network code, so it can be tested anywhere.

export interface SteamOffer {
  appId: string;
  title: string;
  cover: string | null;
  sale: number;
  regular: number;
  discount: number;
  currency: string;
  expiresAt: string | null;
}

export function parseFeatured(payload: unknown, country: string, now = Date.now()) {
  const offers = new Map<string, SteamOffer>();
  const fullPrice = new Set<string>();

  for (const category of Object.values((payload ?? {}) as Record<string, any>)) {
    if (!Array.isArray(category?.items)) continue;
    for (const item of category.items) {
      // Only apps (type 0) map to /app/<id>/ URLs; packages and bundles use other paths.
      if (item?.type !== undefined && item.type !== 0) continue;
      const appId = String(item?.id ?? "");
      const title = String(item?.name ?? "").trim();
      if (!/^\d+$/.test(appId) || !title || typeof item.final_price !== "number") continue;

      const final = item.final_price;
      const original = item.original_price;
      const expires = typeof item.discount_expiration === "number" ? item.discount_expiration * 1000 : null;
      const onSale = typeof original === "number" && final >= 0 && final < original && (expires === null || expires > now);
      if (!onSale) {
        fullPrice.add(appId);
        continue;
      }
      const currency = item.currency ?? (country === "US" ? "USD" : null);
      if (!currency) continue;

      offers.set(appId, {
        appId,
        title,
        cover: item.header_image ?? item.large_capsule_image ?? null,
        sale: final / 100,
        regular: original / 100,
        discount: Math.round((1 - final / original) * 100),
        currency: String(currency),
        expiresAt: expires === null ? null : new Date(expires).toISOString()
      });
    }
  }

  // An app listed as discounted anywhere in the feed is not treated as full price.
  for (const appId of offers.keys()) fullPrice.delete(appId);
  return { offers: [...offers.values()], fullPrice: [...fullPrice] };
}
