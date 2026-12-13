import Constants from 'expo-constants';

const extraSupportPhone = Constants.expoConfig?.extra?.supportPhone;
const configuredSupportPhone =
  process.env.EXPO_PUBLIC_SUPPORT_PHONE?.trim() ||
  (typeof extraSupportPhone === 'string' ? extraSupportPhone.trim() : '');
const supportPhoneDigits = configuredSupportPhone.replace(/\D/g, '');
const hasValidSupportPhone = /^\d{7,15}$/.test(supportPhoneDigits);

export const SUPPORT_PHONE = hasValidSupportPhone
  ? `${configuredSupportPhone.startsWith('+') ? '+' : ''}${supportPhoneDigits}`
  : '';
export const SUPPORT_PHONE_URI = SUPPORT_PHONE ? `tel:${SUPPORT_PHONE}` : '';
export const SUPPORT_WHATSAPP_URI = SUPPORT_PHONE ? `https://wa.me/${supportPhoneDigits}` : '';
