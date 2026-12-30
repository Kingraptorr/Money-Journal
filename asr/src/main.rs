//! Prints the text of one recording. Usage: tinyasr-cli <model.tzf> <silero_vad.onnx> [lang]
//! stdin: mono 16 kHz f32le PCM (ffmpeg -f f32le -ac 1 -ar 16000). stdout: the transcript.

use std::io::Read;

use tinyasr::{Models, Transcription};

fn main() {
    if let Err(error) = run() {
        eprintln!("{error}");
        std::process::exit(1);
    }
}

fn run() -> Result<(), String> {
    let mut args = std::env::args().skip(1);
    let (Some(asr), Some(vad)) = (args.next(), args.next()) else {
        return Err("usage: tinyasr-cli <model.tzf> <silero_vad.onnx> [lang]".into());
    };
    let lang = args.next().unwrap_or_else(|| "fa".into());

    let mut bytes = Vec::new();
    std::io::stdin().read_to_end(&mut bytes).map_err(|e| e.to_string())?;
    let pcm: Vec<f32> = bytes.chunks_exact(4).map(|b| f32::from_le_bytes([b[0], b[1], b[2], b[3]])).collect();

    let mut models = Models::load_file(&asr, &vad)?;
    models.set_threads(std::thread::available_parallelism().map_or(1, |n| n.get()));

    // Beam 4 is the library's default and what its benchmark uses.
    let mut file = Transcription::new(&models, &lang, 4)?;
    file.push(&pcm);
    file.finish();

    let mut text = String::new();
    for word in file.flatten() {
        if !text.is_empty() && !word.join {
            text.push(' ');
        }
        text.push_str(&word.text);
    }
    println!("{text}");
    Ok(())
}
