import mongoose, { Schema } from 'mongoose';
import type { AccountStatus, UserRole, VerificationStatus } from '../types.ts';

export interface UserDoc {
  id: string;
  tenantId: string;
  name: string;
  email: string;
  passwordHash: string;
  role: UserRole;
  accountStatus: AccountStatus;
  blockedReason?: string;
  blockedAt?: Date;
  verificationStatus: VerificationStatus;
  college: string;
  phone?: string;
  avatarUrl?: string;
  enrolmentNumber?: string;
  course?: string;
  yearOfStudy?: number;
  graduationYear?: number;
  showCoursePublicly: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const userSchema = new Schema<UserDoc>(
  {
    id: { type: String, required: true },
    tenantId: { type: String, required: true, immutable: true },
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true },
    role: { type: String, enum: ['student', 'admin'], required: true, default: 'student' },
    accountStatus: { type: String, enum: ['active', 'blocked'], required: true, default: 'active' },
    blockedReason: { type: String },
    blockedAt: { type: Date },
    verificationStatus: {
      type: String,
      enum: ['not_submitted', 'pending', 'verified', 'rejected'],
      required: true,
      default: 'not_submitted',
    },
    college: { type: String, required: true },
    phone: { type: String },
    avatarUrl: { type: String },
    enrolmentNumber: { type: String },
    course: { type: String },
    yearOfStudy: { type: Number },
    graduationYear: { type: Number },
    showCoursePublicly: { type: Boolean, required: true, default: true },
    createdAt: { type: Date, default: () => new Date() },
  },
  { timestamps: true, versionKey: false }
);

userSchema.index({ tenantId: 1, id: 1 }, { unique: true });
userSchema.index({ tenantId: 1, email: 1 }, { unique: true });
userSchema.index({ tenantId: 1, role: 1, accountStatus: 1, verificationStatus: 1 });

export const UserModel =
  (mongoose.models.User as mongoose.Model<UserDoc>) ||
  mongoose.model<UserDoc>('User', userSchema);

export interface SessionDoc {
  sid: string;
  tenantId: string;
  userId: string;
  csrfToken: string;
  createdAt: Date;
  expiresAt: Date;
}

const sessionSchema = new Schema<SessionDoc>(
  {
    sid: { type: String, required: true, unique: true },
    tenantId: { type: String, required: true, immutable: true },
    userId: { type: String, required: true },
    csrfToken: { type: String, required: true },
    createdAt: { type: Date, required: true, default: () => new Date() },
    expiresAt: { type: Date, required: true },
  },
  { versionKey: false }
);

sessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
sessionSchema.index({ tenantId: 1, userId: 1 });

export const SessionModel =
  (mongoose.models.Session as mongoose.Model<SessionDoc>) ||
  mongoose.model<SessionDoc>('Session', sessionSchema);
