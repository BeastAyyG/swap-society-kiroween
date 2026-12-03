'use client';

import { useState } from 'react';
import { Link2, Copy, Check, Loader2 } from 'lucide-react';
import { getSaleLinksForListing, saleLinkUrl } from '@/lib/saleLinks';
import { useToast } from '@/components/ui/Toast';
import type { Listing, SaleLink } from '@/types';

// Seller panel on the listing page: view and copy the one-time sale links
// buyers created for this listing. Fix 5: only the buyer may create a
// sale link, for themselves (the WhatsApp "Order" flow), so the seller
// no longer generates links for buyers — a seller-created link could
// record a fake sale to any buyer with no consent. The buyer opens their
// link on WhatsApp and the seller taps Confirm on /confirm/[token].
// Additive only — it reuses the app's btn classes and CSS variables,
// no restyling.
export default function SaleLinkPanel({ listing }: { listing: Listing }) {
    const { showToast } = useToast();
    const [open, setOpen] = useState(false);
    const [linksLoading, setLinksLoading] = useState(false);
    const [links, setLinks] = useState<SaleLink[]>([]);
    const [copiedId, setCopiedId] = useState<string | null>(null);

    const load = async () => {
        setLinksLoading(true);
        try {
            const existing = await getSaleLinksForListing(listing.id);
            setLinks(existing);
        } catch {
            showToast('Failed to load sale links', 'error');
        } finally {
            setLinksLoading(false);
        }
    };

    const handleToggle = () => {
        const next = !open;
        setOpen(next);
        if (next && links.length === 0) void load();
    };

    const handleCopy = async (link: SaleLink) => {
        await navigator.clipboard.writeText(saleLinkUrl(link.id));
        setCopiedId(link.id);
        showToast('Sale link copied', 'success');
    };

    if (listing.status !== 'active') return null;

    const pendingLinks = links.filter((l) => l.status === 'pending');

    return (
        <div id="sale-link" style={{ width: '100%' }}>
            <button className="btn btn-ghost btn-full" onClick={handleToggle}>
                <Link2 size={18} /> {open ? 'Hide sale links' : 'Sale links'}
            </button>
            {open && (
                <div style={{ marginTop: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
                    <p style={{ color: 'var(--text-muted)', fontSize: '0.875rem', lineHeight: 1.5 }}>
                        A buyer creates their own one-time link from the listing page
                        (Order on WhatsApp). They open it on WhatsApp and you tap Confirm
                        — the stock drops by one. The link expires in 2 hours and works
                        only once.
                    </p>
                    {linksLoading ? (
                        <p style={{ color: 'var(--text-muted)' }}>
                            <Loader2 size={16} className="spin" /> Loading sale links...
                        </p>
                    ) : pendingLinks.length === 0 && links.length === 0 ? (
                        <p style={{ color: 'var(--text-muted)', fontSize: '0.875rem' }}>
                            No sale links yet. Once a buyer orders, their link will appear here.
                        </p>
                    ) : null}
                    {pendingLinks.length > 0 && (
                        <div style={{ marginTop: 8 }}>
                            <p style={{ fontWeight: 600, marginBottom: 4 }}>Live links</p>
                            {pendingLinks.map((l) => (
                                <div
                                    key={l.id}
                                    style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, padding: '4px 0' }}
                                >
                                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                        {l.buyerName} · /confirm/{l.id.slice(0, 8)}…
                                    </span>
                                    <button className="btn btn-ghost" onClick={() => void handleCopy(l)}>
                                        {copiedId === l.id ? (
                                            <>
                                                <Check size={14} /> Copied
                                            </>
                                        ) : (
                                            <>
                                                <Copy size={14} /> Copy
                                            </>
                                        )}
                                    </button>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}
