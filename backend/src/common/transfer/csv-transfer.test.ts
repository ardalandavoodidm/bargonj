import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildSafeCsvBuffer,
  neutralizeCsvCell,
  parseCsvText,
  validateProductImportRow,
  validateQuestionImportRow,
} from './csv-transfer.utils';

test('neutralizes spreadsheet formula injection prefixes', () => {
  assert.equal(neutralizeCsvCell('=SUM(A1:A5)'), "'=SUM(A1:A5)");
  assert.equal(neutralizeCsvCell('+cmd|calc'), "'+cmd|calc");
  assert.equal(neutralizeCsvCell('@IMPORTXML()'), "'@IMPORTXML()");
  assert.equal(neutralizeCsvCell('ماست یونانی'), 'ماست یونانی');
});

test('exports UTF-8 BOM CSV for Persian Excel and round-trips quoted fields', () => {
  const buf = buildSafeCsvBuffer(
    ['nameFa', 'brand', 'summary'],
    [{ nameFa: 'ماست یونانی, پرچرب', brand: 'کاله', summary: 'توضیح "رسمی" محصول' }],
  );
  const text = buf.toString('utf8');
  assert.equal(text.charCodeAt(0), 0xfeff);

  const parsed = parseCsvText(text);
  assert.deepEqual(parsed.headers, ['nameFa', 'brand', 'summary']);
  assert.equal(parsed.rows.length, 1);
  assert.equal(parsed.rows[0].nameFa, 'ماست یونانی, پرچرب');
  assert.equal(parsed.rows[0].summary, 'توضیح "رسمی" محصول');
});

test('validates product and question import rows accurately', () => {
  const catSlugs = new Set(['yogurt', 'cheese']);
  const badProdErrors = validateProductImportRow(
    { nameFa: 'آ', categorySlug: 'unknown', brand: '', summary: 'کم' },
    2,
    catSlugs,
  );
  assert.equal(badProdErrors.length, 4);

  const goodProdErrors = validateProductImportRow(
    { nameFa: 'پنیر لاکتیکی', categorySlug: 'cheese', brand: 'کاله', summary: 'توضیحات کامل محصول' },
    3,
    catSlugs,
  );
  assert.equal(goodProdErrors.length, 0);

  const validProducts = new Set(['KL-101']);
  const badQ = validateQuestionImportRow(
    { productKey: 'BAD-SKU', questionType: 'invalid', difficulty: 'extreme', prompt: 'کم' },
    2,
    validProducts,
  );
  assert.equal(badQ.length, 4);
});
