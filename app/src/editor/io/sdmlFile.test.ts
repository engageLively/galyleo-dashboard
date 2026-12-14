import { describe, expect, it } from 'vitest';
import { tableFromSdmlFile } from './sdmlFile';

// Shaped like the files in engageLively/galyleo-dashboard#232 and like the
// Galyleo Service's download_table output: "schema" and "rows", with or
// without "type": "RowTable", and no "columns".
const schema = [
  { name: 'date', type: 'date' },
  { name: 'station', type: 'string' },
  { name: 'temperature', type: 'number' },
];
const rows = [
  ['2023-01-01', 'Naha', 17.2],
  ['2023-01-02', 'Naha', null],
];

describe('tableFromSdmlFile', () => {
  it('reads the columns from "schema" in a RowTable file (#237)', () => {
    const text = JSON.stringify({ type: 'RowTable', schema, rows });
    expect(tableFromSdmlFile(text, 'okinawa_weather.sdml')).toEqual({
      name: 'okinawa_weather', columns: schema, rows,
    });
  });

  it('reads "schema" when the file has no "type"', () => {
    const table = tableFromSdmlFile(JSON.stringify({ schema, rows }), 'ufos.sdml');
    expect(table.columns).toEqual(schema);
    expect(table.rows).toEqual(rows);
  });

  it('accepts "columns" when there is no "schema"', () => {
    const table = tableFromSdmlFile(JSON.stringify({ columns: schema, rows }), 'old.json');
    expect(table.columns).toEqual(schema);
  });

  it('prefers "schema" when a file has both', () => {
    const other = [{ name: 'x', type: 'number' }];
    const table = tableFromSdmlFile(JSON.stringify({ schema, columns: other }), 't.sdml');
    expect(table.columns).toEqual(schema);
  });

  it('names the table from the file\'s "name" field when there is one', () => {
    const table = tableFromSdmlFile(JSON.stringify({ name: 'weather', schema }), 'w.sdml');
    expect(table.name).toBe('weather');
  });

  it('strips only the last extension from the file name', () => {
    expect(tableFromSdmlFile(JSON.stringify({ schema }), 'a.b.sdml').name).toBe('a.b');
    expect(tableFromSdmlFile(JSON.stringify({ schema }), 'noext').name).toBe('noext');
  });

  it('leaves rows undefined when the file has none', () => {
    expect(tableFromSdmlFile(JSON.stringify({ schema }), 't.sdml').rows).toBeUndefined();
  });

  it('rejects text that is not JSON', () => {
    expect(() => tableFromSdmlFile('not json', 'bad.sdml')).toThrow('bad.sdml is not valid JSON');
  });

  it('rejects JSON that is not an object', () => {
    expect(() => tableFromSdmlFile('[1, 2]', 'list.sdml')).toThrow('expected a JSON object');
    expect(() => tableFromSdmlFile('null', 'null.sdml')).toThrow('expected a JSON object');
  });

  it('rejects a file with no columns, or an empty column list', () => {
    expect(() => tableFromSdmlFile(JSON.stringify({ rows }), 'r.sdml')).toThrow('no columns found');
    expect(() => tableFromSdmlFile(JSON.stringify({ schema: [] }), 'e.sdml')).toThrow('no columns found');
  });
});
