import mongoose, { Schema } from 'mongoose';
import type { BundleItem, ListingCondition, ListingStatus, ListingType } from '../types.ts';

export interface CategoryDoc {
  id: string;
  tenantId: string;
  name: string;
  normalizedName: string;
  active: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const categorySchema = new Schema<CategoryDoc>(
  {
    id: { type: String, required: true },
    tenantId: { type: String, required: true, immutable: true },
    name: { type: String, required: true, trim: true },
    normalizedName: { type: String, required: true, lowercase: true, trim: true },
    active: { type: Boolean, required: true, default: true },
    createdAt: { type: Date, default: () => new Date() },
  },
  { timestamps: true, versionKey: false }
);

categorySchema.index({ tenantId: 1, id: 1 }, { unique: true });
categorySchema.index({ tenantId: 1, normalizedName: 1 }, { unique: true });

export const CategoryModel =
  (mongoose.models.Category as mongoose.Model<CategoryDoc>) ||
  mongoose.model<CategoryDoc>('Category', categorySchema);

export interface ListingDoc {
  id: string;
  tenantId: string;
  sellerId: string;
  title: string;
  description: string;
  categoryId: string;
  listingType: ListingType;
  condition: ListingCondition;
  price?: number;
  originalPrice?: number;
  exchangeWanted?: string;
  pickupArea: string;
  images: string[];
  isClearance: boolean;
  graduationYear?: number;
  isBundle: boolean;
  bundleItems: BundleItem[];
  status: ListingStatus;
  moderationReason?: string;
  moderatedBy?: string;
  moderatedAt?: Date;
  withdrawReason?: string;
  viewsCount: number;
  favoritesCount: number;
  createdAt: Date;
  updatedAt: Date;
}

const bundleItemSchema = new Schema<BundleItem>(
  {
    id: { type: String, required: true },
    name: { type: String, required: true },
    quantity: { type: Number, required: true },
    condition: { type: String, enum: ['New', 'Like New', 'Good', 'Fair'], required: true },
    notes: { type: String },
  },
  { _id: false }
);

const listingSchema = new Schema<ListingDoc>(
  {
    id: { type: String, required: true },
    tenantId: { type: String, required: true, immutable: true },
    sellerId: { type: String, required: true },
    title: { type: String, required: true, trim: true },
    description: { type: String, required: true, trim: true },
    categoryId: { type: String, required: true },
    listingType: { type: String, enum: ['sell', 'donate', 'exchange'], required: true },
    condition: { type: String, enum: ['New', 'Like New', 'Good', 'Fair'], required: true },
    price: { type: Number },
    originalPrice: { type: Number },
    exchangeWanted: { type: String },
    pickupArea: { type: String, required: true, trim: true },
    images: { type: [String], required: true },
    isClearance: { type: Boolean, required: true, default: false },
    graduationYear: { type: Number },
    isBundle: { type: Boolean, required: true, default: false },
    bundleItems: { type: [bundleItemSchema], required: true, default: [] },
    status: {
      type: String,
      enum: ['pending_approval', 'approved', 'rejected', 'reserved', 'completed', 'withdrawn', 'removed'],
      required: true,
      default: 'pending_approval',
    },
    moderationReason: { type: String },
    moderatedBy: { type: String },
    moderatedAt: { type: Date },
    withdrawReason: { type: String },
    viewsCount: { type: Number, required: true, default: 0 },
    favoritesCount: { type: Number, required: true, default: 0 },
    createdAt: { type: Date, default: () => new Date() },
    updatedAt: { type: Date, default: () => new Date() },
  },
  { versionKey: false }
);

listingSchema.index({ tenantId: 1, id: 1 }, { unique: true });
listingSchema.index({ tenantId: 1, status: 1, createdAt: -1 });
listingSchema.index({ tenantId: 1, status: 1, categoryId: 1, listingType: 1, condition: 1 });
listingSchema.index({ tenantId: 1, isClearance: 1, status: 1 });
listingSchema.index({ tenantId: 1, sellerId: 1, updatedAt: -1 });

export const ListingModel =
  (mongoose.models.Listing as mongoose.Model<ListingDoc>) ||
  mongoose.model<ListingDoc>('Listing', listingSchema);
