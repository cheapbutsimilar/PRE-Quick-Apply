const CHO = ['ㄱ', 'ㄲ', 'ㄴ', 'ㄷ', 'ㄸ', 'ㄹ', 'ㅁ', 'ㅂ', 'ㅃ', 'ㅅ', 'ㅆ', 'ㅇ', 'ㅈ', 'ㅉ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ'];

const SYLLABLE_START = 0xac00;
const SYLLABLE_END = 0xd7a3;

/** Replace every Hangul syllable with its initial consonant (초성). Other chars are kept, so indices line up. */
export function toChosung(s: string): string {
  let out = '';
  for (const ch of s) {
    const code = ch.charCodeAt(0);
    if (code >= SYLLABLE_START && code <= SYLLABLE_END) {
      out += CHO[Math.floor((code - SYLLABLE_START) / 588)];
    } else {
      out += ch;
    }
  }
  return out;
}

/** True when the string is made only of Hangul compatibility consonants (ㄱ–ㅎ) and spaces. */
export function isChosungQuery(s: string): boolean {
  return /^[ㄱ-ㅎ\s]+$/.test(s) && /[ㄱ-ㅎ]/.test(s);
}
