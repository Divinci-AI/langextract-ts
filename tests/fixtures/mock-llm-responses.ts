/**
 * Pre-computed LLM responses for testing the extraction pipeline
 * without network calls.
 */

export const MEDICATION_EXTRACTION_RESPONSE = JSON.stringify({
  extractions: [
    {
      medication: "Aspirin",
      medication_attributes: { dosage: "81mg", frequency: "daily" },
    },
    {
      medication: "Lisinopril",
      medication_attributes: { dosage: "10mg", frequency: "once daily" },
    },
  ],
});

export const CHARACTER_EXTRACTION_RESPONSE = JSON.stringify({
  extractions: [
    {
      character: "Romeo",
      character_attributes: { emotional_state: "wonder" },
    },
  ],
});

export const EMPTY_EXTRACTION_RESPONSE = JSON.stringify({
  extractions: [],
});

export const MEDICAL_TEXT = "The patient takes Aspirin 81mg daily for heart health. She also takes Lisinopril 10mg once daily for blood pressure.";

export const SHAKESPEARE_TEXT = "ROMEO. But soft! What light through yonder window breaks? It is the east, and Juliet is the sun.";
