// ========================================
// SwapSociety — TypeScript Types
// ========================================

export type ListingType = 'rent' | 'sale' | 'both';
export type ListingCondition = 'like-new' | 'good' | 'fair' | 'well-used';
export type ListingStatus = 'active' | 'sold' | 'rented' | 'paused' | 'deleted';
export type OrderStatus = 'pending' | 'confirmed' | 'completed' | 'cancelled';
// F5: strict alignment with firestore.rules — the seller declines (not rejects),
// the buyer withdraws (not cancels). No 'rejected'/'cancelled'/'completed'.
export type OfferStatus = 'pending' | 'accepted' | 'declined' | 'withdrawn';
export type ItemType = 'perishable' | 'non-perishable';
export type RentalDuration = 'day' | 'week' | 'month';

export interface User {
  id: string;
  name: string;
  email: string;
  avatar: string;
  university: string;
  hostel?: string;
  roomNumber?: string;
  phone?: string;
  department?: string;
  year?: string;
  bio: string;
  isVerified: boolean;
  rating: number;
  totalReviews: number;
  createdAt: string;
  listings: string[];
  wishlist: string[];
}

export interface Listing {
  id: string;
  title: string;
  description: string;
  images: string[];
  category: Category;
  itemType: ItemType; // Perishable vs Non-Perishable
  condition: ListingCondition;
  listingType: ListingType; // Sell vs Rent
  price: number;
  approxPrice?: number; // Approximate original / retail price
  rentalDuration?: RentalDuration;
  rentalStartDate?: string;
  rentalEndDate?: string;
  rentalNotes?: string;
  deposit?: number;
  sellerId: string;
  sellerName: string;
  sellerAvatar: string;
  sellerPhone?: string; // For WhatsApp button
  sellerUniversity: string;
  hostel?: string;
  sellerRating?: number;
  status: ListingStatus; // active (Available) | sold | rented
  views: number;
  likes: number;
  createdAt: string;
  updatedAt: string;
  isAuction?: boolean;
  auctionStartTime?: string;
  auctionEndTime?: string;
  startingBid?: number;
  currentBid?: number;
  currentBidderId?: string;
  currentBidderName?: string;
  bidCount?: number;
  soldToId?: string;
  soldToName?: string;
  soldPrice?: number;
  // ── Sale provenance (Spark-only) ───────────────────────────────────────
  // The source document a sale was based on, so the Firestore rules can
  // verify soldTo/soldPrice against it (get() on a pre-existing doc). Set
  // by the accept-offer / sell-to-bidder transaction; exactly one is set
  // per sale, both are '' otherwise. Never written by an ordinary edit.
  saleOfferId?: string;
  saleBidId?: string;
  saleLinkId?: string;
  // Fix 1 (sale replay): ids of the offer/bid/link docs already used to
  // sell a unit of this listing. A sale appends exactly one id; the rules
  // require the used id to be absent before the sale and present after,
  // so one source can never sell a second unit.
  consumedSaleIds?: string[];
  // ── Inventory ──────────────────────────────────────────────────────────
  // One listing can carry many units, so the same item is not re-listed N
  // times. `quantity` is set by the seller at create and frozen afterwards;
  // `available` is SERVER-OWNED and decremented by one per completed sale
  // (acceptOffer / sellToBidder). The listing closes when `available` hits 0.
  // `buyers` is SERVER-OWNED and records everyone who bought a unit, which is
  // what authorises their review. UI work is pending — these are read-only.
  quantity?: number;
  available?: number;
  buyers?: string[];
}

export type Category =
  | 'food'
  | 'clothing'
  | 'electronics'
  | 'books'
  | 'shoes'
  | 'watches'
  | 'accessories'
  | 'furniture'
  | 'sports'
  | 'music'
  | 'other';

export interface CategoryInfo {
  id: Category;
  label: string;
  icon: string;
  color: string;
}

export interface Review {
  id: string;
  listingId: string;
  reviewerId: string;
  reviewerName: string;
  reviewerAvatar: string;
  rating: number;
  comment: string;
  createdAt: string;
}

export interface Message {
  id: string;
  senderId: string;
  senderName: string;
  senderAvatar: string;
  text: string;
  listingId?: string;
  listingTitle?: string;
  read: boolean;
  createdAt: string;
}

export interface Conversation {
  id: string;
  participants: string[];
  participantNames: Record<string, string>;
  participantAvatars: Record<string, string>;
  lastMessage: string;
  lastMessageAt: string;
  unreadCount: Record<string, number>;
}

export interface Offer {
  id: string;
  listingId: string;
  listingTitle: string;
  listingImage?: string;
  buyerId: string;
  buyerName: string;
  buyerAvatar: string;
  sellerId: string;
  sellerName: string;
  offerPrice: number;
  message: string;
  isRental: boolean;
  rentalStartDate?: string;
  rentalEndDate?: string;
  rentalDays?: number;
  status: OfferStatus;
  createdAt: string;
  updatedAt: string;
}

export interface Bid {
  id: string;
  listingId: string;
  listingTitle: string;
  bidderId: string;
  bidderName: string;
  bidderAvatar: string;
  note?: string;
  amount: number;
  createdAt: string;
}

export type SaleLinkStatus = 'pending' | 'sold' | 'expired';

export interface SaleLink {
    id: string;
    listingId: string;
    sellerId: string;
    buyerId: string;
    buyerName: string;
    /** Price captured when the link was created; null only for legacy links. */
    amount: number | null;
    status: SaleLinkStatus;
    createdAt: string;
    expiresAt: string;
    usedAt: string | null;
}

export interface Order {
  id: string;
  buyerId: string;
  sellerId: string;
  listing: Listing;
  status: OrderStatus;
  isRental: boolean;
  rentalDays?: number;
  totalPrice: number;
  createdAt: string;
}
