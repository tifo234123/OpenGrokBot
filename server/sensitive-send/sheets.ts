import Papa from "papaparse";
import { read, utils, write, type CellObject, type WorkBook } from "xlsx";

import { columnName, rowUnit, type ReadLimits, type Source, type TextUnit } from "./source.ts";

/** Rows read per sheet. */
export const MAX_SHEET_ROWS = 20_000;

/** A data cell read with its column's header, so "Revenue" over a column makes each number under it a revenue. */
const withHeader = (header: string | undefined, value: string) => (header && header !== value ? `${header}: ${value}` : value);

/** A delimited text file, a row at a time. A data row can be taken out; the header row cannot. */
export function csvSource(text: string, file: string, limits: ReadLimits): Source {
  const rows: Array<{ start: number; end: number; cells: string[] }> = [];
  let cursor = 0;
  let capped = false;
  Papa.parse<string[]>(text, {
    step: (result, parser) => {
      const end = result.meta.cursor;
      rows.push({ start: cursor, end, cells: result.data });
      cursor = end;
      if (end >= limits.maxChars || Date.now() > limits.deadline) {
        capped = end < text.length;
        parser.abort();
      }
    },
  });
  const header = rows[0]?.cells.map((cell) => cell.trim());
  const units: TextUnit[] = rows.map((row, index) => {
    const number = index + 1;
    const cells = row.cells.map((value, column) => ({
      text: index === 0 || !value.trim() ? value : withHeader(header?.[column], value),
      cell: `${columnName(column)}${number}`,
    })).filter((cell) => cell.text.trim());
    return rowUnit(cells, { file, line: number }, { part: index === 0 ? null : `r${number}`, group: "rows", scope: file });
  });
  return {
    units,
    capped,
    partCount: units.filter((unit) => unit.part && unit.text).length,
    partSpot: (part) => ({ file, line: Number(part.slice(1)) }),
    without: async (parts) => rows.reduce((out, row, index) => (parts.has(`r${index + 1}`) ? out : out + text.slice(row.start, row.end)), "")
      + text.slice(rows.at(-1)?.end ?? 0),
  };
}

const cellText = (cell: CellObject | undefined): string => {
  if (!cell || cell.v === undefined || cell.v === null) return "";
  // A long whole number (a card or account number) shows as 4.11111E+15; its digits are what matter here.
  if (typeof cell.v === "number" && Number.isInteger(cell.v) && Math.abs(cell.v) >= 1e11) return String(cell.v);
  return cell.w ?? String(cell.v);
};

/** A workbook, a row at a time. A sheet can be taken out of an .xlsx, as long as another stays. */
export function workbookSource(bytes: Uint8Array, file: string, limits: ReadLimits, options: { removable: boolean }): Source {
  const book = read(bytes, { type: "buffer", sheetRows: MAX_SHEET_ROWS, cellText: true, cellHTML: false, cellFormula: false });
  const units: TextUnit[] = [];
  let capped = false;
  let chars = 0;
  for (const [sheetIndex, name] of book.SheetNames.entries()) {
    const sheet = book.Sheets[name];
    if (!sheet?.["!ref"]) continue;
    if (sheet["!fullref"] && sheet["!fullref"] !== sheet["!ref"]) capped = true;
    const range = utils.decode_range(sheet["!ref"]);
    let header: string[] | undefined;
    for (let row = range.s.r; row <= range.e.r; row += 1) {
      if (chars > limits.maxChars || Date.now() > limits.deadline) return finish(true);
      const cells: Array<{ text: string; cell: string }> = [];
      const texts: string[] = [];
      for (let column = range.s.c; column <= range.e.c; column += 1) {
        const address = `${columnName(column)}${row + 1}`;
        const value = cellText(sheet[address] as CellObject | undefined).trim();
        texts[column] = value;
        if (value) cells.push({ text: header ? withHeader(header[column], value) : value, cell: address });
      }
      if (!cells.length) continue;
      chars += cells.reduce((sum, cell) => sum + cell.text.length, 0);
      units.push(rowUnit(cells, { file, sheet: name }, { part: options.removable ? `s${sheetIndex}` : null, group: `sheet:${sheetIndex}`, scope: `${file}#${sheetIndex}` }));
      header ??= texts;
    }
  }
  return finish(capped);

  function finish(wasCapped: boolean): Source {
    return {
      units,
      capped: wasCapped,
      partCount: book.SheetNames.length,
      partSpot: (part) => ({ file, sheet: book.SheetNames[Number(part.slice(1))] }),
      ...(options.removable ? { without: async (parts: ReadonlySet<string>) => workbookWithout(bytes, parts) } : {}),
    };
  }
}

/** The workbook written again without the sheets, their defined names and their strings. */
function workbookWithout(bytes: Uint8Array, parts: ReadonlySet<string>): Buffer {
  const book: WorkBook = read(bytes, { type: "buffer", cellStyles: true, cellFormula: true, cellDates: true });
  const removed = book.SheetNames.map((name, index) => ({ name, index })).filter((sheet) => parts.has(`s${sheet.index}`));
  const gone = new Set(removed.map((sheet) => sheet.name));
  const kept = book.SheetNames.map((name, index) => ({ name, index })).filter((sheet) => !gone.has(sheet.name));
  for (const name of gone) delete book.Sheets[name];
  book.SheetNames = kept.map((sheet) => sheet.name);
  // The document properties keep their own list of sheet names, which would name the sheet that was taken out.
  if (book.Props) Object.assign(book.Props, { SheetNames: [...book.SheetNames], Worksheets: book.SheetNames.length });
  if (book.Workbook?.Sheets) book.Workbook.Sheets = book.Workbook.Sheets.filter((_, index) => !removed.some((sheet) => sheet.index === index));
  if (book.Workbook?.Names) {
    const named = (ref: string | undefined) => [...gone].some((name) => ref?.includes(`'${name.replace(/'/g, "''")}'!`) || ref?.includes(`${name}!`));
    book.Workbook.Names = book.Workbook.Names
      .filter((entry) => !named(entry.Ref) && !(entry.Sheet !== undefined && removed.some((sheet) => sheet.index === entry.Sheet)))
      .map((entry) => (entry.Sheet === undefined ? entry : { ...entry, Sheet: kept.findIndex((sheet) => sheet.index === entry.Sheet) }));
  }
  return write(book, { type: "buffer", bookType: "xlsx", compression: true }) as Buffer;
}
