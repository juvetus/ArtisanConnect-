export function normalizeInternationalPhone(phone: string) {
  const trimmed = phone.trim();
  if (trimmed.startsWith('+')) return trimmed.slice(1).replace(/\D/g, '');
  if (trimmed.startsWith('00')) return trimmed.slice(2).replace(/\D/g, '');

  const digits = trimmed.replace(/\D/g, '');
  if (digits.startsWith('237')) return digits;
  if (digits.startsWith('0')) return `237${digits.slice(1)}`;
  return `237${digits}`;
}

export function whatsappHref(phone: string | null | undefined, message: string) {
  if (!phone?.trim()) return null;
  const number = normalizeInternationalPhone(phone);
  if (number.length < 9) return null;
  return `https://wa.me/${number}?text=${encodeURIComponent(message)}`;
}

export function prospectingWhatsappHref(phone: string, message: string) {
  const input = phone.trim();
  if (!message.trim() || !/^(?:\+|00)?[0-9][0-9\s().-]*$/.test(input)) return null;
  const number = normalizeInternationalPhone(input);
  if (!/^[1-9]\d{8,14}$/.test(number)) return null;
  if (number.startsWith('237') && !/^237[26]\d{8}$/.test(number)) return null;
  return whatsappHref(input, message);
}

export function prospectingPhoneChoices(sourcePhone: string) {
  const candidates = sourcePhone.split(/[;,/\n]+/).flatMap((part) => {
    const value = part.trim();
    return /^(?:\+?237)?[26]\d{8}(?:\s+(?:\+?237)?[26]\d{8})+$/.test(value) ? value.split(/\s+/) : [value];
  });
  return [...new Set(candidates.map((candidate) => candidate.trim())
    .filter((candidate) => prospectingWhatsappHref(candidate, 'x')))];
}
