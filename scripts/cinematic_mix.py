"""Cinematic Audio Mixer: Combines Kokoro TTS narration + synchronized scene SFX + ambient beds.
Usage:
  python scripts/cinematic_mix.py --script <text> --cues <cues.json> --out <out_dir> [--ambience restaurant|street|rain|car|indoor]
"""
import argparse, json, math, os, subprocess, sys
from pathlib import Path
import numpy as np
from scipy import signal
import soundfile as sf

HOME = Path(os.environ.get('FACELESS_HOME', Path.home() / '.faceless-shorts'))
KDIR = HOME / 'kokoro'
SR = 48000

def lp(x, f, o=2):
    b, a = signal.butter(o, min(f, SR / 2 - 100) / (SR / 2), 'low')
    return signal.lfilter(b, a, x)

def bp(x, f0, f1, o=2):
    b, a = signal.butter(o, [max(20, f0) / (SR / 2), min(SR / 2 - 100, f1) / (SR / 2)], 'band')
    return signal.lfilter(b, a, x)

def synth_sfx(kind: str, dur: float, rng: np.random.Generator) -> np.ndarray:
    n = max(int(0.12 * SR), int(dur * SR))
    t = np.arange(n) / SR
    if kind in ('footsteps', 'footsteps-wet', 'footsteps-fast'):
        out = np.zeros(n)
        step_dt = 0.34 if kind == 'footsteps-fast' else 0.52
        pos = 0.04
        while pos < dur - 0.08:
            st = int(pos * SR)
            slen = min(int(0.16 * SR), n - st)
            if slen > 10:
                lt = np.arange(slen) / SR
                thump = np.sin(2 * np.pi * (85 * np.exp(-lt * 22) + 45) * lt) * np.exp(-lt * 28)
                grit = lp(rng.standard_normal(slen), 3200 if kind == 'footsteps-wet' else 1100) * np.exp(-lt * 24) * 0.45
                out[st:st + slen] += (thump * 0.65 + grit) * 0.55
            pos += step_dt
        return out
    if kind == 'cutlery-clink':
        d = min(n, int(0.32 * SR))
        lt = np.arange(d) / SR
        ping = (np.sin(2 * np.pi * 2420 * lt) * 0.4 + np.sin(2 * np.pi * 3840 * lt) * 0.3) * np.exp(-lt * 18)
        out = np.zeros(n); out[:d] = ping * 0.42
        return out
    if kind == 'chew-soft':
        out = bp(rng.standard_normal(n), 300, 1400) * (0.5 + 0.5 * np.sin(2 * np.pi * 2.0 * t)) * 0.09
        return out
    if kind in ('car-door-open', 'door-latch'):
        d = min(n, int(0.24 * SR))
        lt = np.arange(d) / SR
        click = lp(rng.standard_normal(d), 2400) * np.exp(-lt * 34) * 0.5 + np.sin(2 * np.pi * 160 * lt) * np.exp(-lt * 30) * 0.4
        out = np.zeros(n); out[:d] = click
        return out
    if kind in ('car-door-close', 'door-close'):
        d = min(n, int(0.35 * SR))
        lt = np.arange(d) / SR
        slam = np.sin(2 * np.pi * (95 * np.exp(-lt * 18) + 42) * lt) * np.exp(-lt * 16) * 0.85
        slam += lp(rng.standard_normal(d), 950) * np.exp(-lt * 24) * 0.45
        out = np.zeros(n); out[:d] = slam
        return out
    if kind == 'car-engine-start':
        env = np.minimum(1, t / 0.15) * np.exp(-t * 0.45)
        crank = np.sin(2 * np.pi * (48 + 34 * np.minimum(1, t / 0.8)) * t) * 0.45
        rumble = lp(rng.standard_normal(n), 280) * 0.45
        return (crank + rumble) * env * 0.65
    if kind == 'tire-roll':
        env = np.minimum(1, t / 0.4) * np.maximum(0, 1 - t / max(0.5, dur))
        return lp(rng.standard_normal(n), 420) * env * 0.35
    if kind in ('scuffle-grab', 'cloth-rustle'):
        env = np.sin(np.pi * np.linspace(0, 1, n)) ** 1.4
        return bp(rng.standard_normal(n), 350, 2200) * env * (0.45 if kind == 'scuffle-grab' else 0.18)
    return lp(rng.standard_normal(n), 900) * np.exp(-t * 4) * 0.15

def synth_ambience(kind: str, dur: float, rng: np.random.Generator) -> np.ndarray:
    n = int(dur * SR)
    t = np.arange(n) / SR
    noise = rng.standard_normal(n)
    if kind == 'rain':
        return lp(noise, 3600) * 0.14 + bp(noise, 200, 900) * 0.08
    if kind == 'restaurant':
        murmur = bp(noise, 220, 1150) * (0.07 + 0.025 * np.sin(2 * np.pi * 0.35 * t))
        return murmur + lp(noise, 300) * 0.03
    if kind in ('street', 'car'):
        return lp(noise, 420) * 0.09 + bp(noise, 500, 1800) * 0.03
    return lp(noise, 340) * 0.04

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--script', required=True)
    ap.add_argument('--duration', type=float, required=True)
    ap.add_argument('--cues', required=False)
    ap.add_argument('--out', required=True)
    ap.add_argument('--ambience', default='indoor')
    ap.add_argument('--voice', default='am_michael')
    args = ap.parse_args()

    out_dir = Path(args.out)
    out_dir.mkdir(parents=True, exist_ok=True)
    rng = np.random.default_rng(42)

    total_n = int(args.duration * SR)
    mix = np.zeros((total_n, 2), dtype=np.float64)

    # 1. Ambience bed
    amb = synth_ambience(args.ambience, args.duration, rng)
    mix[:, 0] += amb
    mix[:, 1] += amb * 0.96

    # 2. Kokoro TTS narration
    nar_path = out_dir / 'narration.wav'
    lines_json = []
    words_json = []
    if (KDIR / 'kokoro-v1.0.onnx').exists() and (KDIR / 'voices-v1.0.bin').exists():
        from kokoro_onnx import Kokoro
        k = Kokoro(str(KDIR / 'kokoro-v1.0.onnx'), str(KDIR / 'voices-v1.0.bin'))
        samples, sr_k = k.create(args.script, voice=args.voice, speed=1.0, lang='en-us')
        # Resample 24k -> 48k linearly
        x = np.asarray(samples, dtype=np.float64)
        idx = np.linspace(0, len(x) - 1, int(len(x) * SR / sr_k))
        x48 = np.interp(idx, np.arange(len(x)), x)
        sf.write(str(nar_path), x48, SR)

        lead = int(0.35 * SR)
        put_len = min(len(x48), total_n - lead)
        if put_len > 0:
            mix[lead:lead + put_len, 0] += x48[:put_len] * 0.85
            mix[lead:lead + put_len, 1] += x48[:put_len] * 0.85
            lines_json.append({'i': 0, 'text': args.script, 'start': 0.35, 'end': round(0.35 + put_len / SR, 3)})

        # Try cached faster-whisper models locally first (avoid hanging on HF Hub downloads)
        try:
            from faster_whisper import WhisperModel
            wm = None
            for mname in ('base.en', 'small', 'tiny', 'small.en'):
                try:
                    wm = WhisperModel(mname, device='cpu', compute_type='int8', local_files_only=True)
                    break
                except Exception:
                    continue
            if wm is None:
                wm = WhisperModel('base.en', device='cpu', compute_type='int8')
            segs, _ = wm.transcribe(str(nar_path), word_timestamps=True)
            for seg in segs:
                for w in (seg.words or []):
                    words_json.append({
                        'w': w.word.strip(),
                        'line': 0,
                        's': round(0.35 + w.start, 3),
                        'e': round(0.35 + max(w.start + 0.05, w.end), 3),
                    })
        except Exception as e:
            print('Whisper alignment skipped:', e)

    # 3. Synchronized SFX from cues JSON
    if args.cues and Path(args.cues).exists():
        cues = json.loads(Path(args.cues).read_text(encoding='utf-8'))
        for c in cues:
            t0 = float(c.get('t', 0))
            dur = float(c.get('dur', 0.5))
            gain = float(c.get('gain', 0.4))
            pan = float(c.get('pan', 0.0))
            sfx = synth_sfx(str(c.get('type', '')), dur, rng) * gain
            st = int(t0 * SR)
            cnt = min(len(sfx), total_n - st)
            if cnt > 0 and st >= 0:
                gl = math.sqrt(0.5 * (1 - max(-1, min(1, pan))))
                gr = math.sqrt(0.5 * (1 + max(-1, min(1, pan))))
                mix[st:st + cnt, 0] += sfx[:cnt] * gl
                mix[st:st + cnt, 1] += sfx[:cnt] * gr

    # Soft peak limiter (-1.5 dBFS ~ 0.84)
    peak = np.max(np.abs(mix))
    if peak > 0.84:
        mix *= 0.84 / peak

    sf.write(str(out_dir / 'mix.wav'), mix, SR)
    (out_dir / 'lines.json').write_text(json.dumps({'duration': args.duration, 'lines': lines_json}, indent=2), encoding='utf-8')
    (out_dir / 'words.json').write_text(json.dumps(words_json, indent=2), encoding='utf-8')
    print(f'AUDIO_MIX_OK -> {out_dir / "mix.wav"} ({len(words_json)} words)')

if __name__ == '__main__':
    main()
