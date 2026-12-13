import { Schema } from 'mongoose';

export interface IAddressDetails {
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

export const addressDetailsFields = {
  formattedAddress: { type: String, trim: true, maxlength: 500 },
  label: { type: String, trim: true, maxlength: 50 },
  houseNumber: { type: String, trim: true, maxlength: 100 },
  street: { type: String, trim: true, maxlength: 250 },
  line1: { type: String, required: true, trim: true, minlength: 3, maxlength: 250 },
  line2: { type: String, trim: true, maxlength: 250 },
  landmark: { type: String, trim: true, maxlength: 250 },
  city: { type: String, trim: true, maxlength: 100 },
  state: { type: String, trim: true, maxlength: 100 },
  postalCode: { type: String, trim: true, maxlength: 20 },
  country: { type: String, trim: true, maxlength: 100 },
  latitude: { type: Number, min: -90, max: 90 },
  longitude: { type: Number, min: -180, max: 180 },
};

export const addressDetailsSchema = new Schema<IAddressDetails>(addressDetailsFields, { _id: false });
