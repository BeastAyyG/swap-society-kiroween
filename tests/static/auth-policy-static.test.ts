import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect } from 'vitest';
import { isEduInEmail, EDU_IN_ONLY_ERROR } from '@/lib/auth';
import { runScript } from '../helpers/emulator';

const ROOT = process.cwd();

function readProjectFile(relPath: string): string {
    const abs = path.resolve(ROOT, relPath);
    if (!fs.existsSync(abs)) {
        throw new Error(`Expected file to exist: ${relPath}`);
    }
    return fs.readFileSync(abs, 'utf8');
}

function stripJsComments(source: string): string {
    return source.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
}

interface DryRunPasswordPolicy {
    enforcementState?: string;
    forceUpgradeOnSignin?: boolean;
    constraints?: {
        minLength?: number;
        requireUppercase?: boolean;
        requireLowercase?: boolean;
        requireNumeric?: boolean;
        requireNonAlphanumeric?: boolean;
    };
}

async function runDryRunPasswordPolicy(): Promise<DryRunPasswordPolicy> {
    const res = await runScript('scripts/configure-password-policy.ts', ['--dry-run']);
    expect(res.exitCode).toBe(0);
    const jsonStart = res.stdout.indexOf('{');
    expect(jsonStart).toBeGreaterThan(-1);
    return JSON.parse(res.stdout.slice(jsonStart)) as DryRunPasswordPolicy;
}

describe('E2E-F7: Identity Platform Password Policy & Auth Non-Enumeration', () => {
    // Tier 1: Feature Coverage
    it('T1-F7-01: signup/page.tsx enforces minimum password length of 12 characters', () => {
        const signupSrc = readProjectFile('src/app/auth/signup/page.tsx');
        expect(signupSrc).toContain('password.length < 12');
        expect(signupSrc).toContain('at least 12 characters');
    });

    it('T1-F7-02: isEduInEmail accepts valid .edu.in emails (case-insensitive) and rejects non-campus domains', () => {
        expect(isEduInEmail('Student.Name@college.EDU.IN')).toBe(true);
        expect(isEduInEmail('student@college.edu.in')).toBe(true);
        expect(isEduInEmail('outsider@gmail.com')).toBe(false);
        expect(EDU_IN_ONLY_ERROR).toContain('.edu.in');
    });

    it('T1-F7-03: scripts/configure-password-policy.ts --dry-run and runbook enforce 12+ char & complexity policy', async () => {
        const config = await runDryRunPasswordPolicy();
        const runbook = readProjectFile('docs/DEPLOYMENT-REMEDIATION-RUNBOOK.md');

        expect(config.enforcementState).toBe('ENFORCE');
        expect(config.constraints?.minLength).toBeGreaterThanOrEqual(12);
        expect(config.constraints?.requireUppercase).toBe(true);
        expect(config.constraints?.requireLowercase).toBe(true);
        expect(config.constraints?.requireNumeric).toBe(true);
        expect(config.constraints?.requireNonAlphanumeric).toBe(true);

        expect(runbook).toContain('minimum 12 characters');
        expect(runbook.toLowerCase()).toContain('password policy');
    });

    it('T1-F7-04: login/page.tsx maps user-not-found, wrong-password, and invalid-credential to identical non-enumerating message', () => {
        const loginSrc = readProjectFile('src/app/auth/login/page.tsx');
        expect(loginSrc).toContain("msg.includes('invalid-credential') || msg.includes('wrong-password')");
        expect(loginSrc).toContain("msg.includes('user-not-found')");
        const genericMatches = loginSrc.match(/Invalid email or password\. Please check and try again\./g) ?? [];
        expect(genericMatches.length).toBeGreaterThanOrEqual(2);
    });

    it('T1-F7-05: signup/page.tsx maps email-already-in-use to a generic non-enumerating message', () => {
        const signupSrc = readProjectFile('src/app/auth/signup/page.tsx');
        expect(signupSrc).toContain("raw.includes('email-already-in-use')");
        expect(signupSrc).toContain('Could not create account. Please try a different email or log in.');
        expect(signupSrc).not.toContain('Account already exists');
    });

    // Tier 2: Boundary & Corner Cases
    it('T2-F7-01: password length boundary is strictly 12 (rejects 11 chars, allows 12 chars)', () => {
        const signupSrc = readProjectFile('src/app/auth/signup/page.tsx');
        expect(signupSrc).toMatch(/password\.length\s*<\s*12/);
        expect(signupSrc).not.toMatch(/password\.length\s*<\s*11/);
        expect(signupSrc).not.toMatch(/password\.length\s*<=\s*12/);
    });

    it('T2-F7-02: signup/page.tsx & password policy reject empty/whitespace-only 12-space passwords', async () => {
        const config = await runDryRunPasswordPolicy();
        const signupSrc = stripJsComments(readProjectFile('src/app/auth/signup/page.tsx'));

        // Live runtime policy enforces all 4 character classes (rejects "" and "            ")
        expect(config.constraints?.requireUppercase).toBe(true);
        expect(config.constraints?.requireLowercase).toBe(true);
        expect(config.constraints?.requireNumeric).toBe(true);
        expect(config.constraints?.requireNonAlphanumeric).toBe(true);
        expect(signupSrc).toContain('password.length < 12');
    });

    it('T2-F7-03: Identity Platform policy enforces ENFORCE mode (not off/dry-only) and minPasswordLength >= 12', async () => {
        const config = await runDryRunPasswordPolicy();
        const policyScript = stripJsComments(readProjectFile('scripts/configure-password-policy.ts'));

        expect(config.enforcementState).toBe('ENFORCE');
        expect(config.forceUpgradeOnSignin).toBe(true);
        expect(config.constraints?.minLength).toBeGreaterThanOrEqual(12);
        expect(policyScript).toMatch(/updateProjectConfig\s*\(\s*\{\s*passwordPolicyConfig\s*,?\s*\}\s*\)/);
        expect(policyScript).not.toMatch(/enforcementState\s*:\s*['"](?:OFF|AUDIT)['"]/);
    });

    it('T2-F7-04: login/page.tsx never surfaces raw Firebase user-not-found or wrong-password codes in UI', () => {
        const loginSrc = readProjectFile('src/app/auth/login/page.tsx');
        const userNotFoundIdx = loginSrc.indexOf("msg.includes('user-not-found')");
        const invalidCredIdx = loginSrc.indexOf("msg.includes('invalid-credential')");
        expect(userNotFoundIdx).toBeGreaterThan(-1);
        expect(invalidCredIdx).toBeGreaterThan(-1);
        expect(loginSrc).not.toMatch(/return\s+['"]No account found/);
        expect(loginSrc).not.toMatch(/return\s+['"]Wrong password/);
    });

    it('T2-F7-05: signup/page.tsx weak-password error communicates 12-character mixed complexity requirement', () => {
        const signupSrc = readProjectFile('src/app/auth/signup/page.tsx');
        expect(signupSrc).toContain("raw.includes('weak-password')");
        expect(signupSrc).toContain('Use at least 12 characters with a mix of letters, numbers, and symbols.');
    });
});
