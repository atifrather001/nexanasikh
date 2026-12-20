import { unicodeName } from 'unicode-name';

const WHITESPACE_OR_CONTROL = /[\s\u0000-\u001f]/;

export function toUnicodeNames(text: string): string {
  const pieces: string[] = [];
  for (const char of Array.from(text)) {
    if (WHITESPACE_OR_CONTROL.test(char)) {
      pieces.push(char === '\n' ? '\n' : char);
      continue;
    }
    let name = '';
    try {
      name = unicodeName(char) || char;
    } catch {
      name = char;
    }
    pieces.push(name);
  }
  return pieces
    .join(' ')
    .replace(/ ?\n ?/g, '\n')
    .replace(/ {2,}/g, ' ');
}

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

export function base64ToBytes(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

export function countOccurrences(source: string, search: string): number {
  if (!search) return 0;
  let count = 0;
  let index = 0;
  while (index !== -1) {
    index = source.indexOf(search, index);
    if (index === -1) break;
    count += 1;
    index += search.length;
  }
  return count;
}
