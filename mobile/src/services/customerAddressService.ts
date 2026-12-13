import { API_URL } from '../config/api';
import { fetchWithAuth } from './authService';

export interface AddressDetails {
  formattedAddress?: string;
  label?: string;
  houseNumber?: string;
  street?: string;
  line1: string;
  line2?: string;
  landmark?: string;
  city?: string;
  state?: string;
  postalCode?: string;
  country?: string;
  latitude?: number;
  longitude?: number;
}

export interface SavedAddress extends AddressDetails {
  id: string;
  isDefault?: boolean;
}

export type CustomerAddressInput = AddressDetails & {
  id?: string;
  isDefault?: boolean;
};

const parseResponse = async (response: Response) => {
  try {
    return await response.json();
  } catch {
    return {};
  }
};

export const formatAddress = (address: Partial<AddressDetails>) => {
  if (address.formattedAddress?.trim()) return address.formattedAddress.trim();
  return [
    address.line1,
    address.line2,
    address.landmark,
    address.city,
    address.state,
    address.postalCode,
    address.country,
  ].filter((part) => typeof part === 'string' && part.trim()).join(', ');
};

export const fetchSavedAddresses = async (): Promise<SavedAddress[]> => {
  const response = await fetchWithAuth(`${API_URL}/auth/profile`);
  const payload = await parseResponse(response);
  if (!response.ok) {
    throw new Error(payload.message || 'Unable to load saved addresses');
  }
  return Array.isArray(payload.data?.addresses) ? payload.data.addresses as SavedAddress[] : [];
};

export const saveCustomerAddress = async (address: CustomerAddressInput): Promise<SavedAddress[]> => {
  const current = await fetchSavedAddresses();
  const addressKey = [address.line1, address.line2, address.city, address.state, address.postalCode]
    .map((value) => String(value ?? '').trim().toLowerCase())
    .join('|');
  const matchingAddress = address.id
    ? current.find((item) => item.id === address.id)
    : current.find((item) => [item.line1, item.line2, item.city, item.state, item.postalCode]
      .map((value) => String(value ?? '').trim().toLowerCase())
      .join('|') === addressKey);
  const id = address.id ?? matchingAddress?.id ?? `address-${Date.now()}`;
  if (!matchingAddress && current.length >= 10) {
    throw new Error('You can save up to 10 addresses. Remove one before adding another.');
  }

  const makeDefault = address.isDefault ?? (!current.length || Boolean(matchingAddress?.isDefault));
  const next = current
    .filter((item) => item.id !== id)
    .map((item) => makeDefault ? { ...item, isDefault: false } : item);
  next.push({ ...address, id, isDefault: makeDefault });

  const response = await fetchWithAuth(`${API_URL}/auth/profile`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ addresses: next }),
  });
  const payload = await parseResponse(response);
  if (!response.ok) {
    throw new Error(payload.message || 'Unable to save address');
  }
  return Array.isArray(payload.data?.addresses) ? payload.data.addresses as SavedAddress[] : next;
};
