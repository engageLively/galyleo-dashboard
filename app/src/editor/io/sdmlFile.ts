/**
 * Reading a table from a local SDML file, for the editor's
 * "Add Table → Load from file…" button.
 *
 * An SDML table file is JSON holding a `schema` (the column list) and `rows`,
 * and usually `"type": "RowTable"`. This is what the Galyleo Service's
 * download_table produces, and what constructGalyleoTable reads for a table's
 * `staticUrl`. The dashboard's own table spec calls the column list `columns`,
 * so this module translates one into the other.
 */
import type { GalyleoColumn } from '../../types/dashboard';

/** A table read from an SDML file, ready to become a dashboard table spec. */
export interface SdmlFileTable {
  /** The table's name: the file's `name` field, else the file name without its extension. */
  name: string;
  /** The table's columns, from the file's `schema`. */
  columns: GalyleoColumn[];
  /** The table's rows, or undefined if the file has none. */
  rows?: unknown[][];
}

/**
 * Parse the text of an SDML file into a table.
 *
 * The columns come from `schema`. For files written by older editors, which
 * used the dashboard's own field name, `columns` is accepted when there is no
 * `schema`.
 *
 * @param text - the file's contents.
 * @param fileName - the file's name, used for the table name and in error messages.
 * @returns the table's name, columns and rows.
 * @throws Error with a message fit to show the user, if the text isn't JSON
 *   or has no non-empty column list.
 */
export function tableFromSdmlFile(text: string, fileName: string): SdmlFileTable {
  let sdml: Record<string, unknown>;
  try {
    sdml = JSON.parse(text) as Record<string, unknown>;
  } catch {
    throw new Error(`${fileName} is not valid JSON`);
  }
  if (sdml === null || typeof sdml !== 'object' || Array.isArray(sdml)) {
    throw new Error(`${fileName} is not an SDML table: expected a JSON object`);
  }

  const columns = Array.isArray(sdml.schema) ? sdml.schema : sdml.columns;
  if (!Array.isArray(columns) || columns.length === 0) {
    throw new Error(`${fileName}: no columns found (an SDML table lists them in "schema")`);
  }

  const name = typeof sdml.name === 'string' && sdml.name
    ? sdml.name
    : fileName.replace(/\.[^.]+$/, '');
  return {
    name,
    columns: columns as GalyleoColumn[],
    rows: Array.isArray(sdml.rows) ? sdml.rows as unknown[][] : undefined,
  };
}
