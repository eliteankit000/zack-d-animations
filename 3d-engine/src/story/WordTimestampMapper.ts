/**
 * WordTimestampMapper.ts
 * Integrates faster-whisper words.json / lines.json timings with semantic phrases,
 * provides syllable-aware speech estimation when raw text is supplied without WAV,
 * and offers phoneme/digraph-aware coarticulated viseme evaluation.
 */

import { clamp } from '../core/DeterministicRuntime.js';
import type { LipSyncSample, NarrationLine, NarrationWord, Viseme } from '../core/TimelineEngine.js';
import type { SemanticPhraseAnalysis } from './ScriptSemanticAnalyzer.js';

export interface MappedPhraseTiming {
  phraseId: string;
  sentenceIndex: number;
  phraseIndex: number;
  text: string;
  startSec: number;
  endSec: number;
  startFrame: number;
  endFrame: number;
  wordStartIndex: number;
  wordEndIndex: number;
  words: NarrationWord[];
}

export interface ZackdLinesJsonPayload {
  duration?: number;
  voice?: string;
  speed?: number;
  lines: Array<{
    i?: number;
    text: string;
    start: number;
    end: number;
  }>;
}

export interface ZackdWordJsonItem {
  w?: string;
  word?: string;
  line?: number;
  s?: number;
  start?: number;
  e?: number;
  end?: number;
}

function estimateWordWeight(word: string): number {
  const letters = word.replace(/[^a-zA-Z0-9]/g, '');
  const syllables = Math.max(1, (letters.toLowerCase().match(/[aeiouy]+/g) ?? []).length);
  const punctPause = /[.!?]$/.test(word) ? 2.4 : /[,;:]$/.test(word) ? 1.3 : 0;
  return Math.max(1.2, letters.length * 0.42 + syllables * 0.85 + punctPause);
}

/** Phoneme/digraph-aware coarticulated viseme lookup for a spoken word at intra-word phase [0, 1]. */
export function wordToCoarticulatedViseme(word: string, phase: number): LipSyncSample {
  const clean = word.toLowerCase().replace(/[^a-z]/g, '');
  if (!clean) return { viseme: 'rest', jawOpen: 0, lipSpread: 0, lipRound: 0, intensity: 0 };

  const tokens: Viseme[] = [];
  for (let i = 0; i < clean.length; i++) {
    const pair = clean.slice(i, i + 2);
    if (pair === 'th' || pair === 'sh' || pair === 'ch') {
      tokens.push('LTH');
      i++;
      continue;
    }
    if (pair === 'oo' || pair === 'ou' || pair === 'ow') {
      tokens.push('OO');
      i++;
      continue;
    }
    if (pair === 'ee' || pair === 'ea' || pair === 'ie') {
      tokens.push('EE');
      i++;
      continue;
    }
    if (pair === 'ph') {
      tokens.push('FV');
      i++;
      continue;
    }
    const ch = clean[i];
    if ('mbp'.includes(ch)) tokens.push('MBP');
    else if ('fv'.includes(ch)) tokens.push('FV');
    else if ('uoqw'.includes(ch)) tokens.push('OO');
    else if ('eiy'.includes(ch)) tokens.push('EE');
    else if (ch === 'a') tokens.push('AA');
    else if ('lthdnszrj'.includes(ch)) tokens.push('LTH');
    else tokens.push('OH');
  }

  const p = clamp(phase, 0, 0.9999);
  const fIdx = p * Math.max(1, tokens.length - 1);
  const i0 = Math.floor(fIdx);
  const i1 = Math.min(tokens.length - 1, i0 + 1);
  const blend = fIdx - i0;
  const env = Math.sin(Math.PI * clamp(phase, 0, 1));

  const shapeFor = (v: Viseme): { jaw: number; spread: number; round: number; amp: number } => {
    switch (v) {
      case 'MBP':
        return { jaw: 0.03, spread: -0.08, round: 0.05, amp: 0.9 };
      case 'FV':
        return { jaw: 0.14, spread: 0.18, round: 0.04, amp: 0.8 };
      case 'OO':
        return { jaw: 0.36, spread: -0.25, round: 0.88, amp: 0.92 };
      case 'EE':
        return { jaw: 0.24, spread: 0.68, round: 0.02, amp: 0.86 };
      case 'AA':
        return { jaw: 0.66, spread: 0.22, round: 0.12, amp: 1.0 };
      case 'LTH':
        return { jaw: 0.22, spread: 0.2, round: 0.1, amp: 0.74 };
      case 'OH':
        return { jaw: 0.44, spread: 0.0, round: 0.52, amp: 0.85 };
      default:
        return { jaw: 0, spread: 0, round: 0, amp: 0 };
    }
  };

  const a = shapeFor(tokens[i0]);
  const b = shapeFor(tokens[i1]);
  return {
    viseme: blend < 0.5 ? tokens[i0] : tokens[i1],
    jawOpen: (a.jaw * (1 - blend) + b.jaw * blend) * env,
    lipSpread: (a.spread * (1 - blend) + b.spread * blend) * env,
    lipRound: (a.round * (1 - blend) + b.round * blend) * env,
    intensity: (a.amp * (1 - blend) + b.amp * blend) * env,
  };
}

export class WordTimestampMapper {
  /** Parse faster-whisper `words.json` + `lines.json` or estimate exact speech timings when offline. */
  public static buildTimings(options: {
    phrases: SemanticPhraseAnalysis[];
    durationSec: number;
    fps: number;
    linesJson?: ZackdLinesJsonPayload;
    wordsJson?: ZackdWordJsonItem[];
    leadSec?: number;
    tailSec?: number;
  }): {
    lines: NarrationLine[];
    words: NarrationWord[];
    phraseTimings: MappedPhraseTiming[];
  } {
    const fps = Math.max(1, options.fps);
    const totalDur = Math.max(2.0, options.linesJson?.duration ?? options.durationSec);
    const leadSec = options.leadSec ?? 0.35;
    const tailSec = options.tailSec ?? 0.55;

    // Case 1: Real faster-whisper word timestamps supplied
    if (options.wordsJson && options.wordsJson.length > 0) {
      const words: NarrationWord[] = options.wordsJson.map((w) => {
        const s = w.s ?? w.start ?? 0;
        const e = Math.max(s + 0.04, w.e ?? w.end ?? s + 0.25);
        return {
          w: (w.w ?? w.word ?? '').trim(),
          line: w.line ?? 0,
          s,
          e,
        };
      });

      const lines: NarrationLine[] =
        options.linesJson?.lines.map((ln, idx) => ({
          i: ln.i ?? idx,
          text: ln.text,
          start: ln.start,
          end: ln.end,
        })) ?? [];

      const phraseTimings = this.alignWordsToPhrases(options.phrases, words, totalDur, fps);
      return { lines, words, phraseTimings };
    }

    // Case 2: Line timings supplied (from Kokoro voice.py) without words.json -> weighted distribution inside each line
    if (options.linesJson && options.linesJson.lines.length > 0) {
      const lines: NarrationLine[] = options.linesJson.lines.map((ln, idx) => ({
        i: ln.i ?? idx,
        text: ln.text,
        start: ln.start,
        end: ln.end,
      }));
      const words: NarrationWord[] = [];
      lines.forEach((ln, lineIdx) => {
        const tokens = ln.text.trim().split(/\s+/).filter(Boolean);
        const weights = tokens.map(estimateWordWeight);
        const totalW = Math.max(1, weights.reduce((a, b) => a + b, 0));
        let cursor = ln.start;
        const span = Math.max(0.12, ln.end - ln.start);
        tokens.forEach((tok, i) => {
          const dt = span * (weights[i] / totalW);
          words.push({ w: tok, line: lineIdx, s: Number(cursor.toFixed(3)), e: Number((cursor + dt * 0.92).toFixed(3)) });
          cursor += dt;
        });
      });

      const phraseTimings = this.alignWordsToPhrases(options.phrases, words, totalDur, fps);
      return { lines, words, phraseTimings };
    }

    // Case 3: Pure script text -> weighted estimation across [leadSec, totalDur - tailSec]
    const speechWindow = Math.max(1.2, totalDur - leadSec - tailSec);
    const allTokensPerPhrase = options.phrases.map((p) => {
      const toks = p.text.trim().split(/\s+/).filter(Boolean);
      return toks.length > 0 ? toks : ['...'];
    });
    const phraseWeights = allTokensPerPhrase.map((toks) =>
      toks.reduce((sum, tok) => sum + estimateWordWeight(tok), 0)
    );
    const totalWeight = Math.max(1, phraseWeights.reduce((a, b) => a + b, 0));

    const lines: NarrationLine[] = [];
    const words: NarrationWord[] = [];
    const phraseTimings: MappedPhraseTiming[] = [];

    let cursor = leadSec;
    options.phrases.forEach((p, idx) => {
      const pSpan = speechWindow * (phraseWeights[idx] / totalWeight);
      const pStart = cursor;
      const pEnd = Math.min(totalDur - 0.1, cursor + pSpan);
      const toks = allTokensPerPhrase[idx];
      const wWeights = toks.map(estimateWordWeight);
      const wSum = Math.max(1, wWeights.reduce((a, b) => a + b, 0));

      const wordStartIndex = words.length;
      let wCursor = pStart;
      const pWords: NarrationWord[] = [];
      toks.forEach((tok, wIdx) => {
        const dt = (pEnd - pStart) * (wWeights[wIdx] / wSum);
        const wObj: NarrationWord = {
          w: tok,
          line: p.sentenceIndex,
          s: Number(wCursor.toFixed(3)),
          e: Number(Math.max(wCursor + 0.05, wCursor + dt * 0.9).toFixed(3)),
        };
        words.push(wObj);
        pWords.push(wObj);
        wCursor += dt;
      });
      const wordEndIndex = words.length - 1;

      lines.push({
        i: idx,
        text: p.text,
        start: Number(pStart.toFixed(3)),
        end: Number(pEnd.toFixed(3)),
      });

      phraseTimings.push({
        phraseId: p.id,
        sentenceIndex: p.sentenceIndex,
        phraseIndex: p.phraseIndex,
        text: p.text,
        startSec: Number(pStart.toFixed(3)),
        endSec: Number(pEnd.toFixed(3)),
        startFrame: Math.round(pStart * fps),
        endFrame: Math.max(Math.round(pStart * fps) + 1, Math.round(pEnd * fps)),
        wordStartIndex,
        wordEndIndex,
        words: pWords,
      });

      cursor = pEnd;
    });

    return { lines, words, phraseTimings };
  }

  private static alignWordsToPhrases(
    phrases: SemanticPhraseAnalysis[],
    words: NarrationWord[],
    durationSec: number,
    fps: number
  ): MappedPhraseTiming[] {
    if (phrases.length === 0) return [];
    if (words.length === 0) {
      const slice = durationSec / phrases.length;
      return phrases.map((p, idx) => {
        const s = idx * slice;
        const e = (idx + 1) * slice;
        return {
          phraseId: p.id,
          sentenceIndex: p.sentenceIndex,
          phraseIndex: p.phraseIndex,
          text: p.text,
          startSec: s,
          endSec: e,
          startFrame: Math.round(s * fps),
          endFrame: Math.max(Math.round(s * fps) + 1, Math.round(e * fps)),
          wordStartIndex: 0,
          wordEndIndex: -1,
          words: [],
        };
      });
    }

    const tokenCounts = phrases.map((p) => Math.max(1, p.text.trim().split(/\s+/).filter(Boolean).length));
    const totalTokens = tokenCounts.reduce((a, b) => a + b, 0);
    const out: MappedPhraseTiming[] = [];
    let wordIdx = 0;

    phrases.forEach((p, idx) => {
      const isLast = idx === phrases.length - 1;
      const alloc = isLast
        ? words.length - wordIdx
        : Math.max(1, Math.round((tokenCounts[idx] / totalTokens) * words.length));
      const startIdx = Math.min(wordIdx, words.length - 1);
      const endIdx = Math.min(words.length - 1, startIdx + Math.max(1, alloc) - 1);
      const sliceWords = words.slice(startIdx, endIdx + 1);
      const s = sliceWords[0]?.s ?? 0;
      const e = sliceWords[sliceWords.length - 1]?.e ?? durationSec;

      out.push({
        phraseId: p.id,
        sentenceIndex: p.sentenceIndex,
        phraseIndex: p.phraseIndex,
        text: p.text,
        startSec: s,
        endSec: Math.max(s + 0.1, e),
        startFrame: Math.round(s * fps),
        endFrame: Math.max(Math.round(s * fps) + 1, Math.round(Math.max(s + 0.1, e) * fps)),
        wordStartIndex: startIdx,
        wordEndIndex: endIdx,
        words: sliceWords,
      });
      wordIdx = endIdx + 1;
    });

    return out;
  }
}
