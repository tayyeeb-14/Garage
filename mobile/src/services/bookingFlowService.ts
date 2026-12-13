import { API_URL } from '../config/api';
import { fetchWithAuth } from './authService';
import { fetchPublicServices, PublicService, Vehicle } from './dashboardService';
import { AddressDetails } from './customerAddressService';

interface BookingPayload {
  customer: string;
  vehicle: string;
  services: string[];
  bookingDate: string;
  preferredTime: string;
  pickupRequired: boolean;
  address: string;
  addressDetails?: AddressDetails;
  notes?: string;
}

export interface CreatedBooking {
  _id: string;
  bookingId: string;
  status: string;
  bookingDate: string;
  preferredTime: string;
  vehicle?: string;
  services?: string[];
}

const parsePayload = async (response: Response) => {
  try {
    // NOTE: On some RN runtimes, `response.json()` can be flaky/hang with certain error responses.
    // Using text->JSON keeps error handling reliable and lets us log raw bodies.
    const text = await response.text();
    if (!text) return {};
    try {
      return JSON.parse(text);
    } catch {
      return { raw: text };
    }
  } catch {
    return {};
  }
};

export const fetchServicesForDetails = async (): Promise<PublicService[]> => {
  return fetchPublicServices({ limit: 100, sort: 'featured' });
};

export const fetchVehiclesForBooking = async (): Promise<Vehicle[]> => {
  const response = await fetch(`${API_URL}/vehicles`);
  if (!response.ok) return [];
  const payload = await parsePayload(response);
  return payload.data ?? [];
};

export const getCurrentCustomerId = async (): Promise<string> => {
  const response = await fetchWithAuth(`${API_URL}/auth/profile`, {
    method: 'GET',
    headers: {
      'Content-Type': 'application/json',
    },
  });
  const payload = await parsePayload(response);
  if (!response.ok || !payload?.data?._id) {
    throw new Error(payload?.message || 'Unable to resolve customer profile');
  }
  return payload.data._id as string;
};

export const createBookingRequest = async (payload: BookingPayload): Promise<CreatedBooking> => {
  const response = await fetchWithAuth(`${API_URL}/bookings`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });
  const body = await parsePayload(response);
  if (!response.ok) {
    throw new Error(body?.message || 'Unable to create booking');
  }

  const rawBooking = body.data ?? {};
  const bookingDate =
    rawBooking.bookingDate ??
    rawBooking.serviceDate ??
    rawBooking.scheduledDate ??
    rawBooking.scheduledAt ??
    rawBooking.booking_date ??
    rawBooking.date ??
    rawBooking.bookingDate ??
    '';

  return {
    ...rawBooking,
    bookingDate,
  } as CreatedBooking;
};
