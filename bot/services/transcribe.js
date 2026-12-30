import { tinyAsrAvailable, transcribeWithTinyAsr } from "./tinyasr.js";
import { transcribeWithGroq } from "./whisper.js";

// TinyASR runs on this server; Groq's Whisper takes over if it is missing or fails.
export async function transcribeVoice(audioBuffer, mimeType = "audio/ogg") {
  if (tinyAsrAvailable()) {
    try {
      return { engine: "tinyasr", text: await transcribeWithTinyAsr(audioBuffer) };
    } catch (error) {
      console.warn("[tinyasr] failed, falling back to Groq:", error.message);
    }
  }

  return { engine: "groq", text: await transcribeWithGroq(audioBuffer, mimeType) };
}
