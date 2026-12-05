// Client-side check for category (and later breathing) icons, mirroring the
// backend rules in utils/image.ts `processIcon` and ICON_MAX_UPLOAD_BYTES.
// It only saves a round trip: the server re-checks everything, sanitizes SVGs
// and rejects a non-square SVG (its size isn't checked here).
export const ICON_MAX_BYTES = 1024 * 1024;
export const ICON_MIN_PX = 96;
export const ICON_ACCEPT = ".svg,.png,image/svg+xml,image/png";

const isSvg = (f: File) => f.type === "image/svg+xml" || /\.svg$/i.test(f.name);
const isPng = (f: File) => f.type === "image/png" || /\.png$/i.test(f.name);

// Returns an error message, or null when the file can be uploaded.
export async function checkIconFile(file: File): Promise<string | null> {
  if (!isSvg(file) && !isPng(file)) return "The icon must be an SVG or PNG image";
  if (file.size > ICON_MAX_BYTES) return "The icon must be 1 MB or smaller";
  if (isSvg(file)) return null;

  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    return "This PNG can't be read";
  }
  const { width, height } = bitmap;
  bitmap.close();
  if (width !== height) return `The icon must be square (this one is ${width}×${height})`;
  if (width < ICON_MIN_PX) return `The icon must be at least ${ICON_MIN_PX}×${ICON_MIN_PX}`;
  return null;
}

export const formatFileSize = (bytes: number) =>
  bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
