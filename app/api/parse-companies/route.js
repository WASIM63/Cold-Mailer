import { NextResponse } from 'next/server';
import * as XLSX from 'xlsx';
import Papa from 'papaparse';

/**
 * POST /api/parse-companies
 * Accepts a JSON/CSV/Excel file upload (multipart form data).
 * Returns an array of company objects.
 * Required fields: company_name, hr_email
 */
export async function POST(req) {
  try {
    const formData = await req.formData();
    const file = formData.get('file');
    if (!file) {
      return NextResponse.json({ ok: false, error: 'No file uploaded' }, { status: 400 });
    }

    const fileName = file.name.toLowerCase();
    const buffer = Buffer.from(await file.arrayBuffer());
    let companies = [];

    if (fileName.endsWith('.json')) {
      try {
        const text = buffer.toString('utf-8');
        const parsed = JSON.parse(text);
        companies = Array.isArray(parsed) ? parsed : [parsed];
      } catch {
        return NextResponse.json({ ok: false, error: 'Invalid JSON file' }, { status: 400 });
      }
    } else if (fileName.endsWith('.csv')) {
      const text = buffer.toString('utf-8');
      const result = Papa.parse(text, { header: true, skipEmptyLines: true });
      if (result.errors.length > 0) {
        return NextResponse.json({ ok: false, error: `CSV parse error: ${result.errors[0].message}` }, { status: 400 });
      }
      companies = result.data;
    } else if (fileName.endsWith('.xlsx') || fileName.endsWith('.xls')) {
      const workbook = XLSX.read(buffer, { type: 'buffer' });
      const sheetName = workbook.SheetNames[0];
      companies = XLSX.utils.sheet_to_json(workbook.Sheets[sheetName]);
    } else {
      return NextResponse.json({ ok: false, error: 'Unsupported file type. Use JSON, CSV, or Excel (.xlsx)' }, { status: 400 });
    }

    // Validate required fields
    const errors = [];
    for (let i = 0; i < companies.length; i++) {
      const c = companies[i];
      if (!c.hr_email) errors.push(`Row ${i + 1}: missing "hr_email"`);
      if (!c.company_name) errors.push(`Row ${i + 1}: missing "company_name"`);
    }

    if (errors.length > 0) {
      return NextResponse.json({
        ok: false,
        error: `Validation errors in uploaded file:\n${errors.slice(0, 5).join('\n')}${errors.length > 5 ? `\n... and ${errors.length - 5} more` : ''}`,
        fields: companies.length > 0 ? Object.keys(companies[0]) : [],
      }, { status: 400 });
    }

    // Return companies with detected fields
    const fields = companies.length > 0 ? Object.keys(companies[0]) : [];
    return NextResponse.json({ ok: true, companies, fields, count: companies.length });
  } catch (err) {
    return NextResponse.json({ ok: false, error: err.message }, { status: 500 });
  }
}
