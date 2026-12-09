export const config = {
  maxDuration: 60,
};

const GEMINI_INVOICE_SYSTEM_PROMPT = `You are an expert Indian GST invoice and purchase-document data extractor.
Extract structured records from each invoice/page provided. Note that documents may be printed tax invoices, e-Invoices with QR/IRN, or low-contrast/handwritten scans, and may include dates from August or September.

Rules:
1. Return one invoice object per distinct invoice/page in the document.
2. Map values accurately to the requested schema; use null when a value is genuinely absent or illegible rather than guessing.
3. For intra-state West Bengal bills, populate cgst_rate/cgst_amount and sgst_rate/sgst_amount (often 9% each) and set igst_rate/igst_amount to null unless IGST is explicitly charged.
4. Keep goods items in order_details (description, hsn_sac_code, quantity, unit, rate, amount).
5. Normalize numbers by removing commas (e.g., 1,13,360.00 -> 113360.0). Preserve exact strings for invoice_number, gstin, state_code, and dates as printed.
6. Compute total_nos (sum of item quantities where quantity is present) and unit_totals (grouped by normalized unit such as KGS or nos).`;

const EXTRACTION_RESPONSE_SCHEMA = {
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

const FAST_FALLBACK_MODELS = [
  'gemini-3.5-flash-lite',
  'gemini-3.1-flash-lite',
  'gemini-3.8-flash',
  'gemini-3.5-flash',
];

function buildGenerationConfig(model: string) {
  const cfg: Record<string, any> = {
    response_mime_type: 'application/json',
    response_schema: EXTRACTION_RESPONSE_SCHEMA,
    temperature: 0.1,
  };

  if (!model.includes('lite') && (model.includes('3.') || model.includes('flash-latest'))) {
    cfg.thinkingConfig = { thinkingLevel: 'LOW' };
  }

  return cfg;
}

export interface ServerExtractParams {
  apiKey: string;
  base64Data: string;
  mimeType: string;
  modelOverride?: string;
  defaultModel?: string;
}

export async function runGeminiExtraction({
  apiKey,
  base64Data,
  mimeType,
  modelOverride,
  defaultModel,
}: ServerExtractParams): Promise<{ invoices: any[]; modelUsed: string }> {
  if (!apiKey) {
    throw new Error(
      'Server GEMINI_API_KEY is not configured. Add GEMINI_API_KEY in Vercel Environment Variables (Sensitive).'
    );
  }
  if (!base64Data || !mimeType) {
    throw new Error('Missing document payload (base64Data or mimeType).');
  }

  const cleanBase64 = base64Data.includes(',') ? base64Data.split(',')[1] : base64Data;
  const preferred = modelOverride || defaultModel || 'gemini-3.5-flash-lite';

  const candidateList: string[] = [];
  if (preferred && !preferred.startsWith('gemini-2.5')) {
    candidateList.push(preferred);
  }
  for (const m of FAST_FALLBACK_MODELS) {
    if (!candidateList.includes(m)) candidateList.push(m);
  }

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
              data: cleanBase64,
            },
          },
          {
            text: 'Extract all invoices from this document according to the schema and rules.',
          },
        ],
      },
    ],
  };

  let lastError: Error | null = null;

  for (const model of candidateList) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 30000);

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
        if (
          response.status === 404 ||
          response.status === 503 ||
          response.status === 429 ||
          errText.includes('NOT_FOUND') ||
          errText.includes('UNAVAILABLE')
        ) {
          lastError = new Error(`Model ${model} error (${response.status}): ${errText}`);
          continue;
        }
        throw new Error(`Gemini API Error (${response.status}): ${errText}`);
      }

      const resData: any = await response.json();
      const rawText =
        resData?.candidates?.[0]?.content?.parts?.[0]?.text ||
        resData?.candidates?.[0]?.output ||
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

      return { invoices: rawInvoices, modelUsed: model };
    } catch (err: any) {
      lastError =
        err?.name === 'AbortError'
          ? new Error(`Request timed out for model ${model}`)
          : err;
    } finally {
      clearTimeout(timeoutId);
    }
  }

  throw lastError || new Error('All Gemini extraction attempts failed.');
}

export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method Not Allowed' });
    return;
  }

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    const apiKey =
      process.env.GEMINI_API_KEY ||
      process.env.VITE_GEMINI_API_KEY ||
      '';
    const defaultModel =
      process.env.GEMINI_MODEL ||
      process.env.VITE_GEMINI_MODEL ||
      'gemini-3.5-flash-lite';

    const result = await runGeminiExtraction({
      apiKey,
      base64Data: body.base64Data,
      mimeType: body.mimeType,
      modelOverride: body.modelOverride,
      defaultModel,
    });

    res.status(200).json(result);
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Bill extraction failed.' });
  }
}
