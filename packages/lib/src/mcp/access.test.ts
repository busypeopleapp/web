import {
    mcpServerURL,
    parseMCPAvailable,
    parseMCPEnabled,
    parseShowAIContent,
} from '@busypeople/lib/mcp/access';

import { describe, expect, it } from 'vitest';

describe('parseMCPEnabled', () => {
    it('is off when the setting is missing', () => {
        expect(parseMCPEnabled([])).toBe(false);
    });

    it('reads the setting', () => {
        expect(
            parseMCPEnabled([
                { key: 'mcp.enabled', kind: 'bool', value: 'true' },
            ]),
        ).toBe(true);
        expect(
            parseMCPEnabled([
                { key: 'mcp.enabled', kind: 'bool', value: 'false' },
            ]),
        ).toBe(false);
    });
});

describe('parseMCPAvailable', () => {
    const setting = { key: 'mcp.enabled', kind: 'bool', value: 'false' };

    it('is unavailable when the setting is missing', () => {
        expect(parseMCPAvailable([])).toBe(false);
    });

    it('reads the plan from the setting', () => {
        expect(parseMCPAvailable([{ ...setting, available: true }])).toBe(true);
        expect(parseMCPAvailable([{ ...setting, available: false }])).toBe(
            false,
        );
    });
});

describe('parseShowAIContent', () => {
    const setting = {
        available: true,
        key: 'mcp.show_ai_content',
        kind: 'bool',
        value: 'true',
    };

    it('is off without the setting', () => {
        expect(parseShowAIContent([])).toBe(false);
    });

    it('reads the setting', () => {
        expect(parseShowAIContent([setting])).toBe(true);
        expect(parseShowAIContent([{ ...setting, value: 'false' }])).toBe(
            false,
        );
    });

    it('is off when the plan leaves MCP out', () => {
        expect(parseShowAIContent([{ ...setting, available: false }])).toBe(
            false,
        );
    });
});

describe('mcpServerURL', () => {
    it('joins the API URL and the workspace slug', () => {
        expect(mcpServerURL('https://api.example.com', 'acme')).toBe(
            'https://api.example.com/mcp/acme',
        );
    });

    it('drops trailing slashes of the API URL', () => {
        expect(mcpServerURL('https://api.example.com//', 'acme')).toBe(
            'https://api.example.com/mcp/acme',
        );
    });
});
