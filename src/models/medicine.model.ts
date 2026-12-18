import mongoose, { Document, Model, Schema } from "mongoose";

export interface IMedicineCatalog extends Document {
  name: string;
  genericName?: string;
  classes: string[];
  uses: string[];
  sideEffects: string[];
  source: "seed" | "openfda" | "rxnav";
}

const medicineCatalogSchema = new Schema<IMedicineCatalog>(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    genericName: {
      type: String,
      trim: true,
    },
    classes: {
      type: [String],
      default: [],
      index: true,
    },
    uses: {
      type: [String],
      default: [],
      index: true,
    },
    sideEffects: {
      type: [String],
      default: [],
    },
    source: {
      type: String,
      enum: ["seed", "openfda", "rxnav"],
      default: "seed",
    },
  },
  {
    timestamps: true,
  }
);

medicineCatalogSchema.index({
  name: "text",
  genericName: "text",
  uses: "text",
  classes: "text",
});

export const MedicineCatalog: Model<IMedicineCatalog> =
  (mongoose.models.MedicineCatalog as Model<IMedicineCatalog>) ||
  mongoose.model<IMedicineCatalog>("MedicineCatalog", medicineCatalogSchema);
