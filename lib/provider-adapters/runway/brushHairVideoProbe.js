"use strict";

// Server/CLI only. Deliberately not registered in production Mission Runtime.
const fs = require("fs");
const crypto = require("crypto");
const { spawnSync } = require("child_process");
const ffmpeg = require("ffmpeg-static");
const sharp = require("sharp");
const API = "https://api.dev.runwayml.com/v1";
const VERSION = "2024-11-06";
const SETTINGS = Object.freeze({ model: "gen4_turbo", duration: 5, ratio: "960:960", seed: 27419 });
const PROMPT = "Locked camera, one continuous shot. The pink axolotl gently lowers the brush in its existing hand in ONE slow downward stroke along the outside of the same frill. Fingers stay closed around the handle. Bristle tips remain visibly in contact with the frill throughout the stroke. The connected shoulder, elbow and wrist move naturally. The brush descends clearly, then comes to a gentle stop. Preserve the same face, eyes, frills, body proportions, brush and single character. The body stays still. Silent visual demonstration.";
const sha256 = bytes => crypto.createHash("sha256").update(bytes).digest("hex");
const fail = code => { throw new Error(code); };

async function inspectInput(file) {
  const bytes = fs.readFileSync(file);
  const meta = await sharp(bytes).metadata();
  if (!["png", "jpeg"].includes(meta.format)) fail("INPUT_MUST_BE_PNG_OR_JPEG");
  if (bytes.length * 4 / 3 + 64 > 5 * 1024 * 1024) fail("INPUT_DATA_URI_EXCEEDS_5MB");
  if (meta.width !== meta.height || meta.width < 640) fail("INPUT_MUST_BE_SQUARE_AT_LEAST_640PX");
  const stats = await sharp(bytes).stats();
  return { bytes, sha256: sha256(bytes), width: meta.width, height: meta.height,
    mime: meta.format === "jpeg" ? "image/jpeg" : "image/png", opaque: stats.isOpaque };
}

function createRunwayBrushHairClient(options = {}) {
  const fetchImpl = options.fetchImpl || globalThis.fetch;
  const key = options.apiKey || process.env.RUNWAYML_API_SECRET;
  const sleep = options.sleep || (ms => new Promise(resolve => setTimeout(resolve, ms)));
  let submitted = false;
  function authorize(paid = false) {
    if (options.allowNetwork !== true) fail("RUNWAY_NETWORK_DISABLED");
    if (paid && options.allowBillableGeneration !== true) fail("RUNWAY_PAID_GENERATION_NOT_AUTHORIZED");
    if (!key) fail("RUNWAYML_API_SECRET_REQUIRED");
  }
  async function request(endpoint, method = "GET", body) {
    authorize(method === "POST");
    let response;
    try {
      response = await fetchImpl(API + endpoint, { method, redirect: "error",
        headers: { Authorization: `Bearer ${key}`, "X-Runway-Version": VERSION, "Content-Type": "application/json" },
        body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(60000) });
    } catch { fail("RUNWAY_TRANSPORT_ERROR_NO_AUTOMATIC_RETRY"); }
    // Never echo provider bodies, request bodies, signed URLs or credentials.
    if (!response.ok) fail(`RUNWAY_HTTP_${response.status}_NO_AUTOMATIC_RETRY`);
    try { return await response.json(); } catch { fail("RUNWAY_INVALID_JSON"); }
  }
  return {
    async submit(input) {
      authorize(true);
      if (submitted) fail("ONLY_ONE_SUBMISSION_PER_CLIENT");
      if (!input.opaque) fail("INPUT_TRANSPARENCY_REQUIRES_REVIEWED_OPAQUE_COPY");
      submitted = true; // includes ambiguous network failures: do not resubmit.
      const task = await request("/image_to_video", "POST", { ...SETTINGS, promptText: PROMPT,
        promptImage: `data:${input.mime};base64,${input.bytes.toString("base64")}` });
      if (!/^[a-zA-Z0-9_-]+$/.test(task.id || "")) fail("RUNWAY_INVALID_TASK_ID");
      return task.id;
    },
    async wait(id) {
      if (!/^[a-zA-Z0-9_-]+$/.test(id)) fail("INVALID_TASK_ID");
      for (let i = 0; i < 120; i++) {
        const task = await request(`/tasks/${id}`);
        if (task.status === "SUCCEEDED") {
          if (!Array.isArray(task.output) || task.output.length !== 1) fail("EXPECTED_ONE_OUTPUT");
          return task.output[0];
        }
        if (["FAILED", "CANCELED", "CANCELLED"].includes(task.status)) fail(`RUNWAY_TASK_${task.status}`);
        if (!["PENDING", "THROTTLED", "RUNNING"].includes(task.status)) fail("RUNWAY_UNKNOWN_TASK_STATUS");
        if (i < 119) await sleep(10000);
      }
      fail("POLL_TIMEOUT_RESUME_EXISTING_TASK_DO_NOT_RESUBMIT");
    },
    async download(url) {
      authorize();
      let parsed;
      try { parsed = new URL(url); } catch { fail("INVALID_OUTPUT_URL"); }
      if (parsed.protocol !== "https:" || parsed.username || parsed.password) fail("INVALID_OUTPUT_URL");
      let response;
      try { response = await fetchImpl(url, { redirect: "error", signal: AbortSignal.timeout(120000) }); }
      catch { fail("DOWNLOAD_TRANSPORT_ERROR_RESUME_TASK"); }
      if (!response.ok) fail(`DOWNLOAD_HTTP_${response.status}`);
      const chunks = []; let size = 0;
      if (Number(response.headers.get("content-length")) > 100 * 1024 * 1024) fail("VIDEO_TOO_LARGE");
      for await (const chunk of response.body) {
        size += chunk.length;
        if (size > 100 * 1024 * 1024) fail("VIDEO_TOO_LARGE");
        chunks.push(Buffer.from(chunk));
      }
      const bytes = Buffer.concat(chunks);
      if (bytes.toString("ascii", 4, 8) !== "ftyp") fail("OUTPUT_NOT_MP4");
      return bytes;
    },
  };
}

function validateMp4(file, expected = { duration: 5, width: 960, height: 960 }, run = spawnSync) {
  const result = run(ffmpeg, ["-hide_banner", "-nostdin", "-v", "info", "-xerror",
    "-protocol_whitelist", "file,pipe", "-i", file, "-map", "0:v:0", "-f", "null", "-"],
  { encoding: "utf8", timeout: 120000, maxBuffer: 2 * 1024 * 1024, windowsHide: true });
  if (result.error || result.status !== 0) fail("MP4_DECODE_FAILED");
  const log = result.stderr || "";
  const d = /Duration: (\d+):(\d+):(\d+\.\d+)/.exec(log);
  const videoLine = log.split(/\r?\n/).find(line => /Stream .*Video:/.test(line)) || "";
  const dims = /\b(\d{2,5})x(\d{2,5})\b/.exec(videoLine);
  const duration = d ? Number(d[1])*3600 + Number(d[2])*60 + Number(d[3]) : 0;
  const frames = [...log.matchAll(/frame=\s*(\d+)/g)].map(m => Number(m[1]));
  if (!dims || !/Video: h264\b/.test(videoLine) || /Stream .*Audio:/.test(log) ||
      Math.abs(duration-expected.duration) > .3 || Number(dims[1]) !== expected.width ||
      Number(dims[2]) !== expected.height || Math.max(0,...frames) < 2) fail("MP4_MEDIA_CONTRACT_FAILED");
  return { mediaType: "video", format: "mp4", codec: "h264", durationSeconds: duration,
    width: Number(dims[1]), height: Number(dims[2]), decodedFrames: Math.max(...frames), silent: true,
    sha256: sha256(fs.readFileSync(file)), technicalValidation: "PASS", visualApproval: false,
    warning: "Decode success does not verify grip, contact, downward motion or identity." };
}
function assertFfmpegAvailable(run = spawnSync) {
  const result = run(ffmpeg, ["-version"], {encoding:"utf8", timeout:10000, windowsHide:true});
  if(result.error || result.status !== 0) fail("LOCAL_FFMPEG_UNAVAILABLE_NO_SUBMISSION");
}
module.exports = { SETTINGS, PROMPT, inspectInput, createRunwayBrushHairClient, validateMp4, assertFfmpegAvailable, sha256 };
