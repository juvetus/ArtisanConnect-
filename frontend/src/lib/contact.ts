export const CONTACT_PHONE = '+237 651 064 803';
export const CONTACT_PHONE_HREF = 'tel:+237651064803';

const whatsappNumber = process.env.NEXT_PUBLIC_WHATSAPP_NUMBER?.trim() || '237651064803';
export const CONTACT_WHATSAPP_HREF = `https://wa.me/${whatsappNumber.replace(/\D/g, '')}`;
