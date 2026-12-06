import { BLUE, SIZE, NeedsReview, layout } from './portrait.mjs';

const pick = document.querySelector('#photo');
const status = document.querySelector('#status');
const result = document.querySelector('#result');
const preview = document.querySelector('#preview');
const download = document.querySelector('#download');
let detector, segmenter, downloadUrl;

function message(text, error = false) {
  status.textContent = text;
  status.toggleAttribute('data-error', error);
}

async function loadTools() {
  const { FaceDetector, FilesetResolver, ImageSegmenter } = await import('./vendor/vision_bundle.mjs');
  const core = new URL('./vendor/wasm', import.meta.url).href;
  const vision = await FilesetResolver.forVisionTasks(core);
  const model = name => new URL(`./models/${name}.tflite`, import.meta.url).href;
  detector = await FaceDetector.createFromOptions(vision, {
    baseOptions: { modelAssetPath: model('blaze_face_short_range'), delegate: 'CPU' },
    runningMode: 'IMAGE', minDetectionConfidence: .55,
  });
  segmenter = await ImageSegmenter.createFromOptions(vision, {
    baseOptions: { modelAssetPath: model('selfie_segmenter'), delegate: 'CPU' },
    runningMode: 'IMAGE', outputConfidenceMasks: true, outputCategoryMask: false,
  });
  message('Ready. Choose a photo to get started.');
  pick.disabled = false;
}

function draw(source, confidence, face) {
  const { width, height } = source;
  const { subject, scale, dx, dy } = layout(confidence, width, height, face);
  const ctx = source.getContext('2d', { willReadFrequently: true });
  const pixels = ctx.getImageData(0, 0, width, height);
  for (let i = 0; i < subject.length; i++) {
    const col = i % width;
    const near = subject[i] || (col && subject[i - 1]) || (col + 1 < width && subject[i + 1]) ||
      (i >= width && subject[i - width]) || (i + width < subject.length && subject[i + width]);
    pixels.data[i * 4 + 3] = near ? Math.round(255 * Math.max(0, Math.min(1, (confidence[i] - .33) / .45))) : 0;
  }
  ctx.putImageData(pixels, 0, 0);
  const out = preview.getContext('2d');
  out.fillStyle = BLUE;
  out.fillRect(0, 0, ...SIZE);
  out.imageSmoothingQuality = 'high';
  out.drawImage(source, dx, dy, width * scale, height * scale);
}

function clearResult() {
  result.hidden = true;
  preview.getContext('2d').clearRect(0, 0, ...SIZE);
  download.removeAttribute('href');
  if (downloadUrl) URL.revokeObjectURL(downloadUrl);
  downloadUrl = undefined;
}

pick.addEventListener('change', async () => {
  const file = pick.files[0];
  clearResult();
  if (!file) return;
  pick.disabled = true;
  message('Preparing your photo in this browser…');
  let image;
  try {
    if (!['image/jpeg', 'image/png'].includes(file.type) || file.size > 10 * 1024 * 1024) {
      throw new NeedsReview('Choose a JPG or PNG no larger than 10 MB.');
    }
    image = await createImageBitmap(file, { imageOrientation: 'from-image' });
    const scale = Math.min(1, 1200 / Math.max(image.width, image.height));
    const source = document.createElement('canvas');
    source.width = Math.max(1, Math.round(image.width * scale));
    source.height = Math.max(1, Math.round(image.height * scale));
    const ctx = source.getContext('2d', { willReadFrequently: true });
    ctx.fillStyle = BLUE;
    ctx.fillRect(0, 0, source.width, source.height);
    ctx.drawImage(image, 0, 0, source.width, source.height);
    const { detections } = detector.detect(source);
    if (detections.length !== 1 || detections[0].categories[0].score < .75) {
      throw new NeedsReview('Use a photo with exactly one clearly visible face.');
    }
    segmenter.segment(source, ({ confidenceMasks: masks }) => {
      if (!masks || ![1, 2].includes(masks.length)) throw Error('Unexpected model output.');
      const mask = masks[masks.length - 1];
      if (mask.width !== source.width || mask.height !== source.height) throw Error('Unexpected mask size.');
      draw(source, mask.getAsFloat32Array(), detections[0].boundingBox);
    });
    const png = await new Promise(resolve => preview.toBlob(resolve, 'image/png'));
    if (!png) throw Error('Could not create PNG.');
    downloadUrl = URL.createObjectURL(png);
    download.href = downloadUrl;
    result.hidden = false;
    message('Photo prepared. Review it below before downloading.');
  } catch (error) {
    clearResult();
    message(error instanceof NeedsReview ? error.message : 'This photo could not be prepared. Try another photo or an up-to-date browser.', true);
  } finally {
    image?.close();
    pick.value = '';
    pick.disabled = false;
  }
});

loadTools().catch(() => message('Could not load the photo tools. Check your connection and open this page in an up-to-date browser.', true));
