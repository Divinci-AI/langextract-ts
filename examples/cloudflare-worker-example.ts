/**
 * Cloudflare Workers AI extraction example.
 *
 * Run with:
 *   CF_API_TOKEN=your-token CF_ACCOUNT_ID=your-id npx tsx examples/cloudflare-worker-example.ts
 */

import { extract } from "../src/index";

async function main() {
  const result = await extract(
    "Romeo professes his love for Juliet in the famous balcony scene. " +
    "Meanwhile, Mercutio and Tybalt duel in the streets of Verona.",
    {
      promptDescription: "Extract all characters and locations mentioned.",
      examples: [
        {
          text: "Hamlet speaks to Horatio in the castle of Elsinore.",
          extractions: [
            { extractionClass: "character", text: "Hamlet" },
            { extractionClass: "character", text: "Horatio" },
            { extractionClass: "location", text: "Elsinore" },
          ],
        },
      ],
      modelId: "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
      apiKey: process.env.CF_API_TOKEN,
      accountId: process.env.CF_ACCOUNT_ID,
    },
  );

  console.warn("Extractions found:", result.extractions?.length ?? 0);
  for (const ext of result.extractions ?? []) {
    console.warn(
      `  [${ext.extractionClass}] "${ext.text}" at ${ext.charInterval?.startPos}-${ext.charInterval?.endPos}`,
    );
  }
}

main().catch(console.error);
