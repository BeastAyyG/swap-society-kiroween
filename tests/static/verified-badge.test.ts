import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect } from 'vitest';

const ROOT = process.cwd();

function readSrc(relPath: string): string {
    return fs.readFileSync(path.resolve(ROOT, relPath), 'utf8');
}

// Fix 21: a user-written display name is never shown on its own. Every
// surface that renders another student's name also shows that the
// account behind it is a verified campus account, while the name itself
// is labelled user-written.
describe('Fix 21: verified campus badge alongside user-written display names', () => {
    it('listing seller card shows the Campus verified account note', () => {
        const src = readSrc('src/app/listing/[id]/page.tsx');
        expect(src).toContain('Campus verified account (.edu.in)');
        expect(src).toContain('Display name is user-written');
    });

    it('public profile page shows the Campus verified account note', () => {
        const src = readSrc('src/app/profile/[id]/page.tsx');
        expect(src).toContain('Campus verified account (.edu.in)');
        expect(src).toContain('Display name is user-written');
    });

    it('messages chat header marks the other party as Campus verified', () => {
        const src = readSrc('src/app/messages/page.tsx');
        expect(src).toContain('Campus verified');
    });
});
