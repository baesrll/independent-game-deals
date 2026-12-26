export type Platform = "PC" | "XBOX";

export interface Deal {
  id: string;
  title: string;
  slug: string;
  cover_image: string | null;
  store_name: string;
  store_code: string;
  platform: Platform;
  regular_price: number | null;
  sale_price: number;
  currency: string;
  discount_percent: number | null;
  product_url: string;
  expires_at: string | null;
  last_verified_at: string | null;
}

export interface Coupon {
  id: string;
  code: string;
  description: string | null;
  expires_at: string | null;
  store: { name: string } | null;
}
