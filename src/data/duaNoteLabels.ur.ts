/**
 * The OpenDua dataset keeps its variant labels and short instructions in
 * English. The Urdu panel already shows Urdu chapter and entry titles, so these
 * structural labels are translated too. Full dua translations and the longer
 * explanatory notes remain the dataset's own text.
 */
const URDU_NOTES: Record<string, string> = {
  "Religion, life, and outcome wording": "دین، زندگی اور انجام سے متعلق الفاظ",
  "Immediate and later wording": "فوری اور بعد کے الفاظ",
  Morning: "صبح",
  Evening: "شام",
  "Primary supplication": "بنیادی دعا",
  "Alternative supplication": "متبادل دعا",
  "Primary condolence": "بنیادی تعزیت",
  "Alternative condolence": "متبادل تعزیت",
  "Before eating": "کھانے سے پہلے",
  "If you forgot": "اگر بھول جائیں",
  "For food": "کھانے کے لیے",
  "For milk": "دودھ کے لیے",
  "When setting out": "سفر شروع کرتے وقت",
  "When returning": "واپس آتے وقت",
  "When something pleasing happens": "کوئی خوشگوار بات ہو تو",
  "When something displeasing happens": "کوئی ناخوشگوار بات ہو تو",
  "In the morning": "صبح کے وقت",
  "In the evening": "شام کے وقت",
  "If you forgot to mention Allah's name before eating":
    "اگر کھانے سے پہلے اللہ کا نام لینا بھول جائیں",
  "When Allah provides food": "جب اللہ کھانا عطا فرمائے",
  "When Allah provides milk": "جب اللہ دودھ عطا فرمائے",
  "Mention the matter for which you seek guidance.":
    "جس معاملے میں رہنمائی چاہیں اس کا ذکر کریں۔",
  "Mention the deceased person’s name.": "میت کا نام لیں۔",
};

export function urduNoteText(text: string): string {
  return URDU_NOTES[text] ?? text;
}
