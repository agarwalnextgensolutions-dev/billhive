export interface InvoicePdfServeParams {
  id: string;
  download?: boolean;
  supabaseUrl: string;
  supabaseKey: string;
}

export async function fetchInvoicePdfBinary({
  id,
  supabaseUrl,
  supabaseKey,
}: InvoicePdfServeParams): Promise<{ buffer: Buffer; filename: string }> {
  if (!id || !/^[0-9a-fA-F-]{8,}$/.test(id)) {
    throw new Error('Invalid invoice ID.');
  }
  if (!supabaseUrl || !supabaseKey) {
    throw new Error('Supabase credentials are not configured on the server.');
  }

  const endpoint = `${supabaseUrl.replace(/\/$/, '')}/rest/v1/invoices?id=eq.${encodeURIComponent(
    id
  )}&select=invoice_number,customer_name,pdf_data`;

  const response = await fetch(endpoint, {
    headers: {
      apikey: supabaseKey,
      Authorization: `Bearer ${supabaseKey}`,
      Accept: 'application/json',
    },
  });

  if (!response.ok) {
    throw new Error(`Failed to load invoice from database (${response.status}).`);
  }

  const rows: any[] = await response.json();
  const row = Array.isArray(rows) ? rows[0] : null;
  if (!row) {
    throw new Error('Invoice not found.');
  }
  if (!row.pdf_data) {
    throw new Error('PDF has not been compiled for this invoice yet.');
  }

  const rawData: string = String(row.pdf_data);
  const base64Part = rawData.includes(',') ? rawData.split(',')[1] : rawData;
  const buffer = Buffer.from(base64Part, 'base64');

  const safeInv = String(row.invoice_number || id).replace(/[^a-zA-Z0-9_-]+/g, '_');
  const safeCust = String(row.customer_name || 'Invoice').replace(/[^a-zA-Z0-9_-]+/g, '_');

  return {
    buffer,
    filename: `${safeInv}_${safeCust}.pdf`,
  };
}

export default async function handler(req: any, res: any) {
  if (req.method !== 'GET') {
    res.status(405).json({ error: 'Method Not Allowed' });
    return;
  }

  try {
    const reqUrl = new URL(req.url || '/', 'http://localhost');
    const id = (req.query?.id as string) || reqUrl.searchParams.get('id') || '';
    const download =
      req.query?.download === '1' || reqUrl.searchParams.get('download') === '1';

    const supabaseUrl =
      process.env.SUPABASE_URL ||
      process.env.VITE_SUPABASE_URL ||
      '';
    const supabaseKey =
      process.env.SUPABASE_ANON_KEY ||
      process.env.VITE_SUPABASE_ANON_KEY ||
      '';

    const { buffer, filename } = await fetchInvoicePdfBinary({
      id,
      download,
      supabaseUrl,
      supabaseKey,
    });

    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `${download ? 'attachment' : 'inline'}; filename="${filename}"`
    );
    res.setHeader('Cache-Control', 'no-store');
    res.end(buffer);
  } catch (err: any) {
    res.statusCode = err?.message === 'Invoice not found.' ? 404 : 400;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ error: err?.message || 'Could not serve invoice PDF.' }));
  }
}
