// Sentry server config. Initializes only when the DSN is present.
// No personal data, no replay, no tracing, no profiling.
import * as Sentry from '@sentry/nextjs';

const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN;
if (dsn) {
    Sentry.init({
        dsn,
        sendDefaultPii: false,
    });
}
