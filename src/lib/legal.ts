// Central place for legal document versions and contact details.
// Bump LEGAL_VERSION whenever the Terms or Privacy Notice change materially.
// These values are also written into each consent record.

export const LEGAL_VERSION = '1.4';
export const LEGAL_UPDATED = '4 December 2026';
export const LEGAL_UPDATED_ISO = '2026-12-04';

export const GRIEVANCE = {
    officer: 'Project Administrator, Swap Society',
    email: 'grievance@swapsociety.app',
    address: 'Andhra Pradesh, India',
    acknowledgeHours: 48,
    resolveDays: 15,
};

export interface LegalDocLink {
    href: string;
    label: string;
    description: string;
}

export const LEGAL_DOCS: LegalDocLink[] = [
    {
        href: '/terms',
        label: 'Terms of Service',
        description: 'The rules for using the marketplace, including auctions and liability.',
    },
    {
        href: '/privacy',
        label: 'Privacy Notice',
        description: 'What personal data we collect, why, and the rights you have.',
    },
    {
        href: '/auction-rules',
        label: 'Auction Rules',
        description: 'How bidding works, what makes a bid valid, and what happens at close.',
    },
    {
        href: '/grievance',
        label: 'Grievance Redressal',
        description: 'How to report a listing, an account, or a data request.',
    },
];
