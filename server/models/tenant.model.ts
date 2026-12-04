import mongoose, { Schema } from 'mongoose';

export interface TenantDoc {
  tenantId: string;
  name: string;
  collegeName: string;
  domains: string[];
  active: boolean;
  config: {
    handoverWindowMinMinutes: number;
    handoverWindowMaxDays: number;
    maxPhotosPerListing: number;
  };
  createdAt: Date;
  updatedAt: Date;
}

const tenantSchema = new Schema<TenantDoc>(
  {
    tenantId: { type: String, required: true, unique: true, immutable: true },
    name: { type: String, required: true },
    collegeName: { type: String, required: true },
    domains: { type: [String], required: true, default: [] },
    active: { type: Boolean, required: true, default: true },
    config: {
      handoverWindowMinMinutes: { type: Number, required: true, default: 15 },
      handoverWindowMaxDays: { type: Number, required: true, default: 30 },
      maxPhotosPerListing: { type: Number, required: true, default: 5 },
    },
  },
  { timestamps: true, versionKey: false }
);

tenantSchema.index({ domains: 1, active: 1 });

export const TenantModel =
  (mongoose.models.Tenant as mongoose.Model<TenantDoc>) ||
  mongoose.model<TenantDoc>('Tenant', tenantSchema);
