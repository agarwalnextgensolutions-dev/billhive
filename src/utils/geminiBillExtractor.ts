import { PurchaseBill, PurchaseLineItem } from '../types';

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

export async function extractBillsFromDocument(
  fileBase64: string,
  mimeType: string,
  _apiKeyOverride?: string,
  modelOverride?: string
): Promise<ExtractedBillData[]> {
  const base64Data = fileBase64.includes(',') ? fileBase64.split(',')[1] : fileBase64;
  const env = ((import.meta as any).env || {}) as Record<string, string | undefined>;
  const requestedModel = modelOverride || env.VITE_GEMINI_MODEL || 'gemini-3.5-flash-lite';

  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), 65000);

  try {
    const response = await fetch('/api/extract-bill', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        base64Data,
        mimeType,
        modelOverride: requestedModel,
      }),
      signal: controller.signal,
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(data?.error || `Server extraction error (${response.status})`);
    }

    const rawInvoices = Array.isArray(data?.invoices) ? data.invoices : [];
    if (rawInvoices.length === 0) {
      throw new Error('No invoice data could be detected in the document. Please verify the document or use Manual Entry.');
    }

    return rawInvoices.map((inv: any, idx: number) => {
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
  } catch (err: any) {
    if (err?.name === 'AbortError') {
      throw new Error('Document extraction timed out. Please try again or use Manual Entry.');
    }
    throw err;
  } finally {
    window.clearTimeout(timeoutId);
  }
}
