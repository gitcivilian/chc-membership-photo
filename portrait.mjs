export const SIZE = [480, 600];
export const BLUE = '#3485c8';

export class NeedsReview extends Error {}

// Keep the connected foreground around the detected face, not isolated objects.
export function layout(confidence, width, height, face) {
  const { originX: x, originY: y, width: w, height: h } = face;
  if (Math.min(w, h) < 50 || x <= 0 || y <= 0 || x + w >= width || y + h >= height) {
    throw new NeedsReview('The face is too small or too close to the edge. Try another photo.');
  }
  const cx = x + w / 2, cy = y + h / 2;
  const count = width * height;
  if (confidence.length !== count) throw Error('Unexpected model output.');
  const subject = new Uint8Array(count);
  const queue = new Uint32Array(count);
  let queued = 0, cursor = 0, left = width, right = 0, top = height, bottom = 0;
  const push = i => {
    if (!subject[i] && confidence[i] >= .5) {
      subject[i] = 1;
      queue[queued++] = i;
    }
  };
  push(Math.floor(cx) + Math.floor(cy) * width);
  while (cursor < queued) {
    const i = queue[cursor++], col = i % width, row = Math.floor(i / width);
    left = Math.min(left, col); right = Math.max(right, col);
    top = Math.min(top, row); bottom = Math.max(bottom, row);
    if (col) push(i - 1);
    if (col + 1 < width) push(i + 1);
    if (row) push(i - width);
    if (row + 1 < height) push(i + width);
  }
  let facePixels = 0, faceArea = 0;
  for (let j = Math.floor(y + .25 * h); j < y + .75 * h; j++) {
    for (let i = Math.floor(x + .25 * w); i < x + .75 * w; i++) {
      faceArea++; facePixels += subject[j * width + i];
    }
  }
  if (facePixels < .9 * faceArea) throw new NeedsReview('We couldn’t separate the face from the background. Try another photo.');
  if (top <= Math.max(2, Math.round(.025 * h)) || top > y + .15 * h) {
    throw new NeedsReview('The top of the head may be cut off. Try a photo with more headroom.');
  }
  for (let row = top; row < y + h; row++) {
    if (subject[row * width] || subject[(row + 1) * width - 1]) {
      throw new NeedsReview('The side of the head may be cut off. Try another photo.');
    }
  }
  const start = Math.round(y + 1.24 * h), end = Math.min(height, Math.round(y + 1.95 * h));
  const columns = new Uint32Array(width);
  let shoulderPixels = 0;
  for (let row = start; row < end; row++) {
    for (let col = left; col <= right; col++) {
      if (subject[row * width + col]) { columns[col]++; shoulderPixels++; }
    }
  }
  let shoulderLeft, shoulderRight, sum = 0;
  for (let col = left; col <= right; col++) {
    sum += columns[col];
    if (shoulderLeft === undefined && sum >= .02 * shoulderPixels) shoulderLeft = col;
    if (sum >= .98 * shoulderPixels) { shoulderRight = col; break; }
  }
  if (end - start < .25 * h || !shoulderPixels || shoulderLeft > x - .08 * w || shoulderRight < x + 1.08 * w) {
    throw new NeedsReview('Use a photo that shows both shoulders.');
  }
  const [outWidth, outHeight] = SIZE;
  const head = y + h - top, wanted = .55 * outHeight / head;
  let min = .45 * outHeight / head, max = .63 * outHeight / head;
  for (const [clipped, margin, reach] of [[left <= 1, cx, cx - shoulderLeft],
    [right >= width - 2, width - cx, shoulderRight - cx]]) {
    if (clipped) min = Math.max(min, (outWidth / 2 + 1) / margin);
    else max = Math.min(max, .48 * outWidth / reach);
  }
  const clippedBottom = bottom >= height - 2;
  if (clippedBottom) min = Math.max(min, .84 * outHeight / (height - top));
  if (min > max) throw new NeedsReview('This photo is cropped too tightly. Try a photo with more space around you.');
  const scale = Math.max(min, Math.min(wanted, max));
  const topSpace = Math.max(.1 * outHeight, clippedBottom ? outHeight - scale * (height - top) : 0);
  return { subject, scale, dx: outWidth / 2 - scale * cx, dy: topSpace - scale * top };
}
