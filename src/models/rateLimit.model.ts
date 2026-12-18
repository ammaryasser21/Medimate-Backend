import mongoose, { Document, Model, Schema } from "mongoose";

export interface IRateLimitBucket extends Document {
  key: string;
  count: number;
  expiresAt: Date;
}

const rateLimitSchema = new Schema<IRateLimitBucket>(
  {
    key: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    count: {
      type: Number,
      required: true,
      default: 0,
    },
    expiresAt: {
      type: Date,
      required: true,
    },
  },
  {
    versionKey: false,
  }
);

// Automatically delete expired rate-limit buckets in MongoDB
rateLimitSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const RateLimitBucket: Model<IRateLimitBucket> =
  (mongoose.models.RateLimitBucket as Model<IRateLimitBucket>) ||
  mongoose.model<IRateLimitBucket>("RateLimitBucket", rateLimitSchema);
