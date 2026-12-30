import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";

// Installed by asr/install.sh. Machines without it (local development) use Groq only.
const dir = process.env.TINYASR_DIR || "/opt/tinyasr";
const cli = path.join(dir, "bin/tinyasr-cli");
const asrModel = path.join(dir, "models/fa.tzf");
const vadModel = path.join(dir, "models/silero_vad.onnx");

const SAMPLE_RATE = 16000;
const BYTES_PER_SAMPLE = 4;
// The server transcribes about 3-4x faster than real time and the bot handles one update at a time,
// so long recordings are left to the fallback service.
const MAX_SECONDS = 120;
const TIMEOUT_MS = 60_000;

export function tinyAsrAvailable() {
  return [cli, asrModel, vadModel].every((file) => existsSync(file));
}

function run(command, args, input) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { timeout: TIMEOUT_MS, killSignal: "SIGKILL" });
    const stdout = [];
    const stderr = [];
    child.stdout.on("data", (chunk) => stdout.push(chunk));
    child.stderr.on("data", (chunk) => stderr.push(chunk));
    child.on("error", reject);
    child.on("close", (code, signal) => {
      if (code === 0) return resolve(Buffer.concat(stdout));
      const reason = Buffer.concat(stderr).toString().trim().slice(0, 300);
      reject(new Error(`${path.basename(command)} ${signal ?? `exit ${code}`}: ${reason}`));
    });
    child.stdin.on("error", () => {}); // a child that dies early is reported by "close"
    child.stdin.end(input);
  });
}

export async function transcribeWithTinyAsr(audioBuffer) {
  const pcm = await run(
    "ffmpeg",
    ["-v", "error", "-i", "pipe:0", "-t", String(MAX_SECONDS + 1), "-f", "f32le", "-ac", "1", "-ar", String(SAMPLE_RATE), "pipe:1"],
    Buffer.from(audioBuffer),
  );

  if (pcm.length > MAX_SECONDS * SAMPLE_RATE * BYTES_PER_SAMPLE) {
    throw new Error(`recording is longer than ${MAX_SECONDS} seconds`);
  }

  const text = await run(cli, [asrModel, vadModel, "fa"], pcm);
  return text.toString("utf8").trim();
}
