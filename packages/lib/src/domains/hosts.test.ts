import {
    adminOrigin,
    parseAppHost,
    rootRedirectTarget,
    workspaceOrigin,
} from '@busypeople/lib/domains/hosts';

import { describe, expect, it } from 'vitest';

const DOMAIN = 'local.busypeople.app';

describe('parseAppHost', () => {
    it.each([
        ['local.busypeople.app', { kind: 'bare' }],
        ['LOCAL.busypeople.app.', { kind: 'bare' }],
        ['admin.local.busypeople.app', { kind: 'admin' }],
        ['Admin.local.busypeople.app', { kind: 'admin' }],
        ['acme.local.busypeople.app', { kind: 'workspace', slug: 'acme' }],
        ['a.b.local.busypeople.app', { kind: 'foreign' }],
        ['evil-local.busypeople.app', { kind: 'foreign' }],
        ['local.busypeople.app.evil.com', { kind: 'foreign' }],
        ['busypeople.app', { kind: 'foreign' }],
    ])('reads %s', (hostname, expected) => {
        expect(parseAppHost(hostname, DOMAIN)).toEqual(expected);
    });

    it('never sees a workspace without an app domain', () => {
        expect(parseAppHost('acme.example.com', '')).toEqual({
            kind: 'foreign',
        });
    });
});

describe('origins', () => {
    it('builds the admin origin on the page protocol and port', () => {
        expect(adminOrigin(DOMAIN, { port: '', protocol: 'https:' })).toBe(
            'https://admin.local.busypeople.app',
        );
        expect(
            adminOrigin('busypeople.test', {
                port: '8443',
                protocol: 'https:',
            }),
        ).toBe('https://admin.busypeople.test:8443');
    });

    it('builds a workspace origin', () => {
        expect(
            workspaceOrigin('acme', DOMAIN, { port: '', protocol: 'https:' }),
        ).toBe('https://acme.local.busypeople.app');
    });
});

describe('rootRedirectTarget', () => {
    it.each([
        ['https://busypeople.app', 'https://busypeople.app/'],
        [
            '  https://busypeople.app/hello?x=1 ',
            'https://busypeople.app/hello?x=1',
        ],
        [
            'https://admin.local.busypeople.app/',
            'https://admin.local.busypeople.app/',
        ],
        ['https://local.busypeople.app', null],
        ['https://LOCAL.busypeople.app/somewhere', null],
        ['http://local.busypeople.app:8080/', null],
        ['javascript:alert(1)', null],
        ['busypeople.app', null],
        ['', null],
        [undefined, null],
    ])('takes %s: %s', (value, expected) => {
        expect(rootRedirectTarget(value, DOMAIN)).toBe(expected);
    });
});
