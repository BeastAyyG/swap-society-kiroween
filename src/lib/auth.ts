import { sendPasswordResetEmail } from 'firebase/auth';
import { auth } from '@/lib/firebase';

export const EDU_IN_ONLY_ERROR =
    'Only .edu.in email addresses can join Swap-Society.';

/**
 * Checks whether an email address belongs to a .edu.in domain.
 */
export function isEduInEmail(email: string): boolean {
    return /^[^@\s]+@[^@\s]+\.edu\.in$/.test(email.trim().toLowerCase());
}

/**
 * F3: password-reset / mailbox-ownership recovery. Sends the Firebase reset
 * email to the given campus address.
 */
export async function sendPasswordReset(email: string): Promise<void> {
    if (!auth) {
        throw new Error('Authentication is unavailable right now.');
    }
    await sendPasswordResetEmail(auth, email);
}
