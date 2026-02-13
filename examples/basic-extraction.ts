/**
 * Basic extraction example using Gemini Flash.
 *
 * Run with:
 *   GOOGLE_API_KEY=your-key npx tsx examples/basic-extraction.ts
 */

import { extract } from "../src/index";

async function main() {
  const result = await extract(
    "The patient takes Aspirin 81mg daily for heart health. " +
    "She also uses Metformin 500mg twice daily for diabetes management.",
    {
      promptDescription: "Extract all medications with their dosage and frequency.",
      examples: [
        {
          text: "She takes Lisinopril 10mg once daily.",
          extractions: [
            {
              extractionClass: "medication",
              text: "Lisinopril",
              attributes: { dosage: "10mg", frequency: "once daily" },
            },
          ],
        },
      ],
      modelId: "gemini-2.0-flash",
      apiKey: process.env.GOOGLE_API_KEY,
    },
  );

  console.warn("Extractions found:", result.extractions?.length ?? 0);
  for (const ext of result.extractions ?? []) {
    console.warn(
      `  [${ext.extractionClass}] "${ext.text}" at ${ext.charInterval?.startPos}-${ext.charInterval?.endPos}`,
      ext.attributes ? `attrs: ${JSON.stringify(ext.attributes)}` : "",
    );
  }
}

main().catch(console.error);
