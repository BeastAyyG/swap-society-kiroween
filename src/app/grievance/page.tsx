import type { Metadata } from 'next';
import Link from 'next/link';
import LegalPage, { type LegalSection } from '@/components/legal/LegalPage';
import { GRIEVANCE } from '@/lib/legal';

export const metadata: Metadata = {
    title: 'Grievance Redressal — SwapSociety',
    description:
        'How to report a listing, an account, an auction problem or a data request to SwapSociety.',
};

const mailto = `mailto:${GRIEVANCE.email}?subject=${encodeURIComponent(
    'SwapSociety grievance'
)}&body=${encodeURIComponent(
    'What happened:\n\nListing or account link:\n\nWhat outcome you want:\n\n'
)}`;

const sections: LegalSection[] = [
    {
        id: 'contact',
        title: 'Contact the grievance officer',
        content: (
            <>
                <p>
                    <strong>{GRIEVANCE.officer}</strong>
                    <br />
                    Email: <a href={mailto}>{GRIEVANCE.email}</a>
                    <br />
                    Postal address: {GRIEVANCE.address}
                </p>
                <p>
                    Email is the fastest route. Include the subject line “SwapSociety grievance” and the
                    details listed below so we can act without going back and forth.
                </p>
            </>
        ),
    },
    {
        id: 'what-we-handle',
        title: 'What we handle',
        content: (
            <>
                <ul>
                    <li>a listing that is prohibited, misleading, unsafe or infringing;</li>
                    <li>an account that is fake, impersonating someone, or harassing another user;</li>
                    <li>an auction problem, such as a bid that was not recorded or a seller who will not complete a sale;</li>
                    <li>a message that is abusive, threatening or a scam;</li>
                    <li>a review that you believe is false or defamatory;</li>
                    <li>a request to access, correct or erase your personal data; and</li>
                    <li>a security concern about the Platform.</li>
                </ul>
            </>
        ),
    },
    {
        id: 'what-to-include',
        title: 'What to include',
        content: (
            <>
                <ul>
                    <li>your account email, so we can identify you;</li>
                    <li>the listing link, account name or message thread involved;</li>
                    <li>what happened, with dates and times where possible;</li>
                    <li>screenshots or other evidence, if you have them;</li>
                    <li>what outcome you are asking for; and</li>
                    <li>whether the issue is urgent, and why.</li>
                </ul>
                <p>
                    Do not send passwords, one-time codes or payment card details. We will never ask for
                    them.
                </p>
            </>
        ),
    },
    {
        id: 'timeline',
        title: 'What happens next',
        content: (
            <>
                <ol>
                    <li>We acknowledge your complaint within {GRIEVANCE.acknowledgeHours} hours.</li>
                    <li>We review the listing, account, messages or records involved.</li>
                    <li>We may ask you for more information or ask the other user to respond.</li>
                    <li>We aim to resolve the complaint within {GRIEVANCE.resolveDays} days.</li>
                    <li>We tell you the outcome and what we changed, where we can.</li>
                </ol>
                <p>
                    Complex cases can take longer. If that happens, we will tell you why and give you a
                    new estimate.
                </p>
            </>
        ),
    },
    {
        id: 'urgent',
        title: 'Urgent safety issues',
        content: (
            <>
                <p>
                    If someone is in immediate danger, contact local emergency services first. Then tell
                    us through the grievance route so we can suspend the account or remove the listing.
                </p>
                <p>
                    For threats, extortion or fraud, you may also report the matter to the police. We will
                    cooperate with a lawful request.
                </p>
            </>
        ),
    },
    {
        id: 'data-rights',
        title: 'Data requests',
        content: (
            <>
                <p>
                    To access, correct, erase or port your data, or to withdraw consent, email us with
                    the subject “Data request”. We may ask you to verify that the request comes from you
                    before we act.
                </p>
                <p>
                    We respond within the period required by the DPDP Act and the DPDP Rules. If we
                    cannot fulfil a request, we will explain why.
                </p>
            </>
        ),
    },
    {
        id: 'escalation',
        title: 'If you are not satisfied',
        content: (
            <>
                <p>
                    If our response does not resolve the issue, you may complain to the Data Protection
                    Board of India for personal-data matters, or use a consumer forum under the Consumer
                    Protection Act 2019 for a consumer dispute.
                </p>
                <p>
                    You may also approach a court of competent jurisdiction. Using our grievance route
                    first is usually faster, but it is not a condition of your legal rights.
                </p>
            </>
        ),
    },
    {
        id: 'report-steps',
        title: 'Report a listing or account',
        content: (
            <>
                <ol>
                    <li>Open the listing or profile and copy its link.</li>
                    <li>Email <a href={mailto}>{GRIEVANCE.email}</a> with the link and a short description.</li>
                    <li>Attach a screenshot if the content may be deleted or edited.</li>
                    <li>Tell us whether you want the content removed, the account reviewed, or both.</li>
                </ol>
                <p>
                    For an auction dispute, include the listing link, the bid amount and the approximate
                    time of your bid so we can match it to the record.
                </p>
            </>
        ),
    },
    {
        id: 'other-documents',
        title: 'Related documents',
        content: (
            <>
                <p>
                    The <Link href="/terms">Terms of Service</Link> explain the rules, the{' '}
                    <Link href="/privacy">Privacy Notice</Link> explains data handling, and the{' '}
                    <Link href="/auction-rules">Auction Rules</Link> explain bidding.
                </p>
            </>
        ),
    },
];

export default function GrievancePage() {
    return (
        <LegalPage
            eyebrow="Support"
            title="Grievance Redressal"
            summary="Report a listing, an account, an auction problem or a data request. We acknowledge within 48 hours and aim to resolve within 15 days."
            sections={sections}
            currentHref="/grievance"
        />
    );
}
