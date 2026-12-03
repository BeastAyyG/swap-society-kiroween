import type { Metadata } from 'next';
import Link from 'next/link';
import LegalPage, { type LegalSection } from '@/components/legal/LegalPage';
import { GRIEVANCE } from '@/lib/legal';

export const metadata: Metadata = {
    title: 'Auction Rules — SwapSociety',
    description:
        'How bidding works on SwapSociety: valid bids, start and end times, ties, closing, seller duties and disputes.',
};

const sections: LegalSection[] = [
    {
        id: 'scope',
        title: 'Scope',
        content: (
            <>
                <p>
                    These Auction Rules apply to any listing where the seller has enabled bidding. They
                    form part of the <Link href="/terms">Terms of Service</Link>. If there is a conflict
                    between these Rules and the Terms, these Rules apply to the auction mechanics and the
                    Terms apply to everything else.
                </p>
            </>
        ),
    },
    {
        id: 'platform-limits',
        title: 'Platform role and limits',
        content: (
            <>
                <p>
                    We provide the listing page, the bid record and the auction mechanics. We are not the
                    auctioneer, the seller’s agent, the bidder’s agent, an escrow provider or a payment
                    processor.
                </p>
                <ul>
                    <li>We do not own, inspect, store or deliver the item.</li>
                    <li>We do not guarantee that a seller will complete a sale or that a bidder will pay.</li>
                    <li>We do not guarantee that the item matches its description or is lawful to sell.</li>
                    <li>We do not verify the identity, age or ownership of a seller or bidder.</li>
                    <li>A bid record is evidence of what the system recorded, not a guarantee that a contract was performed.</li>
                </ul>
            </>
        ),
    },
    {
        id: 'what-is-an-auction',
        title: 'What an auction is',
        content: (
            <>
                <p>
                    An auction is a listing with a start time, an end time and a starting bid. The seller
                    offers the item for sale to the highest valid bidder, subject to these Rules.
                </p>
                <p>
                    The Platform provides the venue and the record of bids. It is not the auctioneer, does
                    not own the item, and is not a party to the resulting sale.
                </p>
            </>
        ),
    },
    {
        id: 'before-bidding',
        title: 'Before you bid',
        content: (
            <>
                <ul>
                    <li>Read the listing, including the description, photos, condition and any rental terms.</li>
                    <li>Check the starting bid, the current bid, and the start and end times.</li>
                    <li>Make sure you can pay and collect the item if you win.</li>
                    <li>Ask the seller questions through messages before bidding if anything is unclear.</li>
                </ul>
                <p>
                    Bidding is a serious action. Do not bid if you do not intend to complete the purchase.
                </p>
            </>
        ),
    },
    {
        id: 'placing-a-bid',
        title: 'Placing a bid',
        content: (
            <>
                <p>
                    A bid is an offer by you to buy the item at the amount you enter, on the terms in the
                    listing and these Rules. A bid is recorded with your account identifier, the amount
                    and the time it was placed.
                </p>
                <p>
                    You may bid more than once. A later valid bid replaces your earlier bid as your
                    current offer, but earlier bids remain part of the record.
                </p>
            </>
        ),
    },
    {
        id: 'invalid-bids',
        title: 'What makes a bid invalid',
        content: (
            <>
                <p>A bid is not valid if:</p>
                <ul>
                    <li>it is below the starting bid;</li>
                    <li>it is equal to or below the current highest bid;</li>
                    <li>it is placed before the start time or after the end time;</li>
                    <li>it is placed by the seller, or by the seller through another account;</li>
                    <li>it is placed by an account that is suspended or not eligible to use the Platform; or</li>
                    <li>it is the result of a technical error, fraud or manipulation.</li>
                </ul>
                <p>
                    We may remove an invalid bid and, if necessary, suspend the account that placed it.
                </p>
            </>
        ),
    },
    {
        id: 'timing-ties',
        title: 'Timing and ties',
        content: (
            <>
                <p>
                    The auction opens at the stated start time and closes at the stated end time. The
                    Platform’s recorded time is the reference for whether a bid is in time.
                </p>
                <p>
                    If two valid bids are equal, the bid recorded earlier prevails. If a bid arrives at
                    the same moment as another, the order recorded by the system decides.
                </p>
                <p>
                    We do not extend an auction because of a slow connection, a page refresh or a device
                    problem on your side. Bid with enough time to spare.
                </p>
            </>
        ),
    },
    {
        id: 'closing',
        title: 'When the auction closes',
        content: (
            <>
                <p>
                    When the auction closes, the highest valid bid is the winning bid. The seller should
                    then contact the winning bidder to arrange payment and handover.
                </p>
                <p>
                    A contract of sale is formed between the seller and the winning bidder when the
                    seller accepts the winning bid. The Platform is not a party to that contract.
                </p>
                <p>
                    If the winning bidder does not complete the purchase, the seller may offer the item
                    to the next highest valid bidder or relist it.
                </p>
            </>
        ),
    },
    {
        id: 'seller-duties',
        title: 'Seller obligations',
        content: (
            <>
                <ul>
                    <li>Describe the item accurately, including faults and signs of wear.</li>
                    <li>Set a realistic start time, end time and starting bid.</li>
                    <li>Do not bid on your own listing or ask someone else to bid on your behalf.</li>
                    <li>Do not withdraw the item after a bid has been accepted, unless the buyer materially breaches the Terms.</li>
                    <li>Complete the sale at the winning bid amount, without asking the buyer to pay more.</li>
                </ul>
            </>
        ),
    },
    {
        id: 'buyer-duties',
        title: 'Buyer obligations',
        content: (
            <>
                <ul>
                    <li>Pay the winning bid amount agreed with the seller.</li>
                    <li>Collect the item within a reasonable time agreed with the seller.</li>
                    <li>Inspect the item at handover and raise any issue promptly.</li>
                    <li>Do not bid to disrupt an auction or to harass a seller.</li>
                </ul>
            </>
        ),
    },
    {
        id: 'technical-failures',
        title: 'Technical failures and cancelled auctions',
        content: (
            <>
                <p>
                    We may pause, cancel or reopen an auction to correct a technical error, remove a
                    fraudulent bid, or comply with the law. We may also remove a bid that we reasonably
                    believe was placed by mistake, by a bot, or to manipulate the price.
                </p>
                <p>
                    To the extent permitted by law, we are not liable for a bid that is not recorded
                    because of a network, device, browser or provider fault, or for an auction that is
                    interrupted. Bid early, keep a screenshot of your bid, and report a missing bid
                    immediately.
                </p>
                <p>
                    If an auction is cancelled, no contract is formed and any bid is released. We will
                    tell users in the listing or by message where practicable.
                </p>
            </>
        ),
    },
    {
        id: 'cancellation',
        title: 'Cancellation and disputes',
        content: (
            <>
                <p>
                    If a seller cancels an auction without a valid reason, or a winning bidder does not
                    complete the purchase, report it through the <Link href="/grievance">grievance page</Link>.
                    We may record the issue and suspend repeat offenders.
                </p>
                <p>
                    We can use the bid record to confirm the amount, the bidder and the time. We do not
                    adjudicate the quality of the item or order a refund; those remain matters between
                    the parties, subject to their legal rights.
                </p>
            </>
        ),
    },
    {
        id: 'prohibited',
        title: 'Prohibited auction items',
        content: (
            <>
                <p>
                    The prohibited-items list in the <Link href="/terms">Terms of Service</Link> applies
                    to auctions. In particular, do not auction weapons, drugs, alcohol, tobacco,
                    prescription medicines, stolen or counterfeit goods, identity or academic documents,
                    live animals, or unsafe food.
                </p>
                <p>
                    We may remove a prohibited auction at any time, even after bidding has started.
                </p>
            </>
        ),
    },
    {
        id: 'records-contact',
        title: 'Records and contact',
        content: (
            <>
                <p>
                    We keep a record of each bid — bidder, amount and time — and may use it to resolve a
                    dispute or investigate manipulation.
                </p>
                <p>
                    Questions about an auction: use the listing’s message thread first, then the{' '}
                    <Link href="/grievance">grievance page</Link> or{' '}
                    <a href={`mailto:${GRIEVANCE.email}`}>{GRIEVANCE.email}</a>.
                </p>
            </>
        ),
    },
];

export default function AuctionRulesPage() {
    return (
        <LegalPage
            eyebrow="Legal"
            title="Auction Rules"
            summary="How bidding works on Swap Society: valid bids, timing, ties, closing, and what happens when something goes wrong."
            sections={sections}
            currentHref="/auction-rules"
        />
    );
}
