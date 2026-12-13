import assert from 'node:assert/strict';
import { createBookingSchema } from '../validators/bookingValidators.js';
import { createOrderSchema } from '../validators/orderValidators.js';
import { profileUpdateSchema } from '../validators/authValidators.js';
import { AuthRepository } from '../repositories/authRepository.js';
import { CustomerOtpRepository } from '../repositories/customerOtpRepository.js';
import { AuthService } from '../services/authService.js';
import { OtpProvider } from '../services/otpProvider.js';

const location = {
  formattedAddress: '10 Main Street, Pune, Maharashtra 411001, India',
  houseNumber: '10',
  street: 'Main Street',
  line1: '10 Main Street',
  line2: 'Shivajinagar',
  landmark: 'Near City Library',
  city: 'Pune',
  state: 'Maharashtra',
  postalCode: '411001',
  country: 'India',
  latitude: 18.5204,
  longitude: 73.8567,
};

const savedAddress = { id: 'address-1', label: 'Home', isDefault: true, ...location };
assert.equal(profileUpdateSchema.safeParse({ addresses: [savedAddress] }).success, true);
assert.equal(profileUpdateSchema.safeParse({ addresses: [{ ...savedAddress, latitude: 91 }] }).success, false);
assert.equal(profileUpdateSchema.safeParse({ addresses: [{ ...savedAddress, longitude: undefined }] }).success, false);
assert.equal(profileUpdateSchema.safeParse({ addresses: [{ line1: 'Manual address' }] }).success, true);

const booking = {
  vehicle: 'vehicle-1',
  services: ['service-1'],
  bookingDate: '2030-01-02',
  preferredTime: '10:00',
  pickupRequired: false,
  address: location.formattedAddress,
  addressDetails: location,
};
assert.equal(createBookingSchema.safeParse(booking).success, true);
assert.equal(createBookingSchema.safeParse({ ...booking, addressDetails: { ...location, latitude: 91 } }).success, false);
assert.equal(createBookingSchema.safeParse({ ...booking, addressDetails: { ...location, longitude: undefined } }).success, false);

const order = {
  parts: [{ item: 'part-1', quantity: 1 }],
  shippingAddress: location.formattedAddress,
  shippingAddressDetails: location,
};
assert.equal(createOrderSchema.safeParse(order).success, true);
assert.equal(createOrderSchema.safeParse({
  ...order,
  shippingAddressDetails: { ...location, latitude: undefined },
}).success, false);

let updatedCustomerId = '';
let savedAddresses: unknown;
const authRepository = {
  updateCustomer: async (customerId: string, data: Record<string, unknown>) => {
    updatedCustomerId = customerId;
    savedAddresses = data.addresses;
    return data;
  },
} as unknown as AuthRepository;
const otpRepository = {} as CustomerOtpRepository;
const otpProvider: OtpProvider = { send: async () => undefined };
const authService = new AuthService(authRepository, otpRepository, otpProvider);
await authService.updateProfile('customer-1', 'customer', {
  addresses: [
    { ...savedAddress, isDefault: false },
    { id: 'duplicate', label: 'Work', ...location, isDefault: true },
    { id: 'address-2', label: 'Other', line1: 'Another valid address', isDefault: false },
  ],
});
assert.equal(updatedCustomerId, 'customer-1');
assert.equal(Array.isArray(savedAddresses), true);
const normalizedAddresses = savedAddresses as Array<Record<string, unknown>>;
assert.equal(normalizedAddresses.length, 2);
assert.equal(normalizedAddresses.filter((address) => address.isDefault === true).length, 1);
assert.equal(normalizedAddresses[0].latitude, location.latitude);

console.log('Address validation and ownership tests passed');
