import { readFileSync } from "node:fs";
import { writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { ensureMediaPipeNodeRuntime } from "../src/server/animation-export/local-vision/mediapipe-node-runtime";
import { loadMediaPipeImageSource } from "../src/server/animation-export/local-vision/mediapipe-image";
import { resolveMediaPipeWasmDir } from "../src/server/animation-export/local-vision/vision-model-paths";

console.log("probe-start", process.argv[2]);
const frame = process.argv[2];
const model = path.join(process.cwd(), "models/mediapipe/deeplab_v3.tflite");

async function main() {
console.log("main-enter");
ensureMediaPipeNodeRuntime();
console.log("runtime");
const vision = await import("@mediapipe/tasks-vision");
console.log("imported", Boolean(vision.ImageSegmenter));
const fileset = await vision.FilesetResolver.forVisionTasks(resolveMediaPipeWasmDir());
console.log("fileset");
const faceModel = path.join(process.cwd(), "models/mediapipe/blaze_face_short_range.tflite");
const face = await Promise.race([
  vision.FaceDetector.createFromOptions(fileset, {
    baseOptions: { modelAssetPath: faceModel, delegate: "CPU" },
    runningMode: "IMAGE",
    minDetectionConfidence: 0.5,
  }),
  new Promise<never>((_, reject) => setTimeout(() => reject(new Error("face-timeout")), 8000)),
]);
const image = await loadMediaPipeImageSource(frame);
const detected = face.detect(image);
console.log("faces", detected.detections?.length ?? 0);
face.close();
}

process.stdin.resume();
main().then(() => {
  console.log("main-done");
  process.exit(0);
}).catch((error) => {
  console.error("main-fail", error instanceof Error ? error.stack : error);
  process.exit(1);
});
