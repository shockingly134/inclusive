// Client-side browser media helpers for InclusiWE.
// Zero server FFmpeg required: video key-frame extraction, image downscaling,
// base64 encoding, and MediaRecorder voice capture run entirely in the browser.

export interface ExtractedVideoKeyFrame {
  timestamp: string;
  dataUrl: string;
  base64: string;
  mimeType: string;
}

export interface ResizedImageResult {
  dataUrl: string;
  base64: string;
  mimeType: string;
}

export interface RecordedAudioResult {
  blob: Blob;
  base64: string;
  mimeType: string;
}

export interface VoiceRecordingHandle {
  stop: () => Promise<RecordedAudioResult>;
}

const MAX_KEYFRAME_BYTES = 180 * 1024;
const MAX_IMAGE_BYTES = 190 * 1024;

export function formatSecondsAsTimestamp(seconds: number): string {
  const safeSeconds =
    Number.isFinite(seconds) && seconds > 0 ? Math.floor(seconds) : 0;
  const mins = Math.floor(safeSeconds / 60);
  const secs = safeSeconds % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function stripDataUrlPrefix(dataUrl: string): string {
  const commaIdx = dataUrl.indexOf(",");
  return commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
}

function estimateBase64Bytes(base64: string): number {
  const padding = base64.endsWith("==") ? 2 : base64.endsWith("=") ? 1 : 0;
  return Math.floor((base64.length * 3) / 4) - padding;
}

function encodeCanvasJpegUnderLimit(
  canvas: HTMLCanvasElement,
  initialQuality: number,
  maxBytes: number,
): { dataUrl: string; base64: string; mimeType: string } {
  const mimeType = "image/jpeg";
  let quality = initialQuality;
  let dataUrl = canvas.toDataURL(mimeType, quality);
  let base64 = stripDataUrlPrefix(dataUrl);

  while (estimateBase64Bytes(base64) > maxBytes && quality > 0.35) {
    quality = Math.max(0.35, Number((quality - 0.1).toFixed(2)));
    dataUrl = canvas.toDataURL(mimeType, quality);
    base64 = stripDataUrlPrefix(dataUrl);
  }

  return { dataUrl, base64, mimeType };
}

function computeScaledDimensions(
  srcWidth: number,
  srcHeight: number,
  maxDim: number,
): { width: number; height: number } {
  if (srcWidth <= 0 || srcHeight <= 0) {
    return { width: maxDim, height: Math.round((maxDim * 9) / 16) };
  }
  const largest = Math.max(srcWidth, srcHeight);
  if (largest <= maxDim) {
    return { width: Math.round(srcWidth), height: Math.round(srcHeight) };
  }
  const scale = maxDim / largest;
  return {
    width: Math.max(1, Math.round(srcWidth * scale)),
    height: Math.max(1, Math.round(srcHeight * scale)),
  };
}

function seekVideoTo(video: HTMLVideoElement, timeSec: number): Promise<void> {
  return new Promise((resolve, reject) => {
    const onSeeked = () => {
      cleanup();
      resolve();
    };
    const onError = () => {
      cleanup();
      reject(new Error("Could not seek video frame in browser."));
    };
    const cleanup = () => {
      video.removeEventListener("seeked", onSeeked);
      video.removeEventListener("error", onError);
    };

    video.addEventListener("seeked", onSeeked, { once: true });
    video.addEventListener("error", onError, { once: true });

    try {
      video.currentTime = Math.max(0, timeSec);
    } catch (err) {
      cleanup();
      reject(err instanceof Error ? err : new Error("Video seek failed."));
    }
  });
}

function waitForVideoMetadata(video: HTMLVideoElement): Promise<void> {
  return new Promise((resolve, reject) => {
    if (video.readyState >= 1) {
      resolve();
      return;
    }
    const onLoaded = () => {
      cleanup();
      resolve();
    };
    const onError = () => {
      cleanup();
      reject(new Error("Could not load video metadata in browser."));
    };
    const cleanup = () => {
      video.removeEventListener("loadedmetadata", onLoaded);
      video.removeEventListener("error", onError);
    };
    video.addEventListener("loadedmetadata", onLoaded, { once: true });
    video.addEventListener("error", onError, { once: true });
  });
}

/**
 * Samples evenly spaced key frames from a user-selected video file using
 * HTML5 <video> + <canvas>. Each frame is downscaled to <=640px, encoded as
 * JPEG (0.72 quality, <180KB), and tagged with its MM:SS timestamp.
 */
export async function extractVideoKeyFrames(
  file: File,
  maxFrames = 6,
): Promise<ExtractedVideoKeyFrame[]> {
  if (typeof window === "undefined" || typeof document === "undefined") {
    throw new Error("Video key-frame extraction requires a browser environment.");
  }

  const clampedMaxFrames = Math.max(1, Math.min(12, Math.floor(maxFrames)));
  const objectUrl = URL.createObjectURL(file);
  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  video.preload = "auto";
  video.crossOrigin = "anonymous";
  video.src = objectUrl;

  try {
    await waitForVideoMetadata(video);

    const duration =
      Number.isFinite(video.duration) && video.duration > 0
        ? video.duration
        : 0;

    const sampleTimes: number[] = [];
    if (duration <= 0.25 || clampedMaxFrames === 1) {
      sampleTimes.push(0);
    } else {
      // Sample evenly across 5%..95% of duration to avoid black intro/outro frames.
      const start = Math.min(0.5, duration * 0.05);
      const end = Math.max(start, duration * 0.95);
      const step =
        clampedMaxFrames > 1 ? (end - start) / (clampedMaxFrames - 1) : 0;
      for (let i = 0; i < clampedMaxFrames; i += 1) {
        const t = Math.min(duration - 0.05, start + step * i);
        sampleTimes.push(Math.max(0, t));
      }
    }

    const { width, height } = computeScaledDimensions(
      video.videoWidth || 640,
      video.videoHeight || 360,
      640,
    );

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("Could not initialize 2D canvas for video extraction.");
    }

    const frames: ExtractedVideoKeyFrame[] = [];
    for (const timeSec of sampleTimes) {
      await seekVideoTo(video, timeSec);
      ctx.drawImage(video, 0, 0, width, height);
      const encoded = encodeCanvasJpegUnderLimit(
        canvas,
        0.72,
        MAX_KEYFRAME_BYTES,
      );
      frames.push({
        timestamp: formatSecondsAsTimestamp(timeSec),
        dataUrl: encoded.dataUrl,
        base64: encoded.base64,
        mimeType: encoded.mimeType,
      });
    }

    return frames;
  } finally {
    video.pause();
    video.removeAttribute("src");
    video.load();
    URL.revokeObjectURL(objectUrl);
  }
}

function loadImageElement(objectUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Could not decode image file."));
    img.src = objectUrl;
  });
}

/**
 * Resizes an image file in-browser to fit within maxDim x maxDim and encodes
 * a compact JPEG data URL (<190KB) suitable for Gemini multimodal inspection
 * and Cloud SQL Postgres community review thumbnails.
 */
export async function resizeImageToDataUrl(
  file: File,
  maxDim = 800,
): Promise<ResizedImageResult> {
  if (typeof window === "undefined" || typeof document === "undefined") {
    throw new Error("Image resizing requires a browser environment.");
  }

  const clampedMaxDim = Math.max(64, Math.floor(maxDim));
  const objectUrl = URL.createObjectURL(file);

  try {
    const img = await loadImageElement(objectUrl);
    const { width, height } = computeScaledDimensions(
      img.naturalWidth || img.width,
      img.naturalHeight || img.height,
      clampedMaxDim,
    );

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("Could not initialize 2D canvas for image resize.");
    }

    ctx.drawImage(img, 0, 0, width, height);
    return encodeCanvasJpegUnderLimit(canvas, 0.82, MAX_IMAGE_BYTES);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

/**
 * Converts a Blob into a raw base64 string (without data:...;base64, prefix).
 */
export async function blobToBase64(blob: Blob): Promise<string> {
  if (typeof FileReader !== "undefined") {
    return new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        if (typeof reader.result === "string") {
          resolve(stripDataUrlPrefix(reader.result));
        } else {
          reject(new Error("Failed to convert blob to base64."));
        }
      };
      reader.onerror = () =>
        reject(new Error("FileReader error while converting blob."));
      reader.readAsDataURL(blob);
    });
  }

  const buffer = await blob.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  let binary = "";
  for (let i = 0; i < bytes.byteLength; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  if (typeof btoa === "function") {
    return btoa(binary);
  }
  return Buffer.from(buffer).toString("base64");
}

function selectSupportedAudioMimeType(): string {
  if (typeof MediaRecorder === "undefined") {
    return "audio/webm";
  }
  const candidates = [
    "audio/webm;codecs=opus",
    "audio/webm",
    "audio/mp4;codecs=mp4a.40.2",
    "audio/mp4",
  ];
  for (const candidate of candidates) {
    if (
      typeof MediaRecorder.isTypeSupported === "function" &&
      MediaRecorder.isTypeSupported(candidate)
    ) {
      return candidate;
    }
  }
  return "";
}

/**
 * Starts browser microphone recording via MediaRecorder (audio/webm with
 * audio/mp4 fallback). Call handle.stop() to finish capture and receive the
 * recorded Blob + base64 payload for Gemini Audio.
 */
export async function startVoiceRecording(): Promise<VoiceRecordingHandle> {
  if (
    typeof window === "undefined" ||
    typeof navigator === "undefined" ||
    !navigator.mediaDevices?.getUserMedia ||
    typeof MediaRecorder === "undefined"
  ) {
    throw new Error(
      "Microphone recording is not supported in this browser environment.",
    );
  }

  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  const preferredMimeType = selectSupportedAudioMimeType();
  const recorder = preferredMimeType
    ? new MediaRecorder(stream, { mimeType: preferredMimeType })
    : new MediaRecorder(stream);

  const chunks: BlobPart[] = [];
  recorder.addEventListener("dataavailable", (event: BlobEvent) => {
    if (event.data && event.data.size > 0) {
      chunks.push(event.data);
    }
  });

  recorder.start();

  const stopTracks = () => {
    for (const track of stream.getTracks()) {
      track.stop();
    }
  };

  return {
    stop: () =>
      new Promise<RecordedAudioResult>((resolve, reject) => {
        if (recorder.state === "inactive") {
          stopTracks();
          const fallbackMime =
            recorder.mimeType || preferredMimeType || "audio/webm";
          const blob = new Blob(chunks, { type: fallbackMime });
          blobToBase64(blob)
            .then((base64) =>
              resolve({ blob, base64, mimeType: normalizeAudioMime(fallbackMime) }),
            )
            .catch(reject);
          return;
        }

        recorder.addEventListener(
          "stop",
          () => {
            stopTracks();
            const actualMime =
              recorder.mimeType || preferredMimeType || "audio/webm";
            const blob = new Blob(chunks, { type: actualMime });
            blobToBase64(blob)
              .then((base64) =>
                resolve({
                  blob,
                  base64,
                  mimeType: normalizeAudioMime(actualMime),
                }),
              )
              .catch(reject);
          },
          { once: true },
        );

        recorder.addEventListener(
          "error",
          () => {
            stopTracks();
            reject(new Error("Audio recording failed."));
          },
          { once: true },
        );

        recorder.stop();
      }),
  };
}

function normalizeAudioMime(mime: string): string {
  // Strip ";codecs=..." parameter so Gemini inlineData receives clean MIME like "audio/webm" or "audio/mp4".
  const semiIdx = mime.indexOf(";");
  const base = (semiIdx >= 0 ? mime.slice(0, semiIdx) : mime).trim();
  return base || "audio/webm";
}
