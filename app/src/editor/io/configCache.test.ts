import { describe, expect, it } from 'vitest';
import { loadGalyleoConfig, serviceServingPage, type ConfigSource } from './configCache';

const HUB = 'https://hub.example.org';
const SERVICE = `${HUB}/services/galyleo`;
const STUDIO_PATH = '/services/galyleo/static/studio/';

/**
 * A fake fetch that answers from `responses` (URL → JSON body) and records
 * every URL asked for; any other URL is a network error.
 */
function fakeFetch(responses: Record<string, unknown>) {
  const calls: string[] = [];
  const fetch = (async (input: RequestInfo | URL) => {
    const url = String(input);
    calls.push(url);
    if (!(url in responses)) throw new TypeError('Failed to fetch');
    return new Response(JSON.stringify(responses[url]), { status: 200 });
  }) as typeof globalThis.fetch;
  return { fetch, calls };
}

function source(overrides: Partial<ConfigSource>, fetch: typeof globalThis.fetch): ConfigSource {
  return { search: '', pathname: '/', origin: HUB, baseUrl: '/', fetch, ...overrides };
}

describe('serviceServingPage', () => {
  it('finds the service for a page under /services/<name>/static/', () => {
    expect(serviceServingPage(STUDIO_PATH, HUB)).toBe(SERVICE);
    expect(serviceServingPage('/services/other/static/x/index.html', HUB)).toBe(`${HUB}/services/other`);
  });

  it('returns null for any other path', () => {
    expect(serviceServingPage('/', HUB)).toBeNull();
    expect(serviceServingPage('/galyleo-dashboard/editor/', HUB)).toBeNull();
    expect(serviceServingPage('/services/galyleo/config', HUB)).toBeNull();
  });
});

describe('loadGalyleoConfig', () => {
  const serviceConfig = { publishServer: SERVICE, tableServers: [SERVICE] };

  it('uses the serving service when opened with no parameters (#239)', async () => {
    const { fetch, calls } = fakeFetch({ [`${SERVICE}/config`]: serviceConfig });
    const cfg = await loadGalyleoConfig(source({ pathname: STUDIO_PATH }, fetch));
    expect(cfg).toEqual(serviceConfig);
    expect(calls).toEqual([`${SERVICE}/config`]);
  });

  it('falls back to the serving service itself if its /config fails', async () => {
    const { fetch } = fakeFetch({});
    const cfg = await loadGalyleoConfig(source({ pathname: STUDIO_PATH }, fetch));
    expect(cfg).toEqual({ publishServer: SERVICE, tableServers: [SERVICE] });
  });

  it('prefers the galyleo_server parameter to the serving service', async () => {
    const other = 'https://other.example.org/services/galyleo';
    const { fetch, calls } = fakeFetch({ [`${other}/config`]: { publishServer: other, tableServers: [other] } });
    const search = `?galyleo_server=${encodeURIComponent(other)}`;
    const cfg = await loadGalyleoConfig(source({ search, pathname: STUDIO_PATH }, fetch));
    expect(cfg.publishServer).toBe(other);
    expect(calls).toEqual([`${other}/config`]);
  });

  it('keeps explicit table_server parameters over the server\'s list', async () => {
    const { fetch } = fakeFetch({ [`${SERVICE}/config`]: serviceConfig });
    const search = '?table_server=https%3A%2F%2Ftables.example.org';
    const cfg = await loadGalyleoConfig(source({ search, pathname: STUDIO_PATH }, fetch));
    expect(cfg).toEqual({ publishServer: SERVICE, tableServers: ['https://tables.example.org'] });
  });

  it('reads galyleo.config.json from the app base URL when standalone', async () => {
    const standalone = { publishServer: 'http://localhost:5000', tableServers: ['http://localhost:5000'] };
    const { fetch, calls } = fakeFetch({ '/galyleo-dashboard/editor/galyleo.config.json': standalone });
    const cfg = await loadGalyleoConfig(
      source({ pathname: '/galyleo-dashboard/editor/', baseUrl: '/galyleo-dashboard/editor/' }, fetch));
    expect(cfg).toEqual(standalone);
    expect(calls).toEqual(['/galyleo-dashboard/editor/galyleo.config.json']);
  });

  it('returns empty settings when nothing can be fetched', async () => {
    const { fetch } = fakeFetch({});
    expect(await loadGalyleoConfig(source({}, fetch))).toEqual({ publishServer: '', tableServers: [] });
  });
});
