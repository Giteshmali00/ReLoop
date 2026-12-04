import mongoose, { Schema } from 'mongoose';
import type { HandoverPlan, HandoverStatus, RequestStatus } from '../types.ts';

export interface RequestDoc {
  id: string;
  tenantId: string;
  listingId: string;
  buyerId: string;
  sellerId: string;
  requestType: 'buy' | 'claim' | 'exchange';
  offerPrice?: number;
  exchangeOffer?: string;
  message: string;
  status: RequestStatus;
  decisionReason?: string;
  closeReason?: string;
  createdAt: Date;
  updatedAt: Date;
}

const requestSchema = new Schema<RequestDoc>(
  {
    id: { type: String, required: true },
    tenantId: { type: String, required: true, immutable: true },
    listingId: { type: String, required: true },
    buyerId: { type: String, required: true },
    sellerId: { type: String, required: true },
    requestType: { type: String, enum: ['buy', 'claim', 'exchange'], required: true },
    offerPrice: { type: Number },
    exchangeOffer: { type: String },
    message: { type: String, required: true },
    status: {
      type: String,
      enum: ['pending', 'accepted', 'rejected', 'cancelled', 'closed', 'completed'],
      required: true,
      default: 'pending',
    },
    decisionReason: { type: String },
    closeReason: { type: String },
    createdAt: { type: Date, default: () => new Date() },
    updatedAt: { type: Date, default: () => new Date() },
  },
  { versionKey: false }
);

requestSchema.index({ tenantId: 1, id: 1 }, { unique: true });
requestSchema.index(
  { tenantId: 1, listingId: 1, buyerId: 1 },
  {
    unique: true,
    partialFilterExpression: { status: { $in: ['pending', 'accepted'] } },
  }
);
requestSchema.index({ tenantId: 1, listingId: 1, status: 1 });
requestSchema.index({ tenantId: 1, buyerId: 1, createdAt: -1 });
requestSchema.index({ tenantId: 1, sellerId: 1, status: 1 });

export const RequestModel =
  (mongoose.models.Request as mongoose.Model<RequestDoc>) ||
  mongoose.model<RequestDoc>('Request', requestSchema);

export interface HandoverDoc {
  id: string;
  code: string;
  tenantId: string;
  listingId: string;
  requestId: string;
  sellerId: string;
  buyerId: string;
  status: HandoverStatus;
  plan?: {
    location: string;
    scheduledAt: Date;
    note?: string;
    proposedBy: string;
    proposedAt: Date;
    confirmedBy?: string;
    confirmedAt?: Date;
  };
  sellerConfirmedAt?: Date;
  buyerConfirmedAt?: Date;
  completedAt?: Date;
  completedBy?: 'mutual' | 'admin_force';
  planSkipped?: boolean;
  closeReason?: string;
  closedBy?: string;
  adminForceNote?: string;
  createdAt: Date;
  updatedAt: Date;
}

const handoverPlanSchema = new Schema<NonNullable<HandoverDoc['plan']>>(
  {
    location: { type: String, required: true },
    scheduledAt: { type: Date, required: true },
    note: { type: String },
    proposedBy: { type: String, required: true },
    proposedAt: { type: Date, required: true },
    confirmedBy: { type: String },
    confirmedAt: { type: Date },
  },
  { _id: false }
);

const handoverSchema = new Schema<HandoverDoc>(
  {
    id: { type: String, required: true },
    code: { type: String, required: true },
    tenantId: { type: String, required: true, immutable: true },
    listingId: { type: String, required: true },
    requestId: { type: String, required: true },
    sellerId: { type: String, required: true },
    buyerId: { type: String, required: true },
    status: {
      type: String,
      enum: ['awaiting_plan', 'planned', 'completed', 'cancelled', 'failed'],
      required: true,
      default: 'awaiting_plan',
    },
    plan: { type: handoverPlanSchema },
    sellerConfirmedAt: { type: Date },
    buyerConfirmedAt: { type: Date },
    completedAt: { type: Date },
    completedBy: { type: String, enum: ['mutual', 'admin_force'] },
    planSkipped: { type: Boolean },
    closeReason: { type: String },
    closedBy: { type: String },
    adminForceNote: { type: String },
    createdAt: { type: Date, default: () => new Date() },
    updatedAt: { type: Date, default: () => new Date() },
  },
  { versionKey: false }
);

handoverSchema.index({ tenantId: 1, id: 1 }, { unique: true });
handoverSchema.index(
  { tenantId: 1, listingId: 1 },
  {
    unique: true,
    partialFilterExpression: { status: { $in: ['awaiting_plan', 'planned'] } },
  }
);
handoverSchema.index({ tenantId: 1, sellerId: 1, updatedAt: -1 });
handoverSchema.index({ tenantId: 1, buyerId: 1, updatedAt: -1 });

export const HandoverModel =
  (mongoose.models.Handover as mongoose.Model<HandoverDoc>) ||
  mongoose.model<HandoverDoc>('Handover', handoverSchema);

export type { HandoverPlan };
