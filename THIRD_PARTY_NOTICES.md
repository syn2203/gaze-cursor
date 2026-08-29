# Third-Party Notices

NativeGaze includes or depends on the following third-party components.

## MediaPipe Tasks Vision

- Project: https://github.com/google-ai-edge/mediapipe
- Package: `@mediapipe/tasks-vision`
- License: Apache License 2.0
- Copyright: Google LLC

The MediaPipe JavaScript and WebAssembly runtime is copied from the installed npm package into `web/vendor/` during `npm install` and is not maintained by NativeGaze.

## MediaPipe Face Landmarker model

- Source: https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task
- Model card: https://storage.googleapis.com/mediapipe-assets/Model%20Card%20MediaPipe%20Face%20Mesh%20V2.pdf

The model file in `web/models/face_landmarker.task` is distributed separately from NativeGaze's MIT-licensed source code and remains subject to its upstream terms.

## Tauri

- Project: https://github.com/tauri-apps/tauri
- License: Apache License 2.0 / MIT

See the dependency manifests and upstream projects for complete license texts and transitive dependency notices.
