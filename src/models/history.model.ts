import mongoose, { Document, Model, Schema } from "mongoose";

export interface IMedicineEntry {
  id: number;
  name: string;
  confidence: number;
  possibleMatches?: string[];
  dosage?: string | null;
  frequency?: string | null;
  duration?: string | null;
  instructions?: string[];
  warnings?: string[];
  category?: string | null;
  timeOfDay?: "morning" | "afternoon" | "evening" | "night" | "multiple" | null;
  withFood?: boolean | null;
  withWater?: boolean | null;
}

export interface ITestEntry {
  name: string;
  value: number | string;
  unit: string;
  normalRange?: {
    min?: number | null;
    max?: number | null;
  };
  critical?: boolean;
  trend?: string;
  percentile?: number | null;
  lastUpdated?: Date | string;
  category?: string;
  interpretation?: string;
}

export interface IHistory extends Document {
  userId: mongoose.Types.ObjectId;
  type: "prescription" | "medical-test";
  fileName: string;
  uploadedAt: Date;
  results: {
    medicines?: IMedicineEntry[];
    tests?: ITestEntry[];
  };
}

const medicineSubSchema = new Schema<IMedicineEntry>(
  {
    id: { type: Number, required: true },
    name: { type: String, required: true },
    confidence: { type: Number, required: true, min: 0, max: 1 },
    possibleMatches: [{ type: String }],
    dosage: { type: String, default: null },
    frequency: { type: String, default: null },
    duration: { type: String, default: null },
    instructions: [{ type: String }],
    warnings: [{ type: String }],
    category: { type: String, default: null },
    timeOfDay: {
      type: String,
      enum: ["morning", "afternoon", "evening", "night", "multiple", null],
      default: null,
    },
    withFood: { type: Boolean, default: null },
    withWater: { type: Boolean, default: null },
  },
  { _id: false }
);

const testSubSchema = new Schema<ITestEntry>(
  {
    name: { type: String, required: true },
    value: { type: Schema.Types.Mixed, required: true },
    unit: { type: String, default: "" },
    normalRange: {
      min: { type: Number, default: null },
      max: { type: Number, default: null },
    },
    critical: { type: Boolean, default: false },
    trend: { type: String, default: "No trend data" },
    percentile: { type: Number, default: null },
    lastUpdated: { type: Date, default: Date.now },
    category: { type: String, default: "General Test" },
    interpretation: { type: String, default: "" },
  },
  { _id: false }
);

const historySchema = new Schema<IHistory>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    type: {
      type: String,
      enum: ["prescription", "medical-test"],
      required: true,
    },
    fileName: {
      type: String,
      required: true,
      trim: true,
    },
    uploadedAt: {
      type: Date,
      default: Date.now,
    },
    results: {
      medicines: { type: [medicineSubSchema], default: undefined },
      tests: { type: [testSubSchema], default: undefined },
    },
  },
  {
    timestamps: true,
  }
);

historySchema.index({ userId: 1, type: 1, uploadedAt: -1 });

export const History: Model<IHistory> =
  (mongoose.models.History as Model<IHistory>) ||
  mongoose.model<IHistory>("History", historySchema);
