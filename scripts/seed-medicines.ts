import dotenv from "dotenv";
import fs from "fs";
import path from "path";
import mongoose from "mongoose";
import { connectDB } from "../src/config/db";
import { MedicineCatalog } from "../src/models/medicine.model";

dotenv.config();

interface SeedMedicine {
  name: string;
  genericName?: string;
  classes: string[];
  uses: string[];
  sideEffects: string[];
  source: "seed";
}

const CURATED_MEDICINES: SeedMedicine[] = [
  {
    name: "Amoxicillin 500mg",
    genericName: "Amoxicillin",
    classes: ["Antibiotic", "Penicillin"],
    uses: ["Bacterial infections", "Ear infection", "Strep throat", "Pneumonia"],
    sideEffects: ["Nausea", "Diarrhea", "Skin rash"],
    source: "seed",
  },
  {
    name: "Augmentin 625mg",
    genericName: "Amoxicillin / Clavulanate",
    classes: ["Antibiotic", "Penicillin"],
    uses: ["Sinusitis", "Respiratory tract infections", "Urinary tract infections"],
    sideEffects: ["Diarrhea", "Stomach upset", "Nausea", "Rash"],
    source: "seed",
  },
  {
    name: "Azithromycin 500mg",
    genericName: "Azithromycin",
    classes: ["Antibiotic", "Macrolide"],
    uses: ["Respiratory infections", "Bronchitis", "Skin infections"],
    sideEffects: ["Diarrhea", "Abdominal pain", "Nausea"],
    source: "seed",
  },
  {
    name: "Clarithromycin 500mg",
    genericName: "Clarithromycin",
    classes: ["Antibiotic", "Macrolide"],
    uses: ["Bacterial infections", "H. pylori eradication", "Pneumonia"],
    sideEffects: ["Metallic taste", "Nausea", "Diarrhea", "QT prolongation"],
    source: "seed",
  },
  {
    name: "Ciprofloxacin 500mg",
    genericName: "Ciprofloxacin",
    classes: ["Antibiotic", "Fluoroquinolone"],
    uses: ["Urinary tract infections", "Bacterial diarrhea", "Bone infections"],
    sideEffects: ["Nausea", "Dizziness", "Photosensitivity", "Tendon irritation"],
    source: "seed",
  },
  {
    name: "Paracetamol 500mg (Acetaminophen)",
    genericName: "Acetaminophen",
    classes: ["Analgesic", "Antipyretic"],
    uses: ["Fever", "Headache", "Mild to moderate pain"],
    sideEffects: ["Rare liver toxicity at high doses", "Nausea"],
    source: "seed",
  },
  {
    name: "Ibuprofen 400mg (Advil)",
    genericName: "Ibuprofen",
    classes: ["NSAID", "Analgesic", "Anti-inflammatory"],
    uses: ["Pain relief", "Inflammation", "Fever", "Arthritis"],
    sideEffects: ["Stomach irritation", "Heartburn", "Kidney strain with prolonged use"],
    source: "seed",
  },
  {
    name: "Aspirin 81mg / 325mg",
    genericName: "Aspirin",
    classes: ["Antiplatelet", "NSAID", "Analgesic"],
    uses: ["Cardiovascular prevention", "Pain relief", "Fever"],
    sideEffects: ["Stomach upset", "Increased bleeding risk", "Heartburn"],
    source: "seed",
  },
  {
    name: "Naproxen 500mg",
    genericName: "Naproxen",
    classes: ["NSAID", "Anti-inflammatory"],
    uses: ["Arthritis", "Muscle pain", "Menstrual cramps"],
    sideEffects: ["Heartburn", "Stomach upset", "Dizziness"],
    source: "seed",
  },
  {
    name: "Simvastatin 20mg",
    genericName: "Simvastatin",
    classes: ["Statin", "Lipid-lowering"],
    uses: ["High cholesterol", "Cardiovascular risk reduction"],
    sideEffects: ["Muscle aches", "Headache", "Elevated liver enzymes"],
    source: "seed",
  },
  {
    name: "Atorvastatin 20mg (Lipitor)",
    genericName: "Atorvastatin",
    classes: ["Statin", "Lipid-lowering"],
    uses: ["High cholesterol", "Heart disease prevention"],
    sideEffects: ["Muscle pain", "Joint pain", "Digestive upset"],
    source: "seed",
  },
  {
    name: "Rosuvastatin 10mg (Crestor)",
    genericName: "Rosuvastatin",
    classes: ["Statin", "Lipid-lowering"],
    uses: ["Hypercholesterolemia", "Cardiovascular prevention"],
    sideEffects: ["Muscle aches", "Headache", "Weakness"],
    source: "seed",
  },
  {
    name: "Warfarin 5mg",
    genericName: "Warfarin",
    classes: ["Anticoagulant", "Blood thinner"],
    uses: ["Blood clot prevention", "Atrial fibrillation", "DVT / PE"],
    sideEffects: ["Bleeding", "Easy bruising"],
    source: "seed",
  },
  {
    name: "Clopidogrel 75mg (Plavix)",
    genericName: "Clopidogrel",
    classes: ["Antiplatelet"],
    uses: ["Stroke prevention", "Heart attack prevention", "Stent maintenance"],
    sideEffects: ["Easy bruising", "Bleeding", "Stomach upset"],
    source: "seed",
  },
  {
    name: "Metformin 500mg / 1000mg",
    genericName: "Metformin",
    classes: ["Antidiabetic", "Biguanide"],
    uses: ["Type 2 diabetes", "Insulin resistance"],
    sideEffects: ["Nausea", "Diarrhea", "Abdominal bloating", "Vitamin B12 deficiency"],
    source: "seed",
  },
  {
    name: "Insulin Glargine (Lantus)",
    genericName: "Insulin Glargine",
    classes: ["Antidiabetic", "Long-acting Insulin"],
    uses: ["Type 1 diabetes", "Type 2 diabetes"],
    sideEffects: ["Hypoglycemia", "Injection site irritation", "Weight gain"],
    source: "seed",
  },
  {
    name: "Empagliflozin 10mg (Jardiance)",
    genericName: "Empagliflozin",
    classes: ["Antidiabetic", "SGLT2 Inhibitor"],
    uses: ["Type 2 diabetes", "Heart failure", "Chronic kidney disease"],
    sideEffects: ["Increased urination", "Urinary tract infection", "Thirst"],
    source: "seed",
  },
  {
    name: "Lisinopril 10mg",
    genericName: "Lisinopril",
    classes: ["Antihypertensive", "ACE Inhibitor"],
    uses: ["High blood pressure", "Heart failure", "Post-heart attack recovery"],
    sideEffects: ["Dry cough", "Dizziness", "Elevated potassium"],
    source: "seed",
  },
  {
    name: "Amlodipine 5mg",
    genericName: "Amlodipine",
    classes: ["Antihypertensive", "Calcium Channel Blocker"],
    uses: ["High blood pressure", "Angina"],
    sideEffects: ["Ankle swelling", "Flushing", "Dizziness"],
    source: "seed",
  },
  {
    name: "Losartan 50mg",
    genericName: "Losartan",
    classes: ["Antihypertensive", "ARB"],
    uses: ["High blood pressure", "Diabetic kidney protection"],
    sideEffects: ["Dizziness", "Fatigue", "Elevated potassium"],
    source: "seed",
  },
  {
    name: "Metoprolol 50mg",
    genericName: "Metoprolol",
    classes: ["Antihypertensive", "Beta Blocker"],
    uses: ["High blood pressure", "Heart rate control", "Angina"],
    sideEffects: ["Fatigue", "Slow heart rate", "Dizziness"],
    source: "seed",
  },
  {
    name: "Omeprazole 20mg",
    genericName: "Omeprazole",
    classes: ["Proton Pump Inhibitor", "Gastrointestinal"],
    uses: ["GERD", "Acid reflux", "Stomach ulcers"],
    sideEffects: ["Headache", "Abdominal pain", "Low magnesium with long-term use"],
    source: "seed",
  },
  {
    name: "Pantoprazole 40mg",
    genericName: "Pantoprazole",
    classes: ["Proton Pump Inhibitor", "Gastrointestinal"],
    uses: ["Acid reflux", "Erosive esophagitis", "Peptic ulcer"],
    sideEffects: ["Headache", "Diarrhea", "Nausea"],
    source: "seed",
  },
  {
    name: "Cetirizine 10mg (Zyrtec)",
    genericName: "Cetirizine",
    classes: ["Antihistamine", "Allergy"],
    uses: ["Allergic rhinitis", "Hives", "Seasonal allergies"],
    sideEffects: ["Mild drowsiness", "Dry mouth", "Fatigue"],
    source: "seed",
  },
  {
    name: "Loratadine 10mg (Claritin)",
    genericName: "Loratadine",
    classes: ["Antihistamine", "Allergy"],
    uses: ["Seasonal allergies", "Hay fever", "Hives"],
    sideEffects: ["Headache", "Dry mouth"],
    source: "seed",
  },
  {
    name: "Albuterol Inhaler (Salbutamol)",
    genericName: "Albuterol",
    classes: ["Bronchodilator", "Respiratory"],
    uses: ["Asthma relief", "COPD bronchospasm"],
    sideEffects: ["Tremor", "Rapid heartbeat", "Nervousness"],
    source: "seed",
  },
  {
    name: "Montelukast 10mg (Singulair)",
    genericName: "Montelukast",
    classes: ["Leukotriene Receptor Antagonist", "Respiratory"],
    uses: ["Asthma maintenance", "Allergic rhinitis"],
    sideEffects: ["Headache", "Abdominal pain", "Mood changes"],
    source: "seed",
  },
  {
    name: "Levothyroxine 50mcg",
    genericName: "Levothyroxine",
    classes: ["Thyroid Hormone", "Endocrine"],
    uses: ["Hypothyroidism", "Thyroid hormone replacement"],
    sideEffects: ["Palpitations if overdosed", "Weight changes", "Insomnia"],
    source: "seed",
  },
  {
    name: "Sertraline 50mg (Zoloft)",
    genericName: "Sertraline",
    classes: ["SSRI", "Antidepressant"],
    uses: ["Depression", "Anxiety disorders", "OCD", "PTSD"],
    sideEffects: ["Nausea", "Insomnia", "Dry mouth", "Dizziness"],
    source: "seed",
  },
  {
    name: "Vitamin D3 1000 IU / 5000 IU",
    genericName: "Cholecalciferol",
    classes: ["Vitamin", "Supplement"],
    uses: ["Vitamin D deficiency", "Bone health", "Immune support"],
    sideEffects: ["Rare hypercalcemia with excessive dosing"],
    source: "seed",
  },
];

async function run() {
  await connectDB();

  let records: SeedMedicine[] = CURATED_MEDICINES;

  // Optional: allow passing a JSON file path (`npm run seed:medicines -- ./data/medicines.json`)
  const customFile = process.argv[2];
  if (customFile) {
    const resolved = path.resolve(process.cwd(), customFile);
    const raw = JSON.parse(fs.readFileSync(resolved, "utf-8")) as Array<{
      NAME?: string;
      name?: string;
      genericName?: string;
      CLASS?: string | string[];
      classes?: string[];
      Uses?: string | string[];
      uses?: string[];
      SIDEEFFECT?: string | string[];
      sideEffects?: string[];
    }>;

    const toArr = (v?: string | string[]): string[] => {
      if (Array.isArray(v)) return v.map((s) => s.trim()).filter(Boolean);
      if (typeof v === "string") {
        return v
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean);
      }
      return [];
    };

    records = raw
      .map((item) => ({
        name: (item.name || item.NAME || "").trim(),
        genericName: item.genericName?.trim(),
        classes: toArr(item.classes ?? item.CLASS),
        uses: toArr(item.uses ?? item.Uses),
        sideEffects: toArr(item.sideEffects ?? item.SIDEEFFECT),
        source: "seed" as const,
      }))
      .filter((r) => r.name.length > 0);

    console.log(`Loaded ${records.length} medicines from ${resolved}`);
  }

  const bulkOps = records.map((med) => ({
    updateOne: {
      filter: { name: med.name },
      update: { $set: med },
      upsert: true,
    },
  }));

  const result = await MedicineCatalog.bulkWrite(bulkOps, { ordered: false });
  console.log(
    `Medicine catalog seeded successfully. Upserted: ${result.upsertedCount}, Modified: ${result.modifiedCount}, Total matched: ${result.matchedCount}`
  );

  await mongoose.disconnect();
}

run().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
