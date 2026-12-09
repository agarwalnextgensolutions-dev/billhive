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
