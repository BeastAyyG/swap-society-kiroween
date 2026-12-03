# Requirements: .edu.in Gate and Hostel Marketplace

## Introduction

Only verified students may trade, and each student trades inside their own hostel first.

### Requirement 1: Student-email gate

WHEN a user signs up or signs in, the system SHALL accept only email addresses ending in .edu.in with a verified email. Firestore rules SHALL reject writes from any other token, regardless of client behaviour.

### Requirement 2: Hostel scoping

WHEN a signed-in student browses, the system SHALL show listings from their own hostel first across the 8 hostels.

### Requirement 3: Listings with photos

WHEN a seller creates a listing, it SHALL carry at least one photo uploaded via Cloudinary, price and stock.

### Requirement 4: Offers and bidding

WHEN a buyer makes an offer, the system SHALL record it against the listing without changing stock until a sale completes.

### Requirement 5: One-time sale links

WHEN a seller generates a sale link, it SHALL freeze the agreed amount and expire. WHEN the buyer confirms a valid link, the system SHALL complete the sale and decrement stock exactly once. A used or expired link SHALL NOT complete a sale.
