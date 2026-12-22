/**
 * Compresses large phone payment screenshots (4–8 MB) right in the browser
 * using Canvas to ~150–350 KB WEBP/JPEG before upload (~10x faster on mobile).
 */
export async function compressScreenshot(
  file: File,
  maxDimension = 1400,
  quality = 0.8
): Promise<{ file: File; originalSize: number; compressedSize: number }> {
  const originalSize = file.size;
  // Already tiny (< 280 KB) — skip re-encoding
  if (originalSize <= 280 * 1024) {
    return { file, originalSize, compressedSize: originalSize };
  }

  return new Promise((resolve) => {
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);

    const finishFallback = () => {
      URL.revokeObjectURL(objectUrl);
      resolve({ file, originalSize, compressedSize: originalSize });
    };

    img.onload = () => {
      try {
        let { width, height } = img;
        if (width > maxDimension || height > maxDimension) {
          const ratio = Math.min(maxDimension / width, maxDimension / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }

        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) return finishFallback();

        ctx.fillStyle = "#FFFFFF";
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);

        const targetType = "image/jpeg";
        canvas.toBlob(
          (blob) => {
            URL.revokeObjectURL(objectUrl);
            if (!blob || blob.size >= originalSize) {
              resolve({ file, originalSize, compressedSize: originalSize });
              return;
            }
            const safeBase = file.name.replace(/\.[^.]+$/, "") || "receipt";
            const compressed = new File([blob], `${safeBase}.jpg`, {
              type: targetType,
              lastModified: Date.now(),
            });
            resolve({
              file: compressed,
              originalSize,
              compressedSize: compressed.size,
            });
          },
          targetType,
          quality
        );
      } catch {
        finishFallback();
      }
    };

    img.onerror = finishFallback;
    img.src = objectUrl;
  });
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
