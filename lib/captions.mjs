// Builds an ASS subtitle file: a headline near the top and word-highlighted captions.

const WORDS_PER_GROUP = 3;

export function assTime(seconds) {
  const cs = Math.max(0, Math.round(seconds * 100));
  const pad = (n) => String(n).padStart(2, '0');
  return `${Math.floor(cs / 360000)}:${pad(Math.floor(cs / 6000) % 60)}:${pad(Math.floor(cs / 100) % 60)}.${pad(cs % 100)}`;
}

/** Braces and backslashes are override codes in ASS, so remove them from content. */
export function assText(text) {
  return String(text).replace(/[{}\\]/g, '').replace(/\r?\n/g, ' ');
}

/** Fill in missing start times and keep them ordered and inside the clip. */
export function fillTimings(words, duration) {
  const total = words.reduce((n, w) => n + w.word.length + 1, 0);
  let seen = 0;
  let previous = 0;
  return words.map((w) => {
    const estimate = (seen / total) * duration;
    seen += w.word.length + 1;
    const start = Math.min(duration, Math.max(previous, w.start ?? estimate));
    previous = start;
    return { word: w.word, start };
  });
}

// style 'headline': title on top, current word highlighted. style 'karaoke': big capitals, spoken words stay yellow.
export function buildAss({ headline, words, duration, style = 'headline' }) {
  const karaoke = style === 'karaoke';
  const timed = fillTimings(words, duration);
  const lines = [];
  const event = (from, to, style, text) =>
    lines.push(`Dialogue: 0,${assTime(from)},${assTime(to)},${style},,0,0,0,,${text}`);

  if (headline && !karaoke) event(0, duration, 'Headline', assText(headline).toUpperCase());

  for (let g = 0; g < timed.length; g += WORDS_PER_GROUP) {
    const group = timed.slice(g, g + WORDS_PER_GROUP);
    const groupEnd = timed[g + WORDS_PER_GROUP]?.start ?? duration;
    group.forEach((word, i) => {
      const from = i === 0 && g === 0 ? 0 : word.start;
      const to = group[i + 1]?.start ?? groupEnd;
      if (to - from < 0.01) return;
      const text = group
        .map((w, j) => {
          const word = karaoke ? assText(w.word).toUpperCase() : assText(w.word);
          return j === i || (karaoke && j < i) ? `{\\c&H00E5FF&}${word}{\\c&HFFFFFF&}` : word;
        })
        .join(' ');
      event(from, to, 'Caption', text);
    });
  }

  return `[Script Info]
ScriptType: v4.00+
PlayResX: 1080
PlayResY: 1920
WrapStyle: 0

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Headline,Arial Black,104,&H00FFFFFF,&H00FFFFFF,&H00000000,&H80000000,1,0,0,0,100,100,0,0,1,6,3,8,90,90,300,1
Style: Caption,Arial Black,98,&H00FFFFFF,&H00FFFFFF,&H00000000,&H80000000,1,0,0,0,100,100,0,0,1,7,3,2,110,110,${karaoke ? 360 : 520},1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
${lines.join('\n')}
`;
}
