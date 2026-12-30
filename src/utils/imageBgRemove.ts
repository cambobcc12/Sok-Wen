/**
 * Automatic client-side background removal for uploaded package icons (VIP cards, diamonds, badges).
 * Uses perimeter color sampling + flood-fill BFS so bright highlights inside the card/gem remain opaque.
 */

export interface BgRemoveOptions {
  /** Color distance threshold (0–442). Default 38 cleanly strips white/solid edges without eating artwork. */
  tolerance?: number;
  /** Soft alpha ramp band above tolerance (0–100). Default 18 for anti-aliased edge smoothing. */
  feather?: number;
}

export interface BoundingBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

function colorDist(r1: number, g1: number, b1: number, r2: number, g2: number, b2: number): number {
  const dr = r1 - r2;
  const dg = g1 - g2;
  const db = b1 - b2;
  return Math.sqrt(dr * dr + dg * dg + db * db);
}

/** Estimate the background RGB color by averaging the four corner neighborhoods. */
export function sampleCornerColor(
  data: Uint8ClampedArray,
  width: number,
  height: number,
): [number, number, number] {
  const pts: Array<[number, number]> = [
    [0, 0],
    [width - 1, 0],
    [0, height - 1],
    [width - 1, height - 1],
  ];
  let sumR = 0;
  let sumG = 0;
  let sumB = 0;
  let count = 0;

  for (const [cx, cy] of pts) {
    for (let dy = -1; dy <= 1; dy += 1) {
      for (let dx = -1; dx <= 1; dx += 1) {
        const x = Math.min(width - 1, Math.max(0, cx + dx));
        const y = Math.min(height - 1, Math.max(0, cy + dy));
        const idx = (y * width + x) * 4;
        if (data[idx + 3] < 20) continue;
        sumR += data[idx];
        sumG += data[idx + 1];
        sumB += data[idx + 2];
        count += 1;
      }
    }
  }

  if (count === 0) return [255, 255, 255];
  return [Math.round(sumR / count), Math.round(sumG / count), Math.round(sumB / count)];
}

/**
 * Removes the connected outer background in place on an RGBA pixel buffer.
 * Preserves interior pixels of similar color (e.g. white sparkle or pearls inside a diamond/crown).
 */
export function floodFillRemoveBackground(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  opts?: BgRemoveOptions,
): Uint8ClampedArray {
  if (width <= 0 || height <= 0) return data;

  const tolerance = opts?.tolerance ?? 38;
  const feather = opts?.feather ?? 18;
  const maxCheck = tolerance + feather;
  const [bgR, bgG, bgB] = sampleCornerColor(data, width, height);

  // If the image already has substantial transparent perimeter pixels, still clean near-white outer specks softly
  const total = width * height;
  const visited = new Uint8Array(total);
  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;

  const enqueue = (x: number, y: number) => {
    const pos = y * width + x;
    if (visited[pos]) return;
    visited[pos] = 1;
    queue[tail++] = pos;
  };

  for (let x = 0; x < width; x += 1) {
    enqueue(x, 0);
    enqueue(x, height - 1);
  }
  for (let y = 1; y < height - 1; y += 1) {
    enqueue(0, y);
    enqueue(width - 1, y);
  }

  while (head < tail) {
    const pos = queue[head++];
    const idx = pos * 4;
    const alpha = data[idx + 3];

    if (alpha === 0) {
      const x = pos % width;
      const y = (pos - x) / width;
      if (x > 0) enqueue(x - 1, y);
      if (x < width - 1) enqueue(x + 1, y);
      if (y > 0) enqueue(x, y - 1);
      if (y < height - 1) enqueue(x, y + 1);
      continue;
    }

    const r = data[idx];
    const g = data[idx + 1];
    const b = data[idx + 2];
    const dist = colorDist(r, g, b, bgR, bgG, bgB);
    // Also match near-pure white if corners were light gray/white with JPEG compression
    const isLightBg = bgR >= 215 && bgG >= 215 && bgB >= 215;
    const neutralWhite = isLightBg && r >= 232 && g >= 232 && b >= 232 && Math.max(r, g, b) - Math.min(r, g, b) <= 18;

    if (dist <= tolerance || neutralWhite) {
      data[idx + 3] = 0;
      const x = pos % width;
      const y = (pos - x) / width;
      if (x > 0) enqueue(x - 1, y);
      if (x < width - 1) enqueue(x + 1, y);
      if (y > 0) enqueue(x, y - 1);
      if (y < height - 1) enqueue(x, y + 1);
    } else if (dist <= maxCheck) {
      // Soft feather ramp for clean anti-aliased edge
      const ratio = (dist - tolerance) / Math.max(1, feather);
      data[idx + 3] = Math.round(alpha * Math.min(1, Math.max(0, ratio)));
    }
  }

  return data;
}

/** Find tight non-transparent bounding box to trim excess empty padding. */
export function findAlphaBoundingBox(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  alphaThreshold = 16,
): BoundingBox | null {
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const a = data[(y * width + x) * 4 + 3];
      if (a > alphaThreshold) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX < minX || maxY < minY) return null;
  return { x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1 };
}

function loadImageFromFile(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read file'));
    reader.onload = () => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('Unsupported image format'));
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

/**
 * Loads an admin-uploaded package icon, automatically removes its outer background,
 * trims transparent margins, resizes compactly for Firestore, and returns a transparent WebP/PNG data URL.
 */
export async function processPackageIconUpload(
  file: File,
  opts?: { removeBg?: boolean; maxSize?: number; tolerance?: number },
): Promise<string> {
  const removeBg = opts?.removeBg ?? true;
  const maxSize = opts?.maxSize ?? 256;
  const img = await loadImageFromFile(file);

  // Work at balanced high resolution for crisp anti-aliased edge flood-fill
  const workMax = 640;
  const scaleWork = Math.min(1, workMax / Math.max(img.width, img.height, 1));
  const w = Math.max(1, Math.round(img.width * scaleWork));
  const h = Math.max(1, Math.round(img.height * scaleWork));

  const workCanvas = document.createElement('canvas');
  workCanvas.width = w;
  workCanvas.height = h;
  const wCtx = workCanvas.getContext('2d', { willReadFrequently: true });
  if (!wCtx) throw new Error('Canvas unavailable');

  wCtx.imageSmoothingEnabled = true;
  wCtx.imageSmoothingQuality = 'high';
  wCtx.drawImage(img, 0, 0, w, h);

  let box: BoundingBox = { x: 0, y: 0, width: w, height: h };
  if (removeBg) {
    const imgData = wCtx.getImageData(0, 0, w, h);
    floodFillRemoveBackground(imgData.data, w, h, {
      tolerance: opts?.tolerance ?? 40,
      feather: 18,
    });
    wCtx.putImageData(imgData, 0, 0);
    const trimmed = findAlphaBoundingBox(imgData.data, w, h, 16);
    if (trimmed) {
      const pad = 2;
      const x = Math.max(0, trimmed.x - pad);
      const y = Math.max(0, trimmed.y - pad);
      const bw = Math.min(w - x, trimmed.width + pad * 2);
      const bh = Math.min(h - y, trimmed.height + pad * 2);
      box = { x, y, width: bw, height: bh };
    }
  }

  // Export crisp, compact transparent WebP (fallback PNG)
  const outScale = Math.min(1, maxSize / Math.max(box.width, box.height, 1));
  const outW = Math.max(1, Math.round(box.width * outScale));
  const outH = Math.max(1, Math.round(box.height * outScale));

  const outCanvas = document.createElement('canvas');
  outCanvas.width = outW;
  outCanvas.height = outH;
  const oCtx = outCanvas.getContext('2d');
  if (!oCtx) throw new Error('Canvas unavailable');
  oCtx.imageSmoothingEnabled = true;
  oCtx.imageSmoothingQuality = 'high';
  oCtx.drawImage(workCanvas, box.x, box.y, box.width, box.height, 0, 0, outW, outH);

  const webp = outCanvas.toDataURL('image/webp', 0.92);
  if (webp.startsWith('data:image/webp')) {
    return webp;
  }
  return outCanvas.toDataURL('image/png');
}
