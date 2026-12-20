import { isMac, type Shortcuts } from '../shortcuts';
import type { KeyInterest } from './csinterface';

// CEP expects virtual key codes, including macOS hardware codes (A is zero).
const keys = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789', 'Space', ...Array.from({ length: 12 }, (_, i) => `F${i + 1}`)];
const macCodes = [
  0, 11, 8, 2, 14, 3, 5, 4, 34, 38, 40, 37, 46, 45, 31, 35, 12, 15, 1, 17, 32, 9, 13, 7, 16, 6,
  29, 18, 19, 20, 21, 23, 22, 26, 28, 25, 49, 122, 120, 99, 118, 96, 97, 98, 100, 101, 109, 103, 111,
];

export function windowsKeyCode(key: string): number {
  return key === 'Space' ? 32 : key.length === 1 ? key.charCodeAt(0) : 111 + Number(key.slice(1));
}

export function cepKeys(bindings: Shortcuts, capturing = false, mac = isMac()): KeyInterest[] {
  const navigation = mac ? [126, 125, 36, 76, 53, 48, 116, 121] : [38, 40, 13, 27, 9, 33, 34];
  const list: KeyInterest[] = navigation.flatMap((keyCode) => [{ keyCode }, { keyCode, shiftKey: true }, { keyCode, altKey: true }]);
  const chords = new Set([...Object.values(bindings), 'Ctrl+K', 'Ctrl+D', 'Ctrl+1', 'Ctrl+2', 'Ctrl+3', 'Ctrl+4']);
  // Only request the broader set while the key recorder has focus.
  if (capturing) {
    for (const key of keys) {
      for (const prefix of ['Ctrl+', 'Alt+', 'Shift+', 'Ctrl+Alt+', 'Ctrl+Shift+', 'Alt+Shift+', 'Ctrl+Alt+Shift+']) chords.add(prefix + key);
      if (/^F\d/.test(key)) chords.add(key);
    }
  }
  for (const chord of chords) {
    const parts = chord.split('+');
    const key = parts.pop()!;
    const keyCode = mac ? macCodes[keys.indexOf(key)] : windowsKeyCode(key);
    const primary = parts.includes('Ctrl');
    list.push({ keyCode, ctrlKey: !mac && primary, metaKey: mac && primary, shiftKey: parts.includes('Shift'), altKey: parts.includes('Alt') });
  }
  return list;
}
