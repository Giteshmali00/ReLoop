import mongoose, { Schema } from 'mongoose';
import type { ReportStatus } from '../types.ts';

export interface ReviewDoc {
  id: string;
  tenantId: string;
  handoverId: string;
  listingId: string;
  reviewerId: string;
  revieweeId: string;
  rating: number;
  comment?: string;
  hidden: boolean;
  hideReason?: string;
  moderatedBy?: string;
  createdAt: Date;
  updatedAt: Date;
}

const reviewSchema = new Schema<ReviewDoc>(
  {
    id: { type: String, required: true },
    tenantId: { type: String, required: true, immutable: true },
    handoverId: { type: String, required: true },
    listingId: { type: String, required: true },
    reviewerId: { type: String, required: true },
    revieweeId: { type: String, required: true },
    rating: { type: Number, required: true, min: 1, max: 5 },
    comment: { type: String },
    hidden: { type: Boolean, required: true, default: false },
    hideReason: { type: String },
    moderatedBy: { type: String },
    createdAt: { type: Date, default: () => new Date() },
  },
  { timestamps: true, versionKey: false }
);

reviewSchema.index({ tenantId: 1, id: 1 }, { unique: true });
reviewSchema.index({ tenantId: 1, handoverId: 1, reviewerId: 1 }, { unique: true });
reviewSchema.index({ tenantId: 1, revieweeId: 1, hidden: 1 });

export const ReviewModel =
  (mongoose.models.Review as mongoose.Model<ReviewDoc>) ||
  mongoose.model<ReviewDoc>('Review', reviewSchema);

export interface FavoriteDoc {
  id: string;
  tenantId: string;
  userId: string;
  listingId: string;
  createdAt: Date;
}

const favoriteSchema = new Schema<FavoriteDoc>(
  {
    id: { type: String, required: true },
    tenantId: { type: String, required: true, immutable: true },
    userId: { type: String, required: true },
    listingId: { type: String, required: true },
    createdAt: { type: Date, required: true, default: () => new Date() },
  },
  { versionKey: false }
);

favoriteSchema.index({ tenantId: 1, userId: 1, listingId: 1 }, { unique: true });
favoriteSchema.index({ tenantId: 1, listingId: 1 });

export const FavoriteModel =
  (mongoose.models.Favorite as mongoose.Model<FavoriteDoc>) ||
  mongoose.model<FavoriteDoc>('Favorite', favoriteSchema);

export interface ReportDoc {
  id: string;
  code: string;
  tenantId: string;
  listingId: string;
  reporterId: string;
  reason: string;
  detail?: string;
  status: ReportStatus;
  resolutionNote?: string;
  resolvedBy?: string;
  resolvedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const reportSchema = new Schema<ReportDoc>(
  {
    id: { type: String, required: true },
    code: { type: String, required: true },
    tenantId: { type: String, required: true, immutable: true },
    listingId: { type: String, required: true },
    reporterId: { type: String, required: true },
    reason: { type: String, required: true },
    detail: { type: String },
    status: { type: String, enum: ['open', 'dismissed', 'action_taken'], required: true, default: 'open' },
    resolutionNote: { type: String },
    resolvedBy: { type: String },
    resolvedAt: { type: Date },
    createdAt: { type: Date, default: () => new Date() },
  },
  { timestamps: true, versionKey: false }
);

reportSchema.index({ tenantId: 1, id: 1 }, { unique: true });
reportSchema.index(
  { tenantId: 1, listingId: 1, reporterId: 1 },
  { unique: true, partialFilterExpression: { status: 'open' } }
);
reportSchema.index({ tenantId: 1, status: 1, createdAt: -1 });

export const ReportModel =
  (mongoose.models.Report as mongoose.Model<ReportDoc>) ||
  mongoose.model<ReportDoc>('Report', reportSchema);
