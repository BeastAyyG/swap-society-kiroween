import type { Metadata } from 'next';
import Link from 'next/link';
import LegalPage, { type LegalSection } from '@/components/legal/LegalPage';
import { GRIEVANCE } from '@/lib/legal';

export const metadata: Metadata = {
    title: 'Privacy Notice — SwapSociety',
    description:
        'What personal data SwapSociety collects, why we use it, who we share it with, and the rights you have under the DPDP Act.',
};

const sections: LegalSection[] = [
    {
        id: 'who-we-are',
        title: 'Who we are',
        content: (
            <>
                <p>
                    Swap Society (“we”, “us”) is a student-run campus marketplace for students with .edu.in email addresses in
                    Andhra Pradesh. For the personal data described in this Notice, we are the data
                    fiduciary.
                </p>
                <p>
                    Contact: <a href={`mailto:${GRIEVANCE.email}`}>{GRIEVANCE.email}</a>. Postal
                    address: {GRIEVANCE.address}.
                </p>
                <p>
                    This Notice explains what we collect, why we use it, who we share it with, how long
                    we keep it, and what you can ask us to do. It is not a consent form; consent is
                    taken separately through the app.
                </p>
            </>
        ),
    },
    {
        id: 'what-we-collect',
        title: 'What we collect',
        content: (
            <>
                <p>We collect only what the marketplace needs to work:</p>
                <ul>
                    <li>
                        <strong>Account data:</strong> your name, institutional email, profile photo or
                        generated avatar, university, department, year, bio, verification status and
                        account creation date.
                    </li>
                    <li>
                        <strong>Contact data:</strong> an optional phone number, if you choose to show
                        one on a listing.
                    </li>
                    <li>
                        <strong>Campus residence data:</strong> an optional hostel block and room
                        number, if you choose to add them to your profile. We use these to pre-fill the
                        pickup location when you create a listing. A listing’s location is visible to
                        other users, so a room number you add may become public on your listings.
                    </li>
                    <li>
                        <strong>Listing data:</strong> title, description, category, condition, price,
                        approximate retail price, images, rental dates and deposit, item type, status,
                        views and likes.
                    </li>
                    <li>
                        <strong>Auction data:</strong> auction start and end times, starting bid, current
                        bid, current bidder, bid count, and each bid’s bidder, amount and time.
                    </li>
                    <li>
                        <strong>Offers and rentals:</strong> the buyer and seller, offer price, message,
                        rental dates, status and timestamps.
                    </li>
                    <li>
                        <strong>Messages:</strong> conversation participants, message text, read status,
                        linked listing and timestamps.
                    </li>
                    <li>
                        <strong>Reviews:</strong> your rating, comment, the user reviewed, and the
                        timestamp.
                    </li>
                    <li>
                        <strong>Preferences:</strong> wishlist items. Wishlists may be stored in
                        your profile.
                    </li>
                    <li>
                        <strong>Alerts:</strong> the email address you submit for campus-drop alerts.
                    </li>
                    <li>
                        <strong>Technical data:</strong> authentication session data, local storage
                        records, and access or error logs held by our hosting and database providers.
                        When error monitoring runs, it also sends technical error reports (the error
                        message, the page or action that failed, and the browser and device type) with
                        no personal data. When you opt in to usage analytics, it also sends page views
                        and a small set of marketplace events (for example, that a listing was created
                        or a bid was placed) with no message text, descriptions, or contact details.
                    </li>
                </ul>
                <p>
                    We do not ask for payment card details, government identity numbers, biometric data,
                    or your device’s GPS location. We do not require a hostel or room number, and you can
                    remove one at any time. Adding one is your choice, and you should not add a room
                    number you are not willing to have shown to other signed-in users.
                </p>
            </>
        ),
    },
    {
        id: 'why',
        title: 'Why we use it',
        content: (
            <>
                <ul>
                    <li>to create and secure an account restricted to students;</li>
                    <li>to publish and display your listings and images;</li>
                    <li>to run auctions, offers, rentals and messaging;</li>
                    <li>to maintain ratings and reviews;</li>
                    <li>to investigate reports and resolve disputes;</li>
                    <li>to detect and prevent fraud and enforce our Terms;</li>
                    <li>to send campus-drop alerts when you ask for them;</li>
                    <li>to comply with law and respond to lawful requests;</li>
                    <li>to detect and fix crashes and errors (error monitoring); and</li>
                    <li>to understand how the marketplace is used, only when you opt in (usage analytics).</li>
                </ul>
                <p>
                    We do not sell your personal data, use it for behavioural advertising, or use it to
                    train machine-learning models.
                </p>
            </>
        ),
    },
    {
        id: 'basis',
        title: 'Our legal basis',
        content: (
            <>
                <p>
                    We rely on your consent under the Digital Personal Data Protection Act, 2023 for
                    account, listing, auction, offer, message, review and alert processing. Consent must
                    be free, specific, informed, unconditional and unambiguous, and is given by a clear
                    affirmative action.
                </p>
                <p>
                    We may also process data for legitimate uses permitted by the Act, such as complying
                    with a legal obligation or preventing fraud. Where consent is withdrawn, we stop the
                    associated processing unless another lawful basis applies.
                </p>
            </>
        ),
    },
    {
        id: 'device',
        title: 'Data stored on your device',
        content: (
            <>
                <p>
                    The app stores some data in your browser’s local storage so that it works quickly and
                    survives a refresh. This can include listings, bids, offers, conversations,
                    messages, reviews, wishlist entries and cached sign-in state.
                </p>
                <p>
                    Data in local storage stays on your device unless it is also synced to our database.
                    You can clear it through your browser settings, but clearing it may remove records
                    the app relies on. It is not a substitute for deleting your account.
                </p>
            </>
        ),
    },
    {
        id: 'sharing',
        title: 'Who we share it with',
        content: (
            <>
                <ul>
                    <li>
                        <strong>Google Firebase</strong> for authentication, database and file storage,
                        acting as our infrastructure provider.
                    </li>
                    <li>
                        <strong>Vercel</strong> for hosting the site.
                    </li>
                    <li>
                        <strong>Sentry</strong> for error monitoring. It receives technical error
                        reports only (the error message, the page or action that failed, and the
                        browser and device type), with no personal data.
                    </li>
                    <li>
                        <strong>PostHog</strong> for usage analytics, only when you opt in. It
                        receives page views and a small set of marketplace events (for example, that
                        a listing was created or a bid was placed) with no message text,
                        descriptions, or contact details.
                    </li>
                    <li>
                        <strong>Other users</strong>, to the extent that listings, seller contact
                        details, bids, offers, messages within a conversation and reviews are visible on
                        the Platform by design.
                    </li>
                    <li>
                        <strong>Authorities</strong>, where we are required by law to disclose data.
                    </li>
                </ul>
                <p>
                    We do not share your data with advertisers or data brokers. If we add a new
                    processor, we will update this Notice before it goes live.
                </p>
            </>
        ),
    },
    {
        id: 'our-limits',
        title: 'Where our role ends, and what we do not do',
        content: (
            <>
                <p>
                    The sections above describe what we hold and why. This section describes the limits
                    of that role. It does not remove any right the law gives you.
                </p>
                <ul>
                    <li>
                        <strong>We do not sell or rent your data.</strong> We do not sell it to data
                        brokers, and we do not use it for third-party advertising or profiling.
                    </li>
                    <li>
                        <strong>We run no advertising trackers.</strong> The app contains no
                        advertising pixel or cross-site tracker, and we do not sell your data or
                        use it for behavioural advertising. We do use two processors for the
                        marketplace itself: Sentry for error monitoring, which runs by default and
                        collects only technical error reports with no personal data, and PostHog
                        for usage analytics, which runs only when you opt in and collects page
                        views and a small set of marketplace events with no message text,
                        descriptions, or contact details. You can turn analytics off at any time
                        from your profile, under Privacy, Consent &amp; Data Rights. If we add
                        another processor, we will update this Notice before it goes live.
                    </li>
                    <li>
                        <strong>We do not train models on your content.</strong> Your listings, photos,
                        messages and reviews are not used to train machine-learning models and are not
                        used to build an advertising profile.
                    </li>
                    <li>
                        <strong>We are not the publisher of your content.</strong> You decide what to
                        publish. We do not adopt a listing, photo, message or review as our own
                        statement.
                    </li>
                    <li>
                        <strong>Public by design.</strong> Listings, a listing’s location, seller contact
                        details you choose to show, bids, reviews and the profile details you publish are
                        visible to other signed-in users. Do not publish anything you would not want
                        copied, screenshotted or kept by someone else.
                    </li>
                    <li>
                        <strong>We are not responsible for what you send another user outside the
                        Platform.</strong> If you move a conversation to WhatsApp, a phone call or an
                        in-person meeting, that disclosure is between you and them. We cannot retrieve,
                        correct or delete their copy, and deleting data here does not delete their copy.
                    </li>
                    <li>
                        <strong>We do not verify identity, age or the accuracy of a profile.</strong> We
                        check the email domain at signup. We do not confirm that a person is who they say
                        they are, that they are over 18, or that a detail in their profile is true.
                        Keeping your own data accurate is your responsibility; the correction route is in
                        section 12.
                    </li>
                    <li>
                        <strong>We hold no payment data.</strong> We do not process payments, so we do not
                        receive or store card, UPI or bank credentials.
                    </li>
                    <li>
                        <strong>We may remove data, and we do not guarantee that content stays
                        available.</strong> We may remove content that breaches the Terms or the law. A
                        listing, message or review may disappear without notice.
                    </li>
                    <li>
                        <strong>Our role is limited to the processing we decide.</strong> We act as a data
                        fiduciary for the processing described in sections 2 to 5. We are not a trustee,
                        custodian or agent of your data in any wider sense, and we do not act as your
                        agent in a user-to-user transaction.
                    </li>
                </ul>
            </>
        ),
    },
    {
        id: 'location',
        title: 'Where your data is stored',
        content: (
            <>
                <p>
                    Our infrastructure providers may store or process data outside India. Where that
                    happens, we rely on the transfer rules in the DPDP Act and the DPDP Rules, and we
                    require our processors to protect the data to a comparable standard.
                </p>
                <p>
                    Our providers may process data in the regions they operate. You can ask us for the
                    current configuration through the grievance route.
                </p>
            </>
        ),
    },
    {
        id: 'retention',
        title: 'How long we keep it',
        content: (
            <>
                <ul>
                    <li>Account and profile data: while your account is open, then deleted or anonymised within 30 days, unless the law requires longer retention.</li>
                    <li>Listings and images: until you delete them or we remove them, then removed from active views within 7 days.</li>
                    <li>Bids, offers and messages: up to 3 years from the transaction or last message, for dispute resolution.</li>
                    <li>Reviews: while your profile is active, unless you ask us to remove the review.</li>
                    <li>Alert emails: until you unsubscribe.</li>
                    <li>Technical logs: up to 12 months, as managed by our providers.</li>
                    <li>Error reports (Sentry): up to 90 days.</li>
                    <li>Analytics events (PostHog): while your account is open, then deleted or anonymised within 30 days of account deletion. Turning analytics off stops new events from being collected; to delete events already collected, ask us through the grievance route.</li>
                </ul>
                <p>
                    When a retention period ends, we delete or anonymise the data. We may keep a minimal
                    record where the law requires it.
                </p>
            </>
        ),
    },
    {
        id: 'security',
        title: 'How we protect it',
        content: (
            <>
                <p>
                    We use reasonable security safeguards as required by the DPDP Act, including
                    authentication, database access rules, restricted access to conversations, and
                    provider-managed infrastructure.
                </p>
                <p>
                    No system is perfectly secure. If you think your account or data has been
                    compromised, contact us immediately through the grievance route so we can
                    investigate.
                </p>
            </>
        ),
    },
    {
        id: 'breach',
        title: 'If there is a breach',
        content: (
            <>
                <p>
                    If we become aware of a personal-data breach, we will investigate, contain it, and
                    notify the Data Protection Board of India and affected users as required by law. We
                    will also report a reportable cyber incident to CERT-In where the applicable
                    directions require it.
                </p>
                <p>
                    We will keep an internal incident record so that we can explain what happened and
                    what we changed.
                </p>
            </>
        ),
    },
    {
        id: 'rights',
        title: 'Your rights',
        content: (
            <>
                <p>You can ask us to:</p>
                <ul>
                    <li>confirm what personal data we hold about you and give you a summary;</li>
                    <li>correct inaccurate or incomplete data;</li>
                    <li>erase data that is no longer needed, subject to legal retention;</li>
                    <li>withdraw consent, as easily as you gave it;</li>
                    <li>nominate another person to exercise your rights if you cannot; and</li>
                    <li>address a grievance about how we handle your data.</li>
                </ul>
                <p>
                    Use the <Link href="/grievance">grievance page</Link> or email{' '}
                    <a href={`mailto:${GRIEVANCE.email}`}>{GRIEVANCE.email}</a>. We may need to verify
                    that the request comes from you before we act on it.
                </p>
            </>
        ),
    },
    {
        id: 'children',
        title: 'Children',
        content: (
            <>
                <p>
                    Accounts are limited to users aged 18 or above. We do not knowingly collect
                    children’s data, track children’s behaviour, or direct advertising at children.
                </p>
                <p>
                    If you believe a person under 18 has created an account, report it through the
                    grievance route and we will investigate.
                </p>
            </>
        ),
    },
    {
        id: 'complaints',
        title: 'Complaints',
        content: (
            <>
                <p>
                    If you are not satisfied with our response, you may complain to the Data Protection
                    Board of India. You can also use any other remedy available under law.
                </p>
                <p>
                    Complaining to us first is usually faster, but it is not a condition of your right to
                    approach the Board.
                </p>
            </>
        ),
    },
    {
        id: 'changes',
        title: 'Changes to this notice',
        content: (
            <>
                <p>
                    We may update this Notice. For a material change, we will notify you in the app at
                    least 7 days before it takes effect and, where required, ask for fresh consent.
                </p>
                <p>
                    We record the version number with each acceptance so that we can identify the text
                    that applied. Previous versions are available on request through the grievance route.
                </p>
            </>
        ),
    },
];

export default function PrivacyPage() {
    return (
        <LegalPage
            eyebrow="Legal"
            title="Privacy Notice"
            summary="What we collect, why we need it, who sees it, how long we keep it, and how to exercise your rights."
            sections={sections}
            currentHref="/privacy"
        />
    );
}
