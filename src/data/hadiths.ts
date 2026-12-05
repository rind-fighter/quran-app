export interface Hadith {
  id: string;
  /** Arabic matn, shown in the Arabic interface. */
  arabic: string;
  /** Urdu rendering, shown in the Urdu interface. */
  urdu: string;
  /** English rendering, shown in the English interface. */
  english: string;
  /** Book and number, in the transliteration readers know. */
  source: string;
}

/**
 * Short, self-contained hadiths for the daily card. Kept to well-known
 * narrations so the quotation can stand alone without a commentary, and drawn
 * from several chapters so consecutive days do not repeat a theme.
 */
export const HADITHS: readonly Hadith[] = [
  {
    id: "intentions",
    arabic: "إِنَّمَا الأَعْمَالُ بِالنِّيَّاتِ، وَإِنَّمَا لِكُلِّ امْرِئٍ مَا نَوَى",
    urdu: "اعمال کا دارومدار نیتوں پر ہے، اور ہر شخص کو وہی ملے گا جس کی اس نے نیت کی۔",
    english:
      "Actions are judged by intentions, and every person will have what they intended.",
    source: "Sahih al-Bukhari 1",
  },
  {
    id: "brother",
    arabic:
      "لاَ يُؤْمِنُ أَحَدُكُمْ حَتَّى يُحِبَّ لأَخِيهِ مَا يُحِبُّ لِنَفْسِهِ",
    urdu: "تم میں سے کوئی اس وقت تک مومن نہیں ہو سکتا جب تک اپنے بھائی کے لیے وہی نہ چاہے جو اپنے لیے چاہتا ہے۔",
    english:
      "None of you truly believes until he loves for his brother what he loves for himself.",
    source: "Sahih al-Bukhari 13",
  },
  {
    id: "speak-good",
    arabic:
      "مَنْ كَانَ يُؤْمِنُ بِاللَّهِ وَالْيَوْمِ الآخِرِ فَلْيَقُلْ خَيْرًا أَوْ لِيَصْمُتْ",
    urdu: "جو اللہ اور آخرت کے دن پر ایمان رکھتا ہے وہ اچھی بات کہے یا خاموش رہے۔",
    english:
      "Whoever believes in Allah and the Last Day, let him speak good or remain silent.",
    source: "Sahih al-Bukhari 6018",
  },
  {
    id: "knowledge",
    arabic:
      "مَنْ سَلَكَ طَرِيقًا يَلْتَمِسُ فِيهِ عِلْمًا سَهَّلَ اللَّهُ لَهُ بِهِ طَرِيقًا إِلَى الْجَنَّةِ",
    urdu: "جو شخص علم کی تلاش میں کسی راستے پر چلے، اللہ اس کے لیے جنت کا راستہ آسان فرما دیتا ہے۔",
    english:
      "Whoever treads a path in search of knowledge, Allah will make easy for him a path to Paradise.",
    source: "Sahih Muslim 2699",
  },
  {
    id: "quran",
    arabic: "خَيْرُكُمْ مَنْ تَعَلَّمَ الْقُرْآنَ وَعَلَّمَهُ",
    urdu: "تم میں سب سے بہتر وہ ہے جو قرآن سیکھے اور دوسروں کو سکھائے۔",
    english: "The best of you are those who learn the Quran and teach it.",
    source: "Sahih al-Bukhari 5027",
  },
  {
    id: "taqwa",
    arabic:
      "اتَّقِ اللَّهَ حَيْثُمَا كُنْتَ، وَأَتْبِعِ السَّيِّئَةَ الْحَسَنَةَ تَمْحُهَا، وَخَالِقِ النَّاسَ بِخُلُقٍ حَسَنٍ",
    urdu: "جہاں بھی ہو اللہ سے ڈرو، برائی کے بعد نیکی کرو کہ وہ اسے مٹا دے، اور لوگوں کے ساتھ اچھے اخلاق سے پیش آؤ۔",
    english:
      "Fear Allah wherever you are, follow a bad deed with a good one to erase it, and treat people with good character.",
    source: "Jami' at-Tirmidhi 1987",
  },
  {
    id: "purity",
    arabic: "الطُّهُورُ شَطْرُ الإِيمَانِ",
    urdu: "پاکیزگی ایمان کا حصہ ہے۔",
    english: "Purity is half of faith.",
    source: "Sahih Muslim 223",
  },
  {
    id: "good-word",
    arabic: "وَالْكَلِمَةُ الطَّيِّبَةُ صَدَقَةٌ",
    urdu: "اچھی بات کہنا بھی صدقہ ہے۔",
    english: "A good word is charity.",
    source: "Sahih al-Bukhari 2989",
  },
  {
    id: "mercy",
    arabic: "مَنْ لاَ يَرْحَمُ لاَ يُرْحَمُ",
    urdu: "جو رحم نہیں کرتا اس پر رحم نہیں کیا جاتا۔",
    english: "Whoever shows no mercy will be shown no mercy.",
    source: "Sahih al-Bukhari 5997",
  },
  {
    id: "muslim",
    arabic: "الْمُسْلِمُ مَنْ سَلِمَ الْمُسْلِمُونَ مِنْ لِسَانِهِ وَيَدِهِ",
    urdu: "مسلمان وہ ہے جس کی زبان اور ہاتھ سے دوسرے مسلمان محفوظ رہیں۔",
    english:
      "The Muslim is the one from whose tongue and hand the Muslims are safe.",
    source: "Sahih al-Bukhari 10",
  },
  {
    id: "rayyan",
    arabic:
      "إِنَّ فِي الْجَنَّةِ بَابًا يُقَالُ لَهُ الرَّيَّانُ، يَدْخُلُ مِنْهُ الصَّائِمُونَ يَوْمَ الْقِيَامَةِ",
    urdu: "جنت کے آٹھ دروازے ہیں، ان میں سے ایک دروازے کا نام ”الریان“ ہے، اس میں سے صرف روزہ دار ہی داخل ہوں گے۔",
    english:
      "There is a gate in Paradise called Ar-Rayyan, through which only those who fast will enter on the Day of Resurrection.",
    source: "Mishkat al-Masabih 1957",
  },
  {
    id: "beauty",
    arabic: "إِنَّ اللَّهَ جَمِيلٌ يُحِبُّ الْجَمَالَ",
    urdu: "بے شک اللہ خوبصورت ہے اور خوبصورتی کو پسند کرتا ہے۔",
    english: "Allah is beautiful and loves beauty.",
    source: "Sahih Muslim 91",
  },
];
