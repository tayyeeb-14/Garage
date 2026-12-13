import mongoose, { Document, Schema } from 'mongoose';
import { addressDetailsSchema, IAddressDetails } from './addressDetails.js';

export interface IOrderPart {
  item: mongoose.Types.ObjectId;
  quantity: number;
  price: number;
  name?: string;
  sku?: string;
}

export interface IOrder extends Document {
  orderId: string;
  booking?: mongoose.Types.ObjectId;
  customer: mongoose.Types.ObjectId;
  vehicle?: mongoose.Types.ObjectId;
  services?: mongoose.Types.ObjectId[];
  parts?: IOrderPart[];
  shippingAddress?: string;
  shippingAddressDetails?: IAddressDetails;
  totalAmount: number;
  paymentMethod: 'cash' | 'upi' | 'card';
  paymentStatus: 'pending' | 'paid';
  orderStatus: 'pending' | 'confirmed' | 'in_service' | 'ready_for_pickup' | 'completed' | 'cancelled';
  notes?: string;
  deletedAt?: Date;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const orderSchema = new Schema<IOrder>(
  {
    orderId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    booking: {
      type: Schema.Types.ObjectId,
      ref: 'Booking',
      default: null,
    },
    customer: {
      type: Schema.Types.ObjectId,
      ref: 'Customer',
      required: [true, 'Customer is required'],
    },
    vehicle: {
      type: Schema.Types.ObjectId,
      ref: 'Vehicle',
      default: null,
    },
    services: [{
      type: Schema.Types.ObjectId,
      ref: 'Service',
    }],
    parts: [
      {
        item: {
          type: Schema.Types.ObjectId,
          ref: 'Inventory',
          required: [true, 'Part item is required'],
        },
        quantity: {
          type: Number,
          required: [true, 'Part quantity is required'],
          min: [1, 'Quantity must be at least 1'],
        },
        price: {
          type: Number,
          required: [true, 'Part price is required'],
          min: [0, 'Price cannot be negative'],
        },
        name: {
          type: String,
          trim: true,
        },
        sku: {
          type: String,
          trim: true,
        },
      },
    ],
    shippingAddress: {
      type: String,
      trim: true,
      maxlength: [500, 'Shipping address cannot exceed 500 characters'],
    },
    shippingAddressDetails: {
      type: addressDetailsSchema,
      default: undefined,
    },
    totalAmount: {
      type: Number,
      required: [true, 'Total amount is required'],
      min: [0, 'Total amount cannot be negative'],
    },
    paymentMethod: {
      type: String,
      enum: ['cash', 'upi', 'card'],
      default: 'cash',
    },
    paymentStatus: {
      type: String,
      enum: ['pending', 'paid'],
      default: 'pending',
    },
    orderStatus: {
      type: String,
      enum: ['pending', 'confirmed', 'in_service', 'ready_for_pickup', 'completed', 'cancelled'],
      default: 'pending',
    },
    notes: {
      type: String,
      trim: true,
      maxlength: [1000, 'Notes cannot exceed 1000 characters'],
    },
    deletedAt: {
      type: Date,
      default: undefined,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  { timestamps: true }
);

export const Order = mongoose.model<IOrder>('Order', orderSchema);
