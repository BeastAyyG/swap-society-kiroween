'use client';

import { useEffect } from 'react';
import * as Sentry from '@sentry/nextjs';

export default function GlobalError({
    error,
    reset,
}: {
    error: Error & { digest?: string };
    reset: () => void;
}) {
    useEffect(() => {
        Sentry.captureException(error);
    }, [error]);

    return (
        <html>
            <body>
                <main style={{ padding: '2rem', fontFamily: 'sans-serif', maxWidth: '560px', margin: '0 auto' }}>
                    <h1>Something went wrong</h1>
                    <p>
                        SwapSociety hit an unexpected error. Our team has been notified.
                    </p>
                    <button
                        type="button"
                        onClick={() => reset()}
                        style={{
                            padding: '10px 20px',
                            borderRadius: '999px',
                            border: 'none',
                            background: '#111111',
                            color: '#ffffff',
                            fontWeight: 700,
                            cursor: 'pointer',
                        }}
                    >
                        Try again
                    </button>
                </main>
            </body>
        </html>
    );
}
