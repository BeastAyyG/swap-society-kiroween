import type { Metadata } from 'next';
import Link from 'next/link';
import LegalPage, { type LegalSection } from '@/components/legal/LegalPage';
import { GRIEVANCE } from '@/lib/legal';

export const metadata: Metadata = {
    title: 'Terms of Service — SwapSociety',
    description:
        'The rules for using SwapSociety, including eligibility, listings, auctions, liability and dispute resolution.',
};

const sections: LegalSection[] = [
    {
        id: 'who-we-are',
        title: 'Who we are',
        content: (
            <>
                <p>
                    Swap Society (“SwapSociety”, “the Platform”) is a student-run campus marketplace
                    that lets eligible students at your university publish listings and
                    buy, sell or rent items from one another.
                </p>
                <p>
                    The Platform is operated by its student maintainers (“we”, “us”, “the Operator”).
                    It is an independent student project. It is not affiliated with, endorsed by, or
                    operated by any university unless we say so in writing.
                </p>
                <p>
                    You can reach us through the <Link href="/grievance">grievance page</Link> or at{' '}
                    <a href={`mailto:${GRIEVANCE.email}`}>{GRIEVANCE.email}</a>.
                </p>
            </>
        ),
    },
    {
        id: 'acceptance',
        title: 'Accepting these terms',
        content: (
            <>
                <p>
                    By creating an account, ticking the acceptance box, or continuing to use the
                    Platform, you agree to these Terms of Service. If you do not agree, do not use the
                    Platform.
                </p>
                <p>
                    Our <Link href="/privacy">Privacy Notice</Link> is a separate document. Accepting
                    these Terms is not the same as consenting to the processing of your personal data;
                    that consent is taken separately.
                </p>
                <p>
                    You must be at least 18 years old and hold a valid <strong>.edu.in</strong>{' '}
                    email address to use the Platform.
                </p>
            </>
        ),
    },
    {
        id: 'liability-at-a-glance',
        title: 'Liability at a glance',
        content: (
            <>
                <p>
                    We provide the venue, not the transaction. This table summarises where our
                    responsibility ends. The full clause is in section 12, and the table does not
                    replace it.
                </p>
                <div style={{ overflowX: 'auto' }}>
                    <table>
                        <thead>
                            <tr>
                                <th>Situation</th>
                                <th>What we do</th>
                                <th>What we are not responsible for</th>
                            </tr>
                        </thead>
                        <tbody>
                            <tr>
                                <td>Who a user is</td>
                                <td>Check that the email domain is .edu.in</td>
                                <td>Confirming a person’s real identity, age or good faith</td>
                            </tr>
                            <tr>
                                <td>Listing accuracy</td>
                                <td>Provide tools to publish and report listings</td>
                                <td>The truth, accuracy or completeness of a listing</td>
                            </tr>
                            <tr>
                                <td>Item quality or safety</td>
                                <td>Publish rules and remove prohibited items when reported</td>
                                <td>Condition, fitness, safety, legality or food safety of an item</td>
                            </tr>
                            <tr>
                                <td>Payment and delivery</td>
                                <td>Leave payment and handover to the users</td>
                                <td>Non-payment, non-delivery, refunds or chargebacks</td>
                            </tr>
                            <tr>
                                <td>Auctions</td>
                                <td>Record bids and apply the published auction rules</td>
                                <td>A seller refusing to complete a sale, or an item differing from its description</td>
                            </tr>
                            <tr>
                                <td>Rentals</td>
                                <td>Let users state dates, duration and deposit</td>
                                <td>Damage, late return, deposit disputes or loss of a rented item</td>
                            </tr>
                            <tr>
                                <td>Messages and conduct</td>
                                <td>Provide messaging and act on reports</td>
                                <td>What users say to each other, harassment, or off-platform dealings</td>
                            </tr>
                            <tr>
                                <td>Reviews</td>
                                <td>Host ratings and reviews</td>
                                <td>The opinions expressed in a review, unless we adopt them as our own</td>
                            </tr>
                            <tr>
                                <td>Intellectual property</td>
                                <td>Respond to valid reports</td>
                                <td>Counterfeit or infringing items listed by a user</td>
                            </tr>
                            <tr>
                                <td>Third-party outages</td>
                                <td>Use reputable infrastructure providers</td>
                                <td>Downtime, data loss or errors caused by a provider outside our control</td>
                            </tr>
                        </tbody>
                    </table>
                </div>
                <blockquote>
                    We do not exclude liability for fraud, wilful misconduct, negligence, death or
                    personal injury, breach of statutory duties, or anything else the law does not
                    allow us to exclude. A disclaimer is not a licence to act carelessly.
                </blockquote>
            </>
        ),
    },
    {
        id: 'eligibility-accounts',
        title: 'Eligibility and accounts',
        content: (
            <>
                <ul>
                    <li>You must be a student at your university with a valid .edu.in email.</li>
                    <li>You must be at least 18 years old. Accounts for under-18 users are not permitted.</li>
                    <li>You must provide accurate information and keep your login credentials secure.</li>
                    <li>You may not share an account, impersonate another student, or create accounts to evade a suspension.</li>
                    <li>You are responsible for activity carried out through your account.</li>
                </ul>
                <p>
                    An email-domain check confirms eligibility to join. It is not a guarantee that the
                    person you are dealing with is who they claim to be. Make your own checks before
                    paying or handing over an item.
                </p>
            </>
        ),
    },
    {
        id: 'listings',
        title: 'Listings and prohibited items',
        content: (
            <>
                <p>When you publish a listing, you confirm that:</p>
                <ul>
                    <li>you own the item or are authorised to sell or rent it;</li>
                    <li>the description, photos, price and condition are accurate;</li>
                    <li>the item is lawful to sell or rent; and</li>
                    <li>the listing does not infringe anyone else’s intellectual property.</li>
                </ul>
                <p>The following may not be listed:</p>
                <ul>
                    <li>weapons, ammunition or hazardous materials;</li>
                    <li>drugs, alcohol, tobacco or prescription medicines;</li>
                    <li>stolen goods, counterfeit goods or infringing copies;</li>
                    <li>academic certificates, identity documents or exam material;</li>
                    <li>live animals;</li>
                    <li>perishable food that is unsafe, out of date or not correctly described; and</li>
                    <li>anything prohibited by law or by your university rules.</li>
                </ul>
                <p>
                    Sellers of food are responsible for food safety and for complying with applicable
                    law. We may remove a listing or suspend an account that breaches this section and
                    will record the reason.
                </p>
            </>
        ),
    },
    {
        id: 'offers-rentals',
        title: 'Offers and rentals',
        content: (
            <>
                <p>
                    An offer sent through the Platform is an invitation to the seller to agree a
                    transaction. It does not create a binding contract until the seller accepts it.
                </p>
                <p>
                    Rental listings state the duration, dates and any deposit. The parties should agree
                    the condition of the item at handover and at return, and should record any existing
                    damage before the rental begins.
                </p>
                <p>
                    We do not hold deposits, inspect items, or guarantee a refund. Deposit, damage and
                    late-return disputes are between the parties.
                </p>
            </>
        ),
    },
    {
        id: 'auctions',
        title: 'Bidding and auctions',
        content: (
            <>
                <p>
                    A seller may enable bidding on a listing. The full mechanics are in the{' '}
                    <Link href="/auction-rules">Auction Rules</Link>, which form part of these Terms.
                </p>
                <ul>
                    <li>A bid is an offer to buy on the listing terms. A contract is formed only when the auction closes and the highest valid bid is accepted.</li>
                    <li>A bid below the starting bid or the current highest bid is not valid.</li>
                    <li>A bid placed before the start time or after the end time is not valid.</li>
                    <li>If two valid bids are equal, the earlier recorded bid prevails.</li>
                    <li>A seller may not bid on their own listing through another account.</li>
                </ul>
                <p>
                    We record the bidder, amount and time of each bid and may use those records to
                    resolve a dispute. We do not guarantee that a seller will complete a sale or that an
                    item will match its description.
                </p>
            </>
        ),
    },
    {
        id: 'content',
        title: 'Messages, reviews and content',
        content: (
            <>
                <p>
                    You keep ownership of the listings, photos, messages and reviews you create. You
                    give us a limited, non-exclusive licence to host, display and transmit that content
                    only to operate the Platform and to comply with the law. The licence ends when you
                    delete the content, apart from records we must lawfully keep.
                </p>
                <p>
                    Messages are private between participants, but we may access them where necessary
                    to investigate a report, comply with the law, or protect a user.
                </p>
                <p>
                    Reviews and ratings are users’ opinions, not our statements. You may not post
                    reviews that are false, abusive, threatening or defamatory.
                </p>
                <p>
                    You may not scrape the Platform, copy its code or branding, or use it to send spam
                    or run a scam.
                </p>
            </>
        ),
    },
    {
        id: 'fees',
        title: 'Fees and payments',
        content: (
            <>
                <p>
                    The Platform is currently free to use. We do not charge a listing fee, transaction
                    fee or subscription.
                </p>
                <p>
                    We do not process payments or hold money in escrow. Buyers and sellers pay each
                    other directly. Any refund, tax or payment dispute arises from the user-to-user
                    transaction and is the responsibility of the parties to it.
                </p>
                <p>
                    If we introduce a paid feature, we will publish the price, what it covers, and the
                    refund terms before you are charged.
                </p>
            </>
        ),
    },
    {
        id: 'ip',
        title: 'Intellectual property',
        content: (
            <>
                <p>
                    The Platform’s name, logo, design, code and content (other than user content) belong
                    to the Operator or its licensors. You may not use them without permission.
                </p>
                <p>
                    If you believe a listing infringes your rights, report it through the{' '}
                    <Link href="/grievance">grievance page</Link> with enough detail for us to identify
                    the listing and the right relied on. We will review the report and may remove the
                    listing.
                </p>
            </>
        ),
    },
    {
        id: 'suspension',
        title: 'Suspension and termination',
        content: (
            <>
                <p>
                    We may suspend or terminate your access if you breach these Terms, if we reasonably
                    suspect fraud, if the law requires it, or if your use puts other users at risk. Where
                    practicable, we will tell you why.
                </p>
                <p>
                    You may close your account at any time. After closure, we handle your data as
                    described in the <Link href="/privacy">Privacy Notice</Link>.
                </p>
                <p>
                    Clauses that by their nature should survive termination — including content
                    licences, liability, disclaimers and dispute provisions — continue to apply.
                </p>
            </>
        ),
    },
    {
        id: 'liability',
        title: 'Disclaimers and limitation of liability',
        content: (
            <>
                <p>
                    To the extent permitted by law, the Platform is provided “as is”. We do not warrant
                    any item listed by a user, any user’s identity or conduct, or that the Platform will
                    always be available or error-free.
                </p>
                <p>
                    To the extent permitted by law, we are not liable for indirect, incidental, special
                    or consequential loss, or for loss of profit or data, arising from a user-to-user
                    transaction.
                </p>
                <p>
                    To the extent permitted by law, our total liability for any claim arising out of your
                    use of the Platform is limited to <strong>INR 1,000</strong>.
                </p>
                <p>Nothing in these Terms limits liability for:</p>
                <ul>
                    <li>fraud or fraudulent misrepresentation;</li>
                    <li>wilful misconduct or gross negligence;</li>
                    <li>death or personal injury caused by negligence;</li>
                    <li>breach of statutory duties under the Digital Personal Data Protection Act, the Information Technology Act, the Consumer Protection Act or other applicable law; or</li>
                    <li>anything else that cannot lawfully be limited.</li>
                </ul>
                <p>
                    You are responsible for your own listings, bids, offers, messages and reviews. To the
                    extent permitted by law, you will indemnify us against third-party claims caused by
                    your breach of these Terms.
                </p>
            </>
        ),
    },
    {
        id: 'platform-protections',
        title: 'Platform protections and risk allocation',
        content: (
            <>
                <p>
                    These clauses allocate risk between you and us. They do not remove any right that
                    the law does not allow us to remove.
                </p>
                <ol>
                    <li>
                        <strong>No agency or partnership.</strong> Nothing in these Terms makes you our
                        agent, or us your agent, partner, joint venturer, franchisee, employer, trustee
                        or fiduciary.
                    </li>
                    <li>
                        <strong>No auctioneer.</strong> For an auction, the seller is the principal and we
                        provide software and a record of bids. We are not the auctioneer and do not
                        conduct the sale.
                    </li>
                    <li>
                        <strong>No payment service or escrow.</strong> We do not process payments, hold
                        money, transmit money or provide escrow. Any payment is made directly between the
                        users.
                    </li>
                    <li>
                        <strong>No food business operator.</strong> We do not prepare, cook, store, handle
                        or sell food. A seller of food is responsible for its safety, date, labelling and
                        compliance with food-safety law.
                    </li>
                    <li>
                        <strong>No delivery or logistics provider.</strong> We do not collect, ship,
                        deliver, insure or store items. Handover is arranged between the users.
                    </li>
                    <li>
                        <strong>No bailment or custody.</strong> We never take possession of an item. No
                        bailment, pledge, lien or custodial relationship arises from a listing, bid, offer
                        or rental.
                    </li>
                    <li>
                        <strong>No verification of identity, title, condition, legality or quality.</strong>{' '}
                        We check the email domain at signup. We do not verify a person’s identity, age,
                        ownership of an item, its condition, its legality or its quality.
                    </li>
                    <li>
                        <strong>No endorsement.</strong> A rating, review, badge, featured placement or
                        search ranking is not our endorsement of a user, an item or a statement.
                    </li>
                    <li>
                        <strong>No reliance on statements outside these Terms.</strong> You have not relied
                        on any statement, screenshot, message, badge or marketing line outside these
                        Terms. Listing content and messages are user content, not our statements.
                    </li>
                    <li>
                        <strong>Assumption of risk.</strong> You decide whether to deal, meet, pay, rent or
                        buy. You assume the risk of a user-to-user transaction, including non-delivery,
                        poor condition, non-payment, damage and misrepresentation.
                    </li>
                    <li>
                        <strong>Release.</strong> To the extent permitted by law, you release us from
                        claims arising out of a user-to-user transaction. This release does not apply to
                        fraud, wilful misconduct, negligence, death or personal injury, or any right that
                        cannot lawfully be waived.
                    </li>
                    <li>
                        <strong>Indemnity.</strong> To the extent permitted by law, you will indemnify us
                        against claims, losses and costs caused by your breach of these Terms, your
                        content, your listing, your misrepresentation, or your infringement of another
                        person’s rights.
                    </li>
                    <li>
                        <strong>No liability for user content.</strong> We do not adopt a listing, message,
                        review or rating as our own statement. We may remove content, but we are not
                        obliged to monitor every item.
                    </li>
                    <li>
                        <strong>Account security is yours.</strong> You must keep your credentials and
                        one-time codes private. To the extent permitted by law, we are not liable for loss
                        caused by your failure to do so, subject to our own statutory security duties.
                    </li>
                    <li>
                        <strong>Technical faults and beta features.</strong> To the extent permitted by
                        law, we are not liable for a bid, offer or message that fails because of a
                        network, device, browser or provider fault, or for a feature we label as beta or
                        experimental.
                    </li>
                    <li>
                        <strong>Third-party links and services.</strong> We are not responsible for a
                        third-party site, app or service you reach through the Platform.
                    </li>
                    <li>
                        <strong>Taxes.</strong> Any tax arising from a user-to-user transaction is the
                        responsibility of the parties to it, not the Platform.
                    </li>
                    <li>
                        <strong>No third-party beneficiaries.</strong> These Terms do not give rights to
                        anyone who is not a party to them.
                    </li>
                    <li>
                        <strong>Consumer rights preserved.</strong> Nothing in this section excludes a
                        right you have under the Consumer Protection Act 2019, the DPDP Act, the IT Act or
                        any other law that cannot be excluded.
                    </li>
                </ol>
            </>
        ),
    },
    {
        id: 'safety',
        title: 'Safety when dealing with other users',
        content: (
            <>
                <p>
                    These are practical recommendations, not a guarantee of safety. You remain
                    responsible for your own decisions.
                </p>
                <ul>
                    <li>Meet in a public, well-lit campus location, ideally during the day.</li>
                    <li>Inspect the item before you pay. Do not pay in advance to someone you do not know.</li>
                    <li>Use a payment method you can trace, and keep a receipt or screenshot.</li>
                    <li>Never share your password, one-time code or bank details.</li>
                    <li>Tell a friend where you are meeting and when you expect to be back.</li>
                    <li>For rentals, photograph the item’s condition before and after handover.</li>
                    <li>For food, check the date, packaging, allergens and storage conditions.</li>
                    <li>Report threats, fraud or prohibited items through the grievance route.</li>
                </ul>
            </>
        ),
    },
    {
        id: 'third-parties',
        title: 'Third-party services',
        content: (
            <>
                <p>
                    We use Google Firebase for authentication, database and file storage, and Vercel for
                    hosting. We may use other providers for support services.
                </p>
                <p>
                    We are not responsible for a third-party service outside our reasonable control, but
                    we remain responsible for our own configuration choices and for complying with the
                    law.
                </p>
            </>
        ),
    },
    {
        id: 'grievance',
        title: 'Grievance redressal',
        content: (
            <>
                <p>
                    Grievance officer: <strong>{GRIEVANCE.officer}</strong>. Email:{' '}
                    <a href={`mailto:${GRIEVANCE.email}`}>{GRIEVANCE.email}</a>. Postal address:{' '}
                    {GRIEVANCE.address}.
                </p>
                <p>
                    We aim to acknowledge a complaint within {GRIEVANCE.acknowledgeHours} hours and to
                    resolve it within {GRIEVANCE.resolveDays} days. The{' '}
                    <Link href="/grievance">grievance page</Link> explains what to include.
                </p>
                <p>
                    Nothing here prevents you from approaching the Data Protection Board of India, a
                    consumer forum under the Consumer Protection Act 2019, or a court of competent
                    jurisdiction.
                </p>
            </>
        ),
    },
    {
        id: 'changes',
        title: 'Changes to these terms',
        content: (
            <>
                <p>
                    We may update these Terms. For a material change, we will notify you in the app at
                    least 7 days before it takes effect and ask you to accept the updated version.
                    Continued use alone is not treated as acceptance of a material change.
                </p>
                <p>
                    We record the version number with each acceptance so that we can identify the text
                    that applied. Previous versions are available on request through the grievance route.
                </p>
            </>
        ),
    },
    {
        id: 'law',
        title: 'Governing law and disputes',
        content: (
            <>
                <p>
                    These Terms are governed by the laws of India. Subject to any mandatory consumer,
                    data-protection or statutory forum, the courts at Hyderabad, Telangana have
                    jurisdiction.
                </p>
                <p>
                    Please use the grievance route first — it is usually faster — but it does not
                    prevent you from going to a statutory forum.
                </p>
            </>
        ),
    },
    {
        id: 'general',
        title: 'General',
        content: (
            <>
                <ul>
                    <li>
                        <strong>Entire agreement.</strong> These Terms and the Privacy Notice are the
                        entire agreement about your use of the Platform.
                    </li>
                    <li>
                        <strong>Severability.</strong> If one clause is invalid, the rest remains in
                        force.
                    </li>
                    <li>
                        <strong>No waiver.</strong> If we do not enforce a clause once, we do not waive
                        it.
                    </li>
                    <li>
                        <strong>Assignment.</strong> You may not transfer your rights under these Terms.
                        We may transfer them to a successor of the Platform.
                    </li>
                    <li>
                        <strong>Force majeure.</strong> We are not liable for failure caused by events
                        beyond our reasonable control, except where liability cannot lawfully be
                        excluded.
                    </li>
                    <li>
                        <strong>Notices.</strong> We publish notices in the app and, where required, send
                        them to your account email.
                    </li>
                    <li>
                        <strong>Electronic records.</strong> Electronic acceptance and electronic records
                        are binding to the extent permitted by law.
                    </li>
                    <li>
                        <strong>Interpretation.</strong> Headings are for convenience only. “Including”
                        means “including without limitation”. A reference to a statute includes its rules
                        and any replacement.
                    </li>
                    <li>
                        <strong>Remedies are cumulative.</strong> Exercising one right or remedy does not
                        prevent us from exercising another.
                    </li>
                    <li>
                        <strong>Language.</strong> These Terms are made in English. If we publish a
                        translation, the English version governs.
                    </li>
                </ul>
            </>
        ),
    },
];

export default function TermsPage() {
    return (
        <LegalPage
            eyebrow="Legal"
            title="Terms of Service"
            summary="The rules for using Swap Society: who can join, what can be listed, how auctions work, and where our responsibility ends."
            sections={sections}
            currentHref="/terms"
        />
    );
}
