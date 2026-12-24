import { Customer, InformalInvoice } from '../types';
import { convertNumberToRupeesInWords, loadHtml2Pdf } from './pdfHelper';

/**
 * Generates a clean, simple 1-page non-GST Cash Memo / Estimate PDF for Informal Sell Invoices
 * using isolated styles and (0, 0) capture coordinates so mobile & desktop output match cleanly.
 */
export async function generateInformalInvoicePdfBase64(
  invoice: InformalInvoice,
  company: any,
  customer: Customer | undefined
): Promise<string> {
  const html2pdf = await loadHtml2Pdf();

  const issuerName = company?.legal_name || company?.trade_name || 'Seller';
  const primaryAddr = company?.addresses?.[0];
  const issuerAddr = primaryAddr
    ? `${primaryAddr.line1 || ''}, ${primaryAddr.city || ''} - ${primaryAddr.pincode || ''}`
    : '';
  const issuerPhone = company?.company_phone || company?.phone || '';
  const issuerEmail = company?.company_email || '';

  const custAddrObj = customer?.addresses?.find((a: any) => a.isPrimary) || customer?.addresses?.[0];
  const custAddr =
    invoice.customerAddress ||
    (custAddrObj ? `${custAddrObj.line1}, ${custAddrObj.city} - ${custAddrObj.pincode}` : customer?.address || '');

  const totalAmountVal = (invoice.items || []).reduce(
    (sum, item) => sum + Number(item.quantity || 0) * Number(item.rate || 0),
    0
  );
  const amountInWords = convertNumberToRupeesInWords(totalAmountVal);

  const itemsRowsHtml = (invoice.items || [])
    .map((item, idx) => {
      const qty = Number(item.quantity || 0);
      const rate = Number(item.rate || 0);
      const rowAmt = qty * rate;
      return `
        <tr>
          <td style="border-right: 1px solid #cbd5e1; border-bottom: 1px solid #cbd5e1; padding: 7px 8px; text-align: center; font-family: monospace; color: #64748b;">${idx + 1}</td>
          <td style="border-right: 1px solid #cbd5e1; border-bottom: 1px solid #cbd5e1; padding: 7px 8px; font-weight: 600; color: #0f172a;">${item.name}</td>
          <td style="border-right: 1px solid #cbd5e1; border-bottom: 1px solid #cbd5e1; padding: 7px 8px; text-align: right; font-family: monospace; color: #0f172a;">${qty.toFixed(2)}</td>
          <td style="border-right: 1px solid #cbd5e1; border-bottom: 1px solid #cbd5e1; padding: 7px 8px; text-align: center; color: #64748b;">${item.unit || '-'}</td>
          <td style="border-right: 1px solid #cbd5e1; border-bottom: 1px solid #cbd5e1; padding: 7px 8px; text-align: right; font-family: monospace; color: #334155;">${rate.toFixed(2)}</td>
          <td style="border-bottom: 1px solid #cbd5e1; padding: 7px 8px; text-align: right; font-family: monospace; font-weight: 700; color: #0f172a;">${rowAmt.toFixed(2)}</td>
        </tr>
      `;
    })
    .join('');

  const pageHtml = `
    <div class="inf-invoice-container inf-invoice-root">
      <div class="inf-invoice-box">
        <div>
          <div style="text-align: center; border-bottom: 1px solid #cbd5e1; padding: 7px 0; font-size: 10px; font-weight: 700; letter-spacing: 2px; color: #4f46e5; text-transform: uppercase; background: #eef2ff;">
            Invoice / Estimate Memo
          </div>

          <div style="padding: 14px 16px; border-bottom: 1px solid #cbd5e1; text-align: center;">
            <div style="font-size: 18px; font-weight: 800; color: #0f172a; text-transform: uppercase;">${issuerName}</div>
            ${issuerAddr ? `<div style="font-size: 10.5px; color: #64748b; margin-top: 3px;">${issuerAddr}</div>` : ''}
            ${
              issuerPhone || issuerEmail
                ? `<div style="font-size: 10px; color: #475569; margin-top: 3px;">${
                    issuerPhone ? `Phone: ${issuerPhone}` : ''
                  }${issuerPhone && issuerEmail ? '  •  ' : ''}${issuerEmail ? `Email: ${issuerEmail}` : ''}</div>`
                : ''
            }
          </div>

          <div style="display: flex; border-bottom: 1px solid #cbd5e1; font-size: 11px;">
            <div style="width: 58%; border-right: 1px solid #cbd5e1; padding: 10px 14px;">
              <div style="font-size: 9px; font-weight: 700; text-transform: uppercase; color: #64748b; letter-spacing: 0.8px; margin-bottom: 4px;">Billed To</div>
              <div style="font-size: 13px; font-weight: 700; color: #0f172a;">${invoice.customerName}</div>
              ${custAddr ? `<div style="color: #475569; margin-top: 3px; line-height: 1.4;">${custAddr}</div>` : ''}
            </div>
            <div style="width: 42%; padding: 10px 14px; font-size: 11px;">
              <div style="display: flex; justify-content: space-between; margin-bottom: 4px;">
                <span style="color: #64748b; font-weight: 600;">Invoice No:</span>
                <span style="font-family: monospace; font-weight: 700; color: #0f172a;">${invoice.invoiceNumber}</span>
              </div>
              <div style="display: flex; justify-content: space-between; margin-bottom: 4px;">
                <span style="color: #64748b; font-weight: 600;">Date:</span>
                <span style="font-family: monospace; font-weight: 600; color: #0f172a;">${invoice.date}</span>
              </div>
              ${
                invoice.dueDate
                  ? `<div style="display: flex; justify-content: space-between;">
                      <span style="color: #64748b; font-weight: 600;">Due Date:</span>
                      <span style="font-family: monospace; font-weight: 600; color: #0f172a;">${invoice.dueDate}</span>
                    </div>`
                  : ''
              }
            </div>
          </div>

          <table style="width: 100%; border-collapse: collapse; table-layout: fixed; font-size: 11px;">
            <thead>
              <tr style="background: #f8fafc; border-bottom: 1px solid #cbd5e1; color: #475569; font-size: 9.5px; text-transform: uppercase;">
                <th style="width: 8%; padding: 7px 6px; border-right: 1px solid #cbd5e1;">Sl.No</th>
                <th style="width: 44%; padding: 7px 8px; border-right: 1px solid #cbd5e1; text-align: left;">Description of Item</th>
                <th style="width: 12%; padding: 7px 8px; border-right: 1px solid #cbd5e1; text-align: right;">Qty</th>
                <th style="width: 10%; padding: 7px 6px; border-right: 1px solid #cbd5e1; text-align: center;">Unit</th>
                <th style="width: 12%; padding: 7px 8px; border-right: 1px solid #cbd5e1; text-align: right;">Rate</th>
                <th style="width: 14%; padding: 7px 8px; text-align: right;">Amount</th>
              </tr>
            </thead>
            <tbody>
              ${itemsRowsHtml}
            </tbody>
          </table>
        </div>

        <div>
          <div style="display: flex; border-top: 1px solid #cbd5e1; border-bottom: 1px solid #cbd5e1;">
            <div style="width: 62%; border-right: 1px solid #cbd5e1; padding: 10px 14px;">
              <div style="font-size: 9px; font-weight: 700; text-transform: uppercase; color: #64748b; letter-spacing: 0.8px;">Amount in Words</div>
              <div style="font-size: 11.5px; font-weight: 700; color: #0f172a; margin-top: 3px;">${amountInWords}</div>
              ${
                invoice.notes
                  ? `<div style="margin-top: 8px; padding-top: 6px; border-top: 1px dashed #e2e8f0; font-size: 10px; color: #475569;"><strong>Notes:</strong> ${invoice.notes}</div>`
                  : ''
              }
            </div>
            <div style="width: 38%; padding: 12px 14px; display: flex; flex-direction: column; justify-content: center; background: #f8fafc;">
              <div style="display: flex; justify-content: space-between; align-items: center;">
                <span style="font-size: 12px; font-weight: 800; color: #0f172a;">Total Amount:</span>
                <span style="font-family: monospace; font-size: 15px; font-weight: 800; color: #4f46e5;">₹${totalAmountVal.toFixed(2)}</span>
              </div>
            </div>
          </div>

          <div style="display: flex; justify-content: space-between; align-items: flex-end; padding: 14px 16px; min-height: 76px; font-size: 10px; color: #64748b;">
            <div>Receiver's Signature</div>
            <div style="text-align: right;">
              <div style="font-weight: 700; color: #0f172a; text-transform: uppercase;">For ${issuerName}</div>
              <div style="margin-top: 24px; border-top: 1px dashed #cbd5e1; padding-top: 3px;">Authorized Signatory</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  `;

  const isolatedCss = `
    .inf-invoice-root, .inf-invoice-root *,
    .inf-invoice-container, .inf-invoice-container * {
      box-sizing: border-box;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
    }
    .inf-invoice-container {
      width: 790px;
      min-height: 1112px;
      padding: 18px;
      background-color: #ffffff;
      color: #0f172a;
      margin: 0;
    }
    .inf-invoice-box {
      width: 100%;
      border: 1px solid #cbd5e1;
      min-height: 1076px;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      background-color: #ffffff;
    }
  `;

  const styleEl = document.createElement('style');
  styleEl.setAttribute('data-billhive-pdf', 'true');
  styleEl.textContent = isolatedCss;
  document.head.appendChild(styleEl);

  const renderDiv = document.createElement('div');
  renderDiv.className = 'inf-invoice-root';
  renderDiv.style.position = 'fixed';
  renderDiv.style.left = '-12000px';
  renderDiv.style.top = '0';
  renderDiv.style.width = '790px';
  renderDiv.style.background = '#ffffff';
  renderDiv.style.zIndex = '-1';
  renderDiv.style.pointerEvents = 'none';
  renderDiv.innerHTML = pageHtml;
  document.body.appendChild(renderDiv);

  const cleanup = () => {
    if (document.body.contains(renderDiv)) document.body.removeChild(renderDiv);
    if (document.head.contains(styleEl)) document.head.removeChild(styleEl);
  };

  try {
    const isMobileViewport = typeof window !== 'undefined' && window.innerWidth < 640;
    const scale = isMobileViewport ? 1.5 : 2;
    const pageEl = renderDiv.querySelector('.inf-invoice-container') as HTMLElement;

    const baseOpt = {
      margin: 0,
      filename: `${invoice.invoiceNumber}_${invoice.customerName}.pdf`,
      image: { type: 'jpeg', quality: 0.94 },
      html2canvas: {
        scale,
        useCORS: true,
        backgroundColor: '#ffffff',
        windowWidth: 794,
        width: 790,
        x: 0,
        y: 0,
        scrollX: 0,
        scrollY: 0,
        onclone: (clonedDoc: Document) => {
          clonedDoc.querySelectorAll('style, link[rel="stylesheet"]').forEach((node) => {
            if (!node.hasAttribute('data-billhive-pdf')) node.parentNode?.removeChild(node);
          });
          if (clonedDoc.documentElement) {
            clonedDoc.documentElement.style.margin = '0';
            clonedDoc.documentElement.style.padding = '0';
          }
          if (clonedDoc.body) {
            clonedDoc.body.style.margin = '0';
            clonedDoc.body.style.padding = '0';
            clonedDoc.body.style.background = '#ffffff';
          }
          const overlay = clonedDoc.querySelector('.html2pdf__overlay') as HTMLElement | null;
          if (overlay) {
            overlay.style.left = '0px';
            overlay.style.right = 'auto';
            overlay.style.top = '0px';
            overlay.style.width = '794px';
            overlay.style.margin = '0px';
          }
          const container = clonedDoc.querySelector('.html2pdf__container') as HTMLElement | null;
          if (container) {
            container.style.left = '0px';
            container.style.right = 'auto';
            container.style.top = '0px';
            container.style.margin = '0px';
          }
        },
      },
      jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' },
    };

    const worker = html2pdf().set(baseOpt).from(pageEl);
    const pdfInstance = await worker.toPdf().get('pdf');
    const canvas: HTMLCanvasElement = await html2pdf().set(baseOpt).from(pageEl).toCanvas().get('canvas');
    const pageW = pdfInstance.internal.pageSize.getWidth();
    const pageH = pdfInstance.internal.pageSize.getHeight();
    // Reset to clean single scaled page so long item lists never split awkwardly
    while (pdfInstance.getNumberOfPages() > 1) {
      pdfInstance.deletePage(pdfInstance.getNumberOfPages());
    }
    pdfInstance.setPage(1);
    pdfInstance.setFillColor(255, 255, 255);
    pdfInstance.rect(0, 0, pageW, pageH, 'F');
    const ratio = Math.min(pageW / canvas.width, pageH / canvas.height);
    const drawW = canvas.width * ratio;
    const drawH = canvas.height * ratio;
    const xOffset = Math.max(0, (pageW - drawW) / 2);
    pdfInstance.addImage(canvas.toDataURL('image/jpeg', 0.94), 'JPEG', xOffset, 0, drawW, drawH);
    const dataUri: string = pdfInstance.output('datauristring');
    cleanup();
    return dataUri;
  } catch (err) {
    cleanup();
    throw err;
  }
}
