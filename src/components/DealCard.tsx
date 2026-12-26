import { ExternalLink, Clock3, BadgeCheck } from "lucide-react";
import type { Deal } from "../types";

function money(value: number, currency: string) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency }).format(value);
}

export default function DealCard({ deal }: { deal: Deal }) {
  const verified = deal.last_verified_at &&
    Date.now() - new Date(deal.last_verified_at).getTime() < 24 * 60 * 60 * 1000;

  return (
    <article className="deal-card">
      <div className="cover-wrap">
        {deal.cover_image
          ? <img src={deal.cover_image} alt={`${deal.title} cover`} loading="lazy" />
          : <div className="cover-placeholder">GAME</div>}
        {deal.discount_percent !== null && deal.discount_percent > 0 &&
          <span className="discount">-{Math.round(deal.discount_percent)}%</span>}
      </div>
      <div className="deal-content">
        <div className="store-line">
          <span className={`platform-dot ${deal.platform.toLowerCase()}`} />
          {deal.store_name} · {deal.platform}
        </div>
        <h3>{deal.title}</h3>
        <div className="price-row">
          {deal.regular_price !== null && deal.regular_price > deal.sale_price &&
            <span className="old-price">{money(deal.regular_price, deal.currency)}</span>}
          <strong>{money(deal.sale_price, deal.currency)}</strong>
        </div>
        <div className="deal-meta">
          {verified
            ? <span className="verified"><BadgeCheck size={14} /> Recently checked</span>
            : <span className="muted"><Clock3 size={14} /> Verification time unavailable</span>}
        </div>
        <a className="deal-link" href={deal.product_url} target="_blank" rel="noopener noreferrer">
          View store deal <ExternalLink size={15} />
        </a>
      </div>
    </article>
  );
}
