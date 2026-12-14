/**
 * Where the studio publishes dashboards and which SDTP servers it offers as
 * table sources. Worked out once per page load and cached.
 *
 * In order of preference:
 *   1. The page URL's `galyleo_server` and `table_server` parameters, which
 *      the JupyterLab extension passes in.
 *   2. The Galyleo Service that served this page, when the studio is served
 *      from `…/services/<name>/static/…` (as it is on a Hub). This covers a
 *      studio opened directly, or opened by the extension before it knew the
 *      server (#239).
 *   3. `galyleo.config.json` next to the app, for standalone use.
 * With a publish server from 1 or 2, the server's own `/config` can replace
 * it and supply the table servers; explicit `table_server` parameters win.
 */

export interface GalyleoConfig {
  /** Base URL of the Galyleo Service dashboards are published to; '' if none. */
  publishServer: string;
  /** Base URLs of the SDTP servers offered as table sources. */
  tableServers: string[];
}

/** The parts of the page's location and environment the config depends on. */
export interface ConfigSource {
  /** The page URL's query string, e.g. window.location.search. */
  search: string;
  /** The page URL's path, e.g. window.location.pathname. */
  pathname: string;
  /** The page's origin, e.g. window.location.origin. */
  origin: string;
  /** The app's base URL, ending in '/' (Vite's import.meta.env.BASE_URL). */
  baseUrl: string;
  /** The fetch to use; tests pass a fake. */
  fetch: typeof fetch;
}

let _promise: Promise<GalyleoConfig> | null = null;

/**
 * Return this page's Galyleo configuration, working it out on the first call.
 *
 * Side effects: the first call fetches the publish server's /config or the
 * bundled galyleo.config.json; later calls return the cached result.
 */
export function fetchGalyleoConfig(): Promise<GalyleoConfig> {
  if (!_promise) {
    _promise = loadGalyleoConfig({
      search: window.location.search,
      pathname: window.location.pathname,
      origin: window.location.origin,
      baseUrl: import.meta.env.BASE_URL ?? '/',
      fetch: window.fetch.bind(window),
    });
  }
  return _promise;
}

/**
 * Return the Galyleo Service that served a page at `pathname`, as an absolute
 * URL: `${origin}/services/<name>` for a path under
 * `/services/<name>/static/`, else null.
 *
 * @param pathname - the page's path.
 * @param origin - the page's origin.
 */
export function serviceServingPage(pathname: string, origin: string): string | null {
  const match = pathname.match(/^(\/services\/[^/]+)\/static\//);
  return match ? `${origin}${match[1]}` : null;
}

/**
 * Work out the configuration for a page; see the module comment for the order.
 *
 * @param source - the page's location, base URL and a fetch function.
 * @returns the configuration. It never throws: a server or file that can't
 *   be fetched is skipped, and with nothing at all both fields are empty.
 *
 * Side effects: may fetch `${publishServer}/config` (with credentials) and
 * `${baseUrl}galyleo.config.json`.
 */
export async function loadGalyleoConfig(source: ConfigSource): Promise<GalyleoConfig> {
  const params = new URLSearchParams(source.search);
  const tableServerParams = params.getAll('table_server');
  const galyleoServer = params.get('galyleo_server')
    ?? serviceServingPage(source.pathname, source.origin);

  if (galyleoServer || tableServerParams.length > 0) {
    const publishServer = galyleoServer ?? '';
    const tableServers = tableServerParams.length > 0
      ? tableServerParams
      : (publishServer ? [publishServer] : []);

    if (publishServer) {
      try {
        const r = await source.fetch(`${publishServer}/config`, { credentials: 'include' });
        if (r.ok) {
          const cfg = await r.json() as Partial<GalyleoConfig>;
          return {
            publishServer: cfg.publishServer ?? publishServer,
            tableServers: tableServerParams.length > 0 ? tableServerParams : (cfg.tableServers ?? tableServers),
          };
        }
      } catch { /* fall through to URL params */ }
    }

    return { publishServer, tableServers };
  }

  // Standalone: the galyleo.config.json shipped with the app (public/).
  // Relative to the app's base URL, not the site root, so it is found when
  // the app is served from a subpath (GitHub Pages, a Galyleo Service).
  try {
    const r = await source.fetch(`${source.baseUrl}galyleo.config.json`);
    if (r.ok) {
      const cfg = await r.json() as Partial<GalyleoConfig>;
      return {
        publishServer: cfg.publishServer ?? '',
        tableServers: cfg.tableServers ?? [],
      };
    }
  } catch { /* fall through */ }

  return { publishServer: '', tableServers: [] };
}
