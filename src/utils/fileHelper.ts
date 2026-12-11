/**
 * Reads a PDF or image File as a Base64 Data URI, compressing oversized raster images
 * client-side (> 800 KB) to keep AI extraction and Supabase uploads fast.
 */
export async function prepareUploadDataUri(
  file: File,
  maxDimension = 1800,
  jpegQuality = 0.85
): Promise<{ dataUri: string; mimeType: string }> {
  const rawDataUri = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = (err) => reject(err);
    reader.readAsDataURL(file);
  });

  if (!file.type.startsWith('image/') || file.size <= 800 * 1024) {
    return { dataUri: rawDataUri, mimeType: file.type };
  }

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = reject;
      image.src = rawDataUri;
    });
    const scale = Math.min(1, maxDimension / Math.max(img.width, img.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(img.width * scale);
    canvas.height = Math.round(img.height * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) return { dataUri: rawDataUri, mimeType: file.type };
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const compressed = canvas.toDataURL('image/jpeg', jpegQuality);
    return { dataUri: compressed, mimeType: 'image/jpeg' };
  } catch {
    return { dataUri: rawDataUri, mimeType: file.type };
  }
}

/**
 * Converts a Base64 Data URI (e.g. data:application/pdf;base64,...) into a Blob
 * for reliable rendering & downloads on mobile browsers (iOS Safari / Android Chrome).
 */
export function dataUriToBlob(dataUri: string): Blob {
  if (!dataUri.startsWith('data:')) {
    const clean = dataUri.replace(/\s/g, '');
    const binary = atob(clean);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new Blob([bytes], { type: 'application/pdf' });
  }
  const commaIdx = dataUri.indexOf(',');
  const header = commaIdx >= 0 ? dataUri.slice(0, commaIdx) : '';
  const mimeMatch = header.match(/data:([^;]+)/i);
  const mimeType = mimeMatch ? mimeMatch[1] : 'application/octet-stream';
  const base64 = (commaIdx >= 0 ? dataUri.slice(commaIdx + 1) : '').replace(/\s/g, '');
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType });
}

export function triggerDownloadFromDataUri(dataUri: string, filename: string): void {
  const isDataUri = dataUri.startsWith('data:');
  const href = isDataUri ? URL.createObjectURL(dataUriToBlob(dataUri)) : dataUri;
  const link = document.createElement('a');
  link.href = href;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  if (isDataUri) {
    window.setTimeout(() => URL.revokeObjectURL(href), 15000);
  }
}

/**
 * Opens a PDF reliably across desktop browsers, iOS Safari, and Android Chrome.
 * Avoids rel="noopener noreferrer" on blob: URLs (which breaks blob navigation in several browsers)
 * and falls back to server URL / file download on mobile WebViews or Android Chrome.
 */
export function openPdfDocument(
  fileData: string,
  filename: string,
  serverPdfUrl?: string
): void {
  const isAndroid = typeof navigator !== 'undefined' && /Android/i.test(navigator.userAgent);
  const isDataUri = fileData.startsWith('data:');
  const href = isDataUri ? URL.createObjectURL(dataUriToBlob(fileData)) : fileData;

  if (isAndroid) {
    if (serverPdfUrl) {
      const win = window.open(serverPdfUrl, '_blank');
      if (win) return;
    }
    triggerDownloadFromDataUri(fileData, filename);
    if (isDataUri) URL.revokeObjectURL(href);
    return;
  }

  const win = window.open(href, '_blank');
  if (!win) {
    // Popup blocked or PWA/WebView where window.open returns null: try same-tab or download
    if (serverPdfUrl) {
      window.location.href = serverPdfUrl;
    } else {
      triggerDownloadFromDataUri(fileData, filename);
    }
  }

  if (isDataUri) {
    window.setTimeout(() => URL.revokeObjectURL(href), 60000);
  }
}

export async function copyTextSafely(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.left = '-9999px';
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}
