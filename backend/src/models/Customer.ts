import mongoose, { Document, Schema } from 'mongoose';

export interface ICustomer extends Document {
  fullName: string;
  email?: string;
  passwordHash?: string;
  phone?: string;
  phoneNormalized?: string;
  phoneVerifiedAt?: Date;
  address?: string;
  addresses?: Array<{
    id: string;
    label?: string;
    line1: string;
    line2?: string;
    city?: string;
    state?: string;
    postalCode?: string;
    isDefault?: boolean;
  }>;
  status: 'active' | 'inactive' | 'blocked';
  createdAt: Date;
  updatedAt: Date;
}

const customerSchema = new Schema<ICustomer>(
  {
    fullName: {
      type: String,
      required: [true, 'Customer name is required'],
      trim: true,
      minlength: [2, 'Name must be at least 2 characters'],
      maxlength: [100, 'Name cannot exceed 100 characters'],
    },
    email: {
      type: String,
      unique: true,
      sparse: true,
      default: undefined,
      lowercase: true,
      trim: true,
      match: [/^\S+@\S+\.\S+$/, 'Please provide a valid email address'],
    },
    passwordHash: {
      type: String,
      minlength: [6, 'Password hash must be at least 6 characters'],
    },
    phone: {
      type: String,
      trim: true,
      match: [/^\+?[0-9\s-]{7,15}$/, 'Please provide a valid phone number'],
    },
    phoneNormalized: {
      type: String,
      unique: true,
      sparse: true,
      index: true,
      default: undefined,
      trim: true,
    },
    phoneVerifiedAt: {
      type: Date,
    },
    address: {
      type: String,
      trim: true,
      maxlength: [250, 'Address cannot exceed 250 characters'],
    },
    addresses: {
      type: [{
        id: { type: String, required: true },
        label: { type: String, trim: true, maxlength: 50 },
        line1: { type: String, required: true, trim: true, maxlength: 250 },
        line2: { type: String, trim: true, maxlength: 250 },
        city: { type: String, trim: true, maxlength: 100 },
        state: { type: String, trim: true, maxlength: 100 },
        postalCode: { type: String, trim: true, maxlength: 20 },
        isDefault: { type: Boolean, default: false },
      }],
      default: undefined,
    },
    status: {
      type: String,
      enum: ['active', 'inactive', 'blocked'],
      default: 'active',
    },
  },
  { timestamps: true }
);

export const Customer = mongoose.model<ICustomer>('Customer', customerSchema);
