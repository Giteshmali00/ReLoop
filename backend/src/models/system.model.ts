import mongoose, { Schema } from 'mongoose';

export interface NotificationDoc {
  id: string;
  tenantId: string;
  userId: string;
  type: string;
  message: string;
  targetRoute: string;
  read: boolean;
  createdAt: Date;
}

const notificationSchema = new Schema<NotificationDoc>(
  {
    id: { type: String, required: true },
    tenantId: { type: String, required: true, immutable: true },
    userId: { type: String, required: true },
    type: { type: String, required: true },
    message: { type: String, required: true },
    targetRoute: { type: String, required: true },
    read: { type: Boolean, required: true, default: false },
    createdAt: { type: Date, required: true, default: () => new Date() },
  },
  { versionKey: false }
);

notificationSchema.index({ tenantId: 1, id: 1 }, { unique: true });
notificationSchema.index({ tenantId: 1, userId: 1, read: 1, createdAt: -1 });

export const NotificationModel =
  (mongoose.models.Notification as mongoose.Model<NotificationDoc>) ||
  mongoose.model<NotificationDoc>('Notification', notificationSchema);

export interface AuditEventDoc {
  id: string;
  tenantId: string;
  actorId: string;
  actorName: string;
  action: string;
  entityType: string;
  entityId: string;
  summary: string;
  reason?: string;
  correlationId?: string;
  createdAt: Date;
}

const auditEventSchema = new Schema<AuditEventDoc>(
  {
    id: { type: String, required: true },
    tenantId: { type: String, required: true, immutable: true },
    actorId: { type: String, required: true },
    actorName: { type: String, required: true },
    action: { type: String, required: true },
    entityType: { type: String, required: true },
    entityId: { type: String, required: true },
    summary: { type: String, required: true },
    reason: { type: String },
    correlationId: { type: String },
    createdAt: { type: Date, required: true, default: () => new Date() },
  },
  { versionKey: false }
);

auditEventSchema.index({ tenantId: 1, createdAt: -1 });
auditEventSchema.index({ tenantId: 1, entityType: 1, entityId: 1 });

export const AuditEventModel =
  (mongoose.models.AuditEvent as mongoose.Model<AuditEventDoc>) ||
  mongoose.model<AuditEventDoc>('AuditEvent', auditEventSchema);

export interface OutboxJobDoc {
  id: string;
  tenantId: string;
  jobType: 'purge_verification_image' | 'cleanup_orphan_media';
  payload: Record<string, string>;
  status: 'pending' | 'processing' | 'completed' | 'dead_letter';
  attempts: number;
  maxAttempts: number;
  nextAttemptAt: Date;
  lastError?: string;
  createdAt: Date;
  updatedAt: Date;
}

const outboxJobSchema = new Schema<OutboxJobDoc>(
  {
    id: { type: String, required: true, unique: true },
    tenantId: { type: String, required: true, immutable: true },
    jobType: {
      type: String,
      enum: ['purge_verification_image', 'cleanup_orphan_media'],
      required: true,
    },
    payload: { type: Schema.Types.Mixed, required: true },
    status: {
      type: String,
      enum: ['pending', 'processing', 'completed', 'dead_letter'],
      required: true,
      default: 'pending',
    },
    attempts: { type: Number, required: true, default: 0 },
    maxAttempts: { type: Number, required: true, default: 5 },
    nextAttemptAt: { type: Date, required: true, default: () => new Date() },
    lastError: { type: String },
  },
  { timestamps: true, versionKey: false }
);

outboxJobSchema.index({ status: 1, nextAttemptAt: 1 });
outboxJobSchema.index({ tenantId: 1, createdAt: -1 });

export const OutboxJobModel =
  (mongoose.models.OutboxJob as mongoose.Model<OutboxJobDoc>) ||
  mongoose.model<OutboxJobDoc>('OutboxJob', outboxJobSchema);
