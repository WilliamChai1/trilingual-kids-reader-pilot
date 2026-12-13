#!/usr/bin/env python3
"""
Synthesizes a 100% original, royalty-free, zero-AI-token soothing bedtime lullaby
loop (assets/audio/bedtime-lullaby.mp3) for TigaTales™ Bedtime Story Mode.

Design principles for child sleep & voice clarity:
- Slow 60 BPM rocking 3/4 lullaby rhythm (matches resting heart rate)
- Warm low-passed music-box / celesta melody + velvety soft chord pad
- Keeps energy below harsh vocal formants so narration always stays crisp
- Seamless 32-second loop encoded as a lightweight MP3 (~250 KB)
"""

import math
import shutil
import struct
import subprocess
import tempfile
import wave
from pathlib import Path

SAMPLE_RATE = 22050
DURATION_SEC = 32.0
NUM_SAMPLES = int(SAMPLE_RATE * DURATION_SEC)

# Musical frequencies (Hz) — warm F major pentatonic lullaby range (C4..C6)
NOTE_FREQ = {
    "C3": 130.81, "D3": 146.83, "E3": 164.81, "F3": 174.61, "G3": 196.00, "A3": 220.00, "Bb3": 233.08,
    "C4": 261.63, "D4": 293.66, "E4": 329.63, "F4": 349.23, "G4": 392.00, "A4": 440.00, "Bb4": 466.16,
    "C5": 523.25, "D5": 587.33, "E5": 659.25, "F5": 698.46, "G5": 783.99, "A5": 880.00,
}

# 8 bars x 4.0 seconds = 32.0 seconds gentle warm chord progression (seamless loop back to Fmaj7)
CHORDS = [
    (0.0,  4.0, ["F3", "C4", "A4"]),     # F major
    (4.0,  4.0, ["D3", "A3", "F4"]),     # Dm
    (8.0,  4.0, ["Bb3", "F4", "D5"]),    # Bb major
    (12.0, 4.0, ["C3", "G3", "E4"]),     # C major
    (16.0, 4.0, ["F3", "C4", "A4"]),     # F major
    (20.0, 4.0, ["D3", "A3", "F4"]),     # Dm
    (24.0, 4.0, ["Bb3", "D4", "F4"]),    # Bb warm
    (28.0, 4.0, ["C3", "G3", "C4"]),     # C sus resolve -> F
]

# Soft celesta / music-box melody notes: (start_sec, duration_sec, note_name, velocity)
MELODY = [
    # Bar 1 (F)
    (0.0,  1.8, "C5", 0.55), (1.0, 1.8, "A4", 0.45), (2.0, 2.2, "F4", 0.50), (3.0, 1.8, "A4", 0.40),
    # Bar 2 (Dm)
    (4.0,  1.8, "D5", 0.52), (5.0, 1.8, "C5", 0.44), (6.0, 2.4, "A4", 0.48),
    # Bar 3 (Bb)
    (8.0,  1.8, "D5", 0.52), (9.0, 1.8, "F5", 0.46), (10.0, 2.2, "D5", 0.45), (11.0, 1.8, "C5", 0.40),
    # Bar 4 (C)
    (12.0, 2.2, "G4", 0.50), (14.0, 2.4, "A4", 0.44),
    # Bar 5 (F)
    (16.0, 1.8, "F5", 0.52), (17.0, 1.8, "D5", 0.44), (18.0, 2.2, "C5", 0.50), (19.0, 1.8, "A4", 0.42),
    # Bar 6 (Dm)
    (20.0, 1.8, "C5", 0.48), (21.0, 1.8, "A4", 0.44), (22.0, 2.4, "F4", 0.46),
    # Bar 7 (Bb)
    (24.0, 1.8, "G4", 0.48), (25.0, 1.8, "A4", 0.44), (26.0, 2.2, "Bb4", 0.46), (27.0, 1.8, "A4", 0.40),
    # Bar 8 (C -> resolve softly)
    (28.0, 2.0, "G4", 0.46), (30.0, 2.2, "F4", 0.42),
]


def synthesize_lullaby(out_mp3: Path) -> None:
    buf = [0.0] * NUM_SAMPLES
    two_pi = 2.0 * math.pi

    # 1. Warm slow-breathing harmonic pad
    for start_s, dur_s, notes in CHORDS:
        i0 = int(start_s * SAMPLE_RATE)
        n_len = int(dur_s * SAMPLE_RATE)
        freqs = [NOTE_FREQ[n] for n in notes]
        for k in range(n_len):
            idx = (i0 + k) % NUM_SAMPLES
            t = k / SAMPLE_RATE
            # Smooth raised-cosine swell envelope so chords melt into one another seamlessly
            env = math.sin(math.pi * (t / dur_s)) ** 1.4
            val = 0.0
            for f in freqs:
                val += 0.82 * math.sin(two_pi * f * t) + 0.14 * math.sin(two_pi * 2.0 * f * t)
            buf[idx] += (val / len(freqs)) * env * 0.24

    # 2. Gentle warm music-box / celesta bell notes
    for start_s, dur_s, note, vel in MELODY:
        i0 = int(start_s * SAMPLE_RATE)
        n_len = int(dur_s * SAMPLE_RATE)
        f = NOTE_FREQ[note]
        for k in range(n_len):
            idx = (i0 + k) % NUM_SAMPLES
            t = k / SAMPLE_RATE
            attack = min(1.0, t / 0.045)
            decay = math.exp(-t * 1.85)
            tail = max(0.0, 1.0 - max(0.0, (t - (dur_s - 0.18)) / 0.18))
            env = attack * decay * tail
            # Pure fundamental + soft octave shimmer (zero harsh metallic overtones)
            tone = (
                0.86 * math.sin(two_pi * f * t)
                + 0.11 * math.sin(two_pi * 2.0 * f * t) * math.exp(-t * 3.5)
                + 0.03 * math.sin(two_pi * 3.0 * f * t) * math.exp(-t * 6.0)
            )
            buf[idx] += tone * env * vel * 0.36

    # 3. Gentle master normalization (-14 dB peak so it feels naturally soft & cosy)
    peak = max(abs(x) for x in buf) or 1.0
    target_peak = 0.55
    scale = target_peak / peak

    # Soft seamless loop boundary cross-polish (first & last 40ms)
    fade_n = int(0.04 * SAMPLE_RATE)
    for k in range(fade_n):
        w = k / fade_n
        buf[k] *= 0.85 + 0.15 * w
        buf[NUM_SAMPLES - 1 - k] *= 0.85 + 0.15 * w

    pcm = bytearray()
    for x in buf:
        s = max(-32767, min(32767, int(x * scale * 32767)))
        pcm.extend(struct.pack("<h", s))

    out_mp3.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as tf:
        wav_path = Path(tf.name)

    try:
        with wave.open(str(wav_path), "wb") as wf:
            wf.setnchannels(1)
            wf.setsampwidth(2)
            wf.setframerate(SAMPLE_RATE)
            wf.writeframes(pcm)

        ffmpeg = shutil.which("ffmpeg")
        if not ffmpeg:
            raise RuntimeError("ffmpeg not found on PATH")
        subprocess.run(
            [
                ffmpeg, "-y", "-i", str(wav_path),
                "-codec:a", "libmp3lame", "-b:a", "64k",
                "-af", "lowpass=f=3200",
                str(out_mp3),
            ],
            check=True,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
    finally:
        wav_path.unlink(missing_ok=True)

    print(f"Generated {out_mp3} ({out_mp3.stat().st_size:,} bytes)")


if __name__ == "__main__":
    synthesize_lullaby(Path("assets/audio/bedtime-lullaby.mp3"))
