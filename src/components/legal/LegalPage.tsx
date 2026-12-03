import type { ReactNode } from 'react';
import Link from 'next/link';
import styles from './LegalPage.module.css';
import { LEGAL_DOCS, LEGAL_UPDATED, LEGAL_VERSION } from '@/lib/legal';

export interface LegalSection {
    id: string;
    title: string;
    content: ReactNode;
}

interface LegalPageProps {
    eyebrow: string;
    title: string;
    summary: string;
    sections: LegalSection[];
    currentHref: string;
}

export default function LegalPage({
    eyebrow,
    title,
    summary,
    sections,
    currentHref,
}: LegalPageProps) {
    const related = LEGAL_DOCS.filter((doc) => doc.href !== currentHref);

    return (
        <div className={styles.page} id="top">
            <div className={`container ${styles.shell}`}>
                <header className={styles.hero}>
                    <span className={styles.eyebrow}>{eyebrow}</span>
                    <h1 className={styles.title}>{title}</h1>
                    <p className={styles.summary}>{summary}</p>
                    <div className={styles.meta}>
                        <span className={styles.metaChip}>Version {LEGAL_VERSION}</span>
                        <span className={styles.metaChip}>Last updated {LEGAL_UPDATED}</span>
                        <span className={styles.metaChip}>Governing law: India</span>
                    </div>
                </header>

                <div className={styles.layout}>
                    <aside className={styles.sidebar}>
                        <nav className={styles.toc} aria-label="On this page">
                            <p className={styles.tocTitle}>On this page</p>
                            <ol className={styles.tocList}>
                                {sections.map((section, index) => (
                                    <li key={section.id}>
                                        <a href={`#${section.id}`} className={styles.tocLink}>
                                            <span className={styles.tocNumber}>{index + 1}</span>
                                            {section.title}
                                        </a>
                                    </li>
                                ))}
                            </ol>
                        </nav>

                        <div className={styles.related}>
                            <p className={styles.relatedTitle}>Related documents</p>
                            {related.map((doc) => (
                                <Link key={doc.href} href={doc.href} className={styles.relatedLink}>
                                    <span>{doc.label}</span>
                                    <span className={styles.relatedArrow} aria-hidden="true">
                                        &rarr;
                                    </span>
                                </Link>
                            ))}
                        </div>
                    </aside>

                    <article className={styles.content}>
                        {sections.map((section, index) => (
                            <section key={section.id} id={section.id} className={styles.section}>
                                <div className={styles.sectionHeading}>
                                    <span className={styles.sectionNumber}>{index + 1}</span>
                                    <h2 className={styles.sectionTitle}>{section.title}</h2>
                                </div>
                                <div className={styles.sectionBody}>{section.content}</div>
                            </section>
                        ))}

                        <div className={styles.footerNote}>
                            <p>
                                This page is part of the Swap Society policy set. If anything here is
                                unclear, use the grievance route before relying on your own reading of it.
                            </p>
                            <div className={styles.footerLinks}>
                                <Link href="/grievance" className={styles.footerLink}>
                                    Contact the grievance officer
                                </Link>
                                <a href="#top" className={styles.footerLink}>
                                    Back to top
                                </a>
                            </div>
                        </div>
                    </article>
                </div>
            </div>
        </div>
    );
}
