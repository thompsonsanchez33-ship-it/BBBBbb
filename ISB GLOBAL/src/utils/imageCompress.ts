const SUPPORTED_IMAGE_MIME = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/pjpeg',
  'image/webp',
  'image/gif',
  'image/bmp',
]);

export async function compressImageToDataUrl(
  file: File,
  maxDimension = 1024,
  maxDataUrlChars = 360_000
): Promise<string> {
  const mime = (file.type || '').toLowerCase();
  const hasSupportedExt = /\.(png|jpe?g|webp|gif|bmp)$/i.test(file.name || '');

  if (mime ? !SUPPORTED_IMAGE_MIME.has(mime) : !hasSupportedExt) {
    throw new Error('Please upload a PNG, JPEG, or WebP image.');
  }
  if (file.size > 15_000_000) {
    throw new Error('Image file must be smaller than 15MB.');
  }

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read the selected image file.'));
    reader.readAsDataURL(file);
  });

  const isStandardFastMime =
    rawDataUrl.startsWith('data:image/png;base64,') ||
    rawDataUrl.startsWith('data:image/jpeg;base64,') ||
    rawDataUrl.startsWith('data:image/webp;base64,');

  if (isStandardFastMime && rawDataUrl.length <= maxDataUrlChars) {
    return rawDataUrl;
  }

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Could not decode the selected image.'));
    image.src = rawDataUrl;
  });

  let width = img.naturalWidth || img.width || maxDimension;
  let height = img.naturalHeight || img.height || maxDimension;

  if (width > maxDimension || height > maxDimension) {
    const ratio = Math.min(maxDimension / width, maxDimension / height);
    width = Math.max(1, Math.round(width * ratio));
    height = Math.max(1, Math.round(height * ratio));
  }

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return rawDataUrl;
  }

  canvas.width = width;
  canvas.height = height;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);

  const qualities = [0.8, 0.68, 0.55, 0.42];
  for (const q of qualities) {
    const compressed = canvas.toDataURL('image/jpeg', q);
    if (compressed.length <= maxDataUrlChars) {
      return compressed;
    }
  }

  // Fallback scale-down if image is unusually dense
  for (const scale of [0.65, 0.42]) {
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const compressed = canvas.toDataURL('image/jpeg', 0.55);
    if (compressed.length <= maxDataUrlChars) {
      return compressed;
    }
  }

  return canvas.toDataURL('image/jpeg', 0.45);
}
