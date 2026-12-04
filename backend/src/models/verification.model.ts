import mongoose, { Schema } from 'mongoose';

export interface VerificationDoc {
  id: string;
  tenantId: string;
  userId: string;
  enrolmentNumber: string;
  course: string;
  yearOfStudy: number;
  graduationYear: number;
  consentAccepted: boolean;
  privateImageKey?: string;
  privateImageMime?: string;
  status: 'pending' | 'approved' | 'rejected';
  rejectionReason?: string;
  adminNote?: string;
  decidedBy?: string;
  decidedAt?: Date;
  submittedAt: Date;
  purgedAt?: Date;
}

const verificationSchema = new Schema<VerificationDoc>(
  {
    id: { type: String, required: true },
    tenantId: { type: String, required: true, immutable: true },
    userId: { type: String, required: true },
    enrolmentNumber: { type: String, required: true },
    course: { type: String, required: true },
    yearOfStudy: { type: Number, required: true },
    graduationYear: { type: Number, required: true },
    consentAccepted: { type: Boolean, required: true },
    privateImageKey: { type: String },
    privateImageMime: { type: String },
    status: { type: String, enum: ['pending', 'approved', 'rejected'], required: true, default: 'pending' },
    rejectionReason: { type: String },
    adminNote: { type: String },
    decidedBy: { type: String },
    decidedAt: { type: Date },
    submittedAt: { type: Date, required: true, default: () => new Date() },
    purgedAt: { type: Date },
  },
  { versionKey: false }
);

verificationSchema.index({ tenantId: 1, id: 1 }, { unique: true });
verificationSchema.index(
  { tenantId: 1, userId: 1 },
  { unique: true, partialFilterExpression: { status: 'pending' } }
);
verificationSchema.index({ tenantId: 1, status: 1, submittedAt: -1 });

export const VerificationModel =
  (mongoose.models.Verification as mongoose.Model<VerificationDoc>) ||
  mongoose.model<VerificationDoc>('Verification', verificationSchema);
