import type { IconName } from '../components/ui';

export function subjectIconName(subjectName?: string | null): IconName {
  const n = (subjectName ?? '').toLowerCase();
  if (/matematika|aljabar|kalkulus|statistika|aritmatika|ekonomi|akuntansi/.test(n)) return 'calculator';
  if (/fisika|kimia|biologi|ipa|sains/.test(n)) return 'atom';
  if (/geografi|sejarah|ips|sosiologi|pkn|kewarganegaraan/.test(n)) return 'globe';
  if (/bahasa|sastra|indonesia|inggris|menulis/.test(n)) return 'pen';
  return 'book';
}
