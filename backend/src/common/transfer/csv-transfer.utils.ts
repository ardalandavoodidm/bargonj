/**
 * RFC-4180 UTF-8 CSV Parser & Safe Exporter with Formula-Injection Protection.
 * Supports Persian UTF-8 BOM for clean display in Microsoft Excel.
 */

const FORMULA_PREFIX_REGEX = /^[=+\-@\t\r]/;

export function neutralizeCsvCell(value: unknown): string {
  const raw = value === null || value === undefined ? '' : String(value);
  const safe = FORMULA_PREFIX_REGEX.test(raw) ? `'${raw}` : raw;
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function buildSafeCsvBuffer(
  headers: readonly string[],
  rows: ReadonlyArray<Record<string, unknown>>,
): Buffer {
  const lines: string[] = [headers.map((h) => neutralizeCsvCell(h)).join(',')];
  for (const row of rows) {
    lines.push(headers.map((h) => neutralizeCsvCell(row[h])).join(','));
  }
  // Prepend UTF-8 BOM (\uFEFF) so Microsoft Excel renders Persian text correctly.
  return Buffer.from('\uFEFF' + lines.join('\r\n'), 'utf8');
}

export interface ParsedCsvResult {
  headers: string[];
  rows: Record<string, string>[];
}

export function parseCsvText(input: string, maxRows = 1000): ParsedCsvResult {
  const text = input.replace(/^\uFEFF/, '');
  const records: string[][] = [];
  let currentField = '';
  let currentRow: string[] = [];
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          currentField += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        currentField += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      currentRow.push(currentField.trim());
      currentField = '';
    } else if (ch === '\r') {
      // skip CR; LF finishes the row
    } else if (ch === '\n') {
      currentRow.push(currentField.trim());
      if (currentRow.some((cell) => cell.length > 0)) {
        records.push(currentRow);
      }
      currentRow = [];
      currentField = '';
    } else {
      currentField += ch;
    }
  }

  if (currentField.length > 0 || currentRow.length > 0) {
    currentRow.push(currentField.trim());
    if (currentRow.some((cell) => cell.length > 0)) {
      records.push(currentRow);
    }
  }

  if (records.length === 0) {
    return { headers: [], rows: [] };
  }

  const headers = records[0].map((h) => h.trim()).filter((h) => h.length > 0);
  const dataRecords = records.slice(1, maxRows + 1);
  const rows = dataRecords.map((cells) => {
    const row: Record<string, string> = {};
    headers.forEach((header, idx) => {
      row[header] = cells[idx] ?? '';
    });
    return row;
  });

  return { headers, rows };
}

export interface RowValidationError {
  rowNumber: number;
  field: string;
  message: string;
}

export function validateProductImportRow(
  row: Record<string, string>,
  rowNumber: number,
  validCategorySlugs: ReadonlySet<string>,
): RowValidationError[] {
  const errors: RowValidationError[] = [];
  if (!row.nameFa || row.nameFa.trim().length < 2) {
    errors.push({ rowNumber, field: 'nameFa', message: 'نام فارسی محصول باید حداقل ۲ کاراکتر باشد.' });
  }
  if (!row.categorySlug || !validCategorySlugs.has(row.categorySlug.trim())) {
    errors.push({ rowNumber, field: 'categorySlug', message: `دسته‌بندی «${row.categorySlug ?? ''}» معتبر نیست.` });
  }
  if (!row.brand || row.brand.trim().length < 1) {
    errors.push({ rowNumber, field: 'brand', message: 'نام برند الزامی است.' });
  }
  if (!row.summary || row.summary.trim().length < 5) {
    errors.push({ rowNumber, field: 'summary', message: 'توضیحات محصول باید حداقل ۵ کاراکتر باشد.' });
  }
  return errors;
}

export function validateQuestionImportRow(
  row: Record<string, string>,
  rowNumber: number,
  validProductIdsOrSkus: ReadonlySet<string>,
): RowValidationError[] {
  const errors: RowValidationError[] = [];
  if (!row.productKey || !validProductIdsOrSkus.has(row.productKey.trim())) {
    errors.push({ rowNumber, field: 'productKey', message: 'محصول مرجع معتبر نیست.' });
  }
  if (!row.prompt || row.prompt.trim().length < 5) {
    errors.push({ rowNumber, field: 'prompt', message: 'متن سؤال باید حداقل ۵ کاراکتر باشد.' });
  }
  if (!['multiple_choice', 'true_false', 'image_choice', 'scenario', 'ordering'].includes(row.questionType ?? '')) {
    errors.push({ rowNumber, field: 'questionType', message: 'نوع سؤال معتبر نیست.' });
  }
  if (!['easy', 'medium', 'hard'].includes(row.difficulty ?? '')) {
    errors.push({ rowNumber, field: 'difficulty', message: 'سطح دشواری معتبر نیست.' });
  }
  return errors;
}
