// Client-side checks for meditation audio (P7) and covers (P8), mirroring the
// backend (utils/audioProbe.ts, utils/image.ts `processCover`,
// COVER_MAX_UPLOAD_BYTES, AUDIO_MAX_UPLOAD_MB). They only save a long upload:
// the server re-checks everything from the file's bytes.

// Mirrors AUDIO_MAX_UPLOAD_MB (default 200); a larger file is a 413.
export const AUDIO_MAX_BYTES = 200 * 1024 * 1024;
export const AUDIO_ACCEPT = ".m4a,.mp3,.aac,audio/mp4,audio/x-m4a,audio/mpeg,audio/aac";

const AUDIO_EXT = /\.(m4a|mp3|aac)$/i;
const AUDIO_MIME = new Set(["audio/mp4", "audio/x-m4a", "audio/m4a", "audio/mpeg", "audio/mp3", "audio/aac", "audio/x-aac"]);

// Returns an error message, or null when the file can be uploaded.
export function checkAudioFile(file: File): string | null {
  if (!AUDIO_EXT.test(file.name) && !AUDIO_MIME.has(file.type)) return "The audio must be an M4A, MP3 or AAC file";
  if (file.size === 0) return "This file is empty";
  if (file.size > AUDIO_MAX_BYTES) return "The audio must be 200 MB or smaller";
  return null;
}

export const COVER_MAX_BYTES = 15 * 1024 * 1024;
export const COVER_MIN = { width: 1200, height: 1500 } as const;
export const COVER_ACCEPT = ".jpg,.jpeg,.png,image/jpeg,image/png";

const isJpeg = (f: File) => f.type === "image/jpeg" || /\.jpe?g$/i.test(f.name);
const isPng = (f: File) => f.type === "image/png" || /\.png$/i.test(f.name);

export interface CoverCheck {
  error: string | null;
  // The image isn't 4:5, so the server crops its centre.
  cropped: boolean;
}

export async function checkCoverFile(file: File): Promise<CoverCheck> {
  if (!isJpeg(file) && !isPng(file)) return { error: "The cover must be a JPG or PNG image", cropped: false };
  if (file.size > COVER_MAX_BYTES) return { error: "The cover must be 15 MB or smaller", cropped: false };

  let bitmap: ImageBitmap;
  try {
    // Applies EXIF orientation, like the server's size check.
    bitmap = await createImageBitmap(file);
  } catch {
    return { error: "This image can't be read", cropped: false };
  }
  const { width, height } = bitmap;
  bitmap.close();
  if (width < COVER_MIN.width || height < COVER_MIN.height) {
    return {
      error: `The cover must be at least ${COVER_MIN.width}×${COVER_MIN.height} (this one is ${width}×${height})`,
      cropped: false,
    };
  }
  return { error: null, cropped: Math.abs(width / height - 0.8) > 0.01 };
}
