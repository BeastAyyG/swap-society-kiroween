# Swap Corner Backend — Agastya Pandey's contribution

This doc records the backend work Agastya Pandey built for the Swap Corner
marketplace and how it maps onto Swap-Society.

## What was built (Kirana Corner, Node.js + SQLite)

A marketplace backend on the Kirana Corner server, live at
`/api/v2/marketplace/`:

- `marketplace_listings` table (migration 5): id, title, description,
  category (`perishable` | `non_perishable`), kind (`sell` | `rent`),
  price_minor (paise, null when approximate), price_approx (0/1),
  price_note, photo_url, seller_name, seller_whatsapp, status
  (`available` | `sold` | `rented`), rent_duration, rent_date, rent_notes,
  created_at, updated_at.
- API: `GET /listings?category=&kind=&status=`, `POST /listings`,
  `GET /listings/:id`, `PATCH /listings/:id` (including the Sold toggle),
  `POST /listings/:id/photo` (multipart upload, served from
  `public/marketplace-photos/`).
- 10 seed listings: perishable food (mangoes, idli batter, eggs, bananas),
  everyday items (bicycle, study table, physics textbook) and rent gear
  (tent, projector, DSLR), all with WhatsApp contact.
- Verified live: 59 tests pass, listings API returns the seeds, store API
  untouched. Branch `feature/marketplace-web` on BeastAyyG/kirana-corner-app.

## How it maps to Swap-Society (Next.js + Firestore)

Swap-Society already implements the same marketplace backend in
`src/lib/listings.ts` on Firestore, so this contribution ports the data,
not duplicate code:

| Swap Corner (SQLite) | Swap-Society (Firestore) |
|---|---|
| category `perishable` / `non_perishable` | `itemType: ItemType` |
| kind `sell` / `rent` | `listingType: ListingType` |
| price_minor (paise) | `price` (rupees) |
| price_approx | `approxPrice` |
| seller_whatsapp | `sellerPhone` (WhatsApp button via `createWhatsAppLink`) |
| status `available` / `sold` / `rented` | `status: ListingStatus` |
| rent_duration / rent_date / rent_notes | `rentalDuration` / `rentalStartDate` / `rentalEndDate` / `rentalNotes` |
| `PATCH /listings/:id` Sold toggle | `toggleListingStatus()` in `src/lib/listings.ts` |
| `GET /listings?category=&kind=&status=` | `getListings()` filters in `src/lib/listings.ts` |
| photo upload to `public/marketplace-photos/` | Firebase Storage upload in `createListing()` |

## What this commit adds

- `src/lib/utils.ts`: 10 Swap Corner seed listings (`sc-1` to `sc-10`) in
  `generateMockListings()`, so the perishable food and rent gear from the
  Swap Corner backend show up in Explore, under the Perishable /
  Non-Perishable toggle and the Rent filter.
- This doc: the backend design and the mapping above.

## Still to do (backend)

- Real seller auth on the Kirana side (anyone can post or flip status).
- Photo moderation and size limits.
- Search and sort on the buying view.
- Seller profiles and listing history.
