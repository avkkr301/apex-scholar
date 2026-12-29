const DEFAULT_TARGET_MAX_BYTES = 500 * 1024; // 500 KB

function loadImage(file: File): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(null);
    };
    img.src = url;
  });
}

function canvasToJpegBlob(
  canvas: HTMLCanvasElement,
  quality: number
): Promise<Blob | null> {
  return new Promise((resolve) => {
    try {
      canvas.toBlob((blob) => resolve(blob), "image/jpeg", quality);
    } catch {
      resolve(null);
    }
  });
}

/**
 * Automatically compresses payment screenshots larger than 500 KB down to
 * below 500 KB in the background (multi-pass adaptive JPEG quality + scaling)
 * before uploading to the server.
 */
export async function compressScreenshot(
  file: File,
  maxDimension = 1400,
  initialQuality = 0.82,
  targetMaxBytes = DEFAULT_TARGET_MAX_BYTES
): Promise<{ file: File; originalSize: number; compressedSize: number }> {
  const originalSize = file.size;

  // Already below 500 KB — skip re-encoding
  if (originalSize <= targetMaxBytes) {
    return { file, originalSize, compressedSize: originalSize };
  }

  const img = await loadImage(file);
  if (!img) {
    return { file, originalSize, compressedSize: originalSize };
  }

  const dimensionSteps = Array.from(
    new Set([maxDimension, 1200, 1024, 860, 720, 600].filter((d) => d <= Math.max(maxDimension, img.width, img.height) || d <= maxDimension))
  );
  const qualitySteps = [initialQuality, 0.72, 0.62, 0.52, 0.42, 0.34, 0.26];

  let smallestBlob: Blob | null = null;

  for (const maxDim of dimensionSteps) {
    let width = img.width;
    let height = img.height;
    if (width > maxDim || height > maxDim) {
      const ratio = Math.min(maxDim / width, maxDim / height);
      width = Math.max(1, Math.round(width * ratio));
      height = Math.max(1, Math.round(height * ratio));
    }

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) continue;

    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    for (const q of qualitySteps) {
      const blob = await canvasToJpegBlob(canvas, q);
      if (!blob) continue;

      if (!smallestBlob || blob.size < smallestBlob.size) {
        smallestBlob = blob;
      }

      if (blob.size < targetMaxBytes) {
        const safeBase = file.name.replace(/\.[^.]+$/, "") || "receipt";
        const compressed = new File([blob], `${safeBase}.jpg`, {
          type: "image/jpeg",
          lastModified: Date.now(),
        });
        return {
          file: compressed,
          originalSize,
          compressedSize: compressed.size,
        };
      }
    }
  }

  if (smallestBlob && smallestBlob.size < originalSize) {
    const safeBase = file.name.replace(/\.[^.]+$/, "") || "receipt";
    const compressed = new File([smallestBlob], `${safeBase}.jpg`, {
      type: "image/jpeg",
      lastModified: Date.now(),
    });
    return {
      file: compressed,
      originalSize,
      compressedSize: compressed.size,
    };
  }

  return { file, originalSize, compressedSize: originalSize };
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
