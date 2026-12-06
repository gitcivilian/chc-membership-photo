# CHC OSA membership photo tool

Static GitHub Pages site. After the page downloads its self-hosted MediaPipe JavaScript, WebAssembly, and model files, face detection, background replacement, and portrait framing run on-device. The site has no upload endpoint, analytics, registration data, or API keys. The member downloads a 4:5 PNG to submit in the association's Google Form. The browser's working copy is not stored by this application.

## Rebuild the assets

- The `vendor/` files come from the `@mediapipe/tasks-vision@0.10.21` npm release. See [MediaPipe](https://github.com/google-ai-edge/mediapipe) for source and license.
- The two `.tflite` models in `models/` are Google's version 1 [BlazeFace short-range detector](https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite) and [binary selfie segmenter](https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/1/selfie_segmenter.tflite).
- Serve this directory over HTTP(S), for example with `python -m http.server`. The site will not work by opening `index.html` directly from disk.

Use a recent browser with WebAssembly and WebGL support. Review each output; portraits that cannot be safely framed or have no clearly detected single face are rejected. There is no background processing of already uploaded photos.
