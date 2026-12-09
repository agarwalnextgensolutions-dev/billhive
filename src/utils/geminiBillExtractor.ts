import { PurchaseBill, PurchaseLineItem, UnitTotal } from '../types';

export const GEMINI_INVOICE_SYSTEM_PROMPT = `You are an expert Indian GST invoice and purchase-document data extractor.
Extract structured records from each invoice/page provided. Note that documents may be printed tax invoices, e-Invoices with QR/IRN, or low-contrast/handwritten scans, and may include dates from August or September.

Rules:
1. Return one invoice object per distinct invoice/page in the document.
2. Map values accurately to the requested schema; use null when a value is genuinely absent or illegible rather than guessing.
3. For intra-state West Bengal bills, populate cgst_rate/cgst_amount and sgst_rate/sgst_amount (often 9% each) and set igst_rate/igst_amount to null unless IGST is explicitly charged.
4. Keep goods items in order_details (description, hsn_sac_code, quantity, unit, rate, amount).
5. Normalize numbers by removing commas (e.g., 1,13,360.00 -> 113360.0). Preserve exact strings for invoice_number, gstin, state_code, and dates as printed.
6. Compute total_nos (sum of item quantities where quantity is present) and unit_totals (grouped by normalized unit such as KGS or nos).`;

export const EXTRACTION_RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    invoices: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          seller_name: { type: 'STRING' },
          seller_address: { type: 'STRING' },
          seller_gstin: { type: 'STRING' },
          seller_state_name: { type: 'STRING' },
          seller_state_code: { type: 'STRING' },

          buyer_name: { type: 'STRING' },
          buyer_address: { type: 'STRING' },
          buyer_gstin: { type: 'STRING' },
          buyer_state_name: { type: 'STRING' },
          buyer_state_code: { type: 'STRING' },

          consignee_name: { type: 'STRING' },
          consignee_address: { type: 'STRING' },
          consignee_gstin: { type: 'STRING' },
          consignee_state_name: { type: 'STRING' },
          consignee_state_code: { type: 'STRING' },

          invoice_number: { type: 'STRING' },
          date_of_purchase: { type: 'STRING' },
          taxable_value: { type: 'NUMBER' },
          cgst_rate: { type: 'NUMBER' },
          cgst_amount: { type: 'NUMBER' },
          sgst_rate: { type: 'NUMBER' },
          sgst_amount: { type: 'NUMBER' },
          igst_rate: { type: 'NUMBER' },
          igst_amount: { type: 'NUMBER' },
          total_amount: { type: 'NUMBER' },
          total_nos: { type: 'NUMBER' },
          unit_totals: {
            type: 'ARRAY',
            items: {
              type: 'OBJECT',
              properties: {
                unit: { type: 'STRING' },
                total: { type: 'NUMBER' },
              },
              required: ['unit', 'total'],
            },
          },
          order_details: {
            type: 'ARRAY',
            items: {
              type: 'OBJECT',
              properties: {
                description: { type: 'STRING' },
                hsn_sac_code: { type: 'STRING' },
                quantity: { type: 'NUMBER' },
                unit: { type: 'STRING' },
                rate: { type: 'NUMBER' },
                amount: { type: 'NUMBER' },
              },
            },
          },
        },
      },
    },
  },
  required: ['invoices'],
};

export function normalizeUnit(unit?: string | null): string | null {
  if (!unit) return null;
  const cleaned = unit.trim().toLowerCase().replace(/\./g, '');
  const mapping: Record<string, string> = {
    kgs: 'KGS',
    kg: 'KGS',
    no: 'nos',
    nos: 'nos',
    pcs: 'PCS',
    pc: 'PCS',
  };
  return mapping[cleaned] || unit.trim();
}

export function recomputeTotals(record: Partial<PurchaseBill>): Partial<PurchaseBill> {
  const byUnit: Record<string, number> = {};
  let qtySum = 0;
  let hasQty = false;

  (record.order_details || []).forEach((item) => {
    if (item.quantity !== undefined && item.quantity !== null && !isNaN(Number(item.quantity))) {
      const q = Number(item.quantity);
      hasQty = true;
      qtySum += q;
      const normU = normalizeUnit(item.unit) || 'UNSPECIFIED';
      byUnit[normU] = (byUnit[normU] || 0) + q;
    }
  });

  if (hasQty) {
    record.total_nos = Math.round(qtySum * 10000) / 10000;
    record.unit_totals = Object.entries(byUnit).map(([u, t]) => ({
      unit: u,
      total: Math.round(t * 10000) / 10000,
    }));
  }
  return record;
}

export interface ExtractedBillData extends Partial<PurchaseBill> {
  _rawIndex?: number;
}

/**
 * Fast, verified candidate models ordered for speed and reliability.
 * Note: gemini-2.5-flash / 2.5-pro return 404 on this key, and heavy thinking models add 20-40s latency.
 */
const FAST_FALLBACK_MODELS = [
  'gemini-3.5-flash-lite',
  'gemini-3.1-flash-lite',
  'gemini-3.8-flash',
  'gemini-3.5-flash',
];

function buildGenerationConfig(model: string) {
  const config: Record<string, any> = {
    response_mime_type: 'application/json',
    response_schema: EXTRACTION_RESPONSE_SCHEMA,
    temperature: 0.1,
  };

  // Non-lite 3.x flash models think by default; use LOW thinking level to avoid 30s+ delays
  if (!model.includes('lite') && (model.includes('3.') || model.includes('flash-latest'))) {
    config.thinkingConfig = { thinkingLevel: 'LOW' };
  }

  return config;
}

export async function extractBillsFromDocument(
  fileBase64: string,
  mimeType: string,
  apiKeyOverride?: string,
  modelOverride?: string
): Promise<ExtractedBillData[]> {
  // Strip data: prefix if present
  const base64Data = fileBase64.includes(',') ? fileBase64.split(',')[1] : fileBase64;

  const env = ((import.meta as any).env || {}) as Record<string, string | undefined>;
  const apiKey =
    apiKeyOverride ||
    env.VITE_GEMINI_API_KEY ||
    env.GEMINI_API_KEY ||
    (typeof localStorage !== 'undefined' ? localStorage.getItem('billhive_gemini_api_key') || '' : '');

  if (!apiKey) {
    throw new Error(
      'Gemini API key is not configured. Add VITE_GEMINI_API_KEY to your environment (or Vercel Project Settings -> Environment Variables).'
    );
  }

  const envOrOverride =
    modelOverride ||
    env.VITE_GEMINI_MODEL ||
    'gemini-3.5-flash-lite';

  // Build compact candidate list without wasting a pre-flight ListModels roundtrip
  const candidateList: string[] = [];
  if (envOrOverride && !envOrOverride.startsWith('gemini-2.5')) {
    candidateList.push(envOrOverride);
  }
  for (const m of FAST_FALLBACK_MODELS) {
    if (!candidateList.includes(m)) candidateList.push(m);
  }

  let lastError: any = null;

  const requestPayloadBase = {
    system_instruction: {
      parts: [{ text: GEMINI_INVOICE_SYSTEM_PROMPT }],
    },
    contents: [
      {
        parts: [
          {
            inline_data: {
              mime_type: mimeType,
              data: base64Data,
            },
          },
          {
            text: 'Extract all invoices from this document according to the schema and rules.',
          },
        ],
      },
    ],
  };

  for (const model of candidateList) {
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 30000);

    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;

      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        body: JSON.stringify({
          ...requestPayloadBase,
          generationConfig: buildGenerationConfig(model),
        }),
        signal: controller.signal,
      });

      if (!response.ok) {
        const errText = await response.text();
        // Try next fast fallback on transient 503/429/404
        if (
          response.status === 404 ||
          response.status === 503 ||
          response.status === 429 ||
          errText.includes('NOT_FOUND') ||
          errText.includes('UNAVAILABLE')
        ) {
          console.warn(`[BillHive] Model ${model} unavailable (${response.status}), trying next fast model...`);
          lastError = new Error(`Model ${model} error (${response.status}): ${errText}`);
          continue;
        }
        throw new Error(`Gemini API Error (${response.status}): ${errText}`);
      }

      const resData = await response.json();
      const rawText =
        resData.candidates?.[0]?.content?.parts?.[0]?.text ||
        resData.candidates?.[0]?.output ||
        '{}';

      let parsed: { invoices?: any[] };
      try {
        parsed = JSON.parse(rawText);
      } catch {
        throw new Error('Failed to parse Gemini output as JSON: ' + rawText);
      }

      const rawInvoices = Array.isArray(parsed.invoices) ? parsed.invoices : [];
      if (rawInvoices.length === 0) {
        throw new Error('No invoice data could be detected in the document. Please verify the document or use Manual Entry.');
      }

      // Map and recompute totals for each extracted invoice
      const processed: ExtractedBillData[] = rawInvoices.map((inv: any, idx: number) => {
        const orderDetails: PurchaseLineItem[] = (inv.order_details || []).map((item: any, iIdx: number) => ({
          id: `item-${Date.now()}-${idx}-${iIdx}`,
          description: item.description || '',
          hsn_sac_code: item.hsn_sac_code || '',
          quantity: item.quantity !== null && item.quantity !== undefined ? Number(item.quantity) : undefined,
          unit: item.unit ? normalizeUnit(item.unit) || item.unit : '',
          rate: item.rate !== null && item.rate !== undefined ? Number(item.rate) : undefined,
          amount: item.amount !== null && item.amount !== undefined ? Number(item.amount) : undefined,
        }));

        const billRecord: Partial<PurchaseBill> = {
          seller_name: inv.seller_name || '',
          seller_address: inv.seller_address || '',
          seller_gstin: (inv.seller_gstin || '').trim().toUpperCase(),
          seller_state_name: inv.seller_state_name || '',
          seller_state_code: inv.seller_state_code || '',

          buyer_name: inv.buyer_name || '',
          buyer_address: inv.buyer_address || '',
          buyer_gstin: (inv.buyer_gstin || '').trim().toUpperCase(),
          buyer_state_name: inv.buyer_state_name || '',
          buyer_state_code: inv.buyer_state_code || '',

          consignee_name: inv.consignee_name || '',
          consignee_address: inv.consignee_address || '',
          consignee_gstin: (inv.consignee_gstin || '').trim().toUpperCase(),
          consignee_state_name: inv.consignee_state_name || '',
          consignee_state_code: inv.consignee_state_code || '',

          invoice_number: inv.invoice_number || '',
          date_of_purchase: inv.date_of_purchase || '',
          taxable_value: inv.taxable_value !== null && inv.taxable_value !== undefined ? Number(inv.taxable_value) : undefined,
          cgst_rate: inv.cgst_rate !== null && inv.cgst_rate !== undefined ? Number(inv.cgst_rate) : undefined,
          cgst_amount: inv.cgst_amount !== null && inv.cgst_amount !== undefined ? Number(inv.cgst_amount) : undefined,
          sgst_rate: inv.sgst_rate !== null && inv.sgst_rate !== undefined ? Number(inv.sgst_rate) : undefined,
          sgst_amount: inv.sgst_amount !== null && inv.sgst_amount !== undefined ? Number(inv.sgst_amount) : undefined,
          igst_rate: inv.igst_rate !== null && inv.igst_rate !== undefined ? Number(inv.igst_rate) : undefined,
          igst_amount: inv.igst_amount !== null && inv.igst_amount !== undefined ? Number(inv.igst_amount) : undefined,
          total_amount: inv.total_amount !== null && inv.total_amount !== undefined ? Number(inv.total_amount) : undefined,
          total_nos: inv.total_nos !== null && inv.total_nos !== undefined ? Number(inv.total_nos) : undefined,
          unit_totals: inv.unit_totals || [],
          order_details: orderDetails,
          payment_status: 'Pending',
        };

        const recomputed = recomputeTotals(billRecord);
        return {
          ...recomputed,
          _rawIndex: idx,
        };
      });

      return processed;
    } catch (err: any) {
      lastError = err.name === 'AbortError'
        ? new Error(`Request timed out for model ${model}`)
        : err;
      console.warn(`[BillHive] Extraction with ${model} failed:`, lastError.message);
    } finally {
      window.clearTimeout(timeoutId);
    }
  }

  throw lastError || new Error('All Gemini extraction attempts failed.');
}
