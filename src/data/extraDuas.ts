import type { DuaChapter } from "../duas";

/**
 * A small chapter of Quranic supplications, kept separate from the imported
 * OpenDua catalogue. Arabic is quoted from the Quran; titles name the verse.
 */
export const EXTRA_DUA_CHAPTERS: DuaChapter[] = [
  {
    id: "quranic-duas",
    number: 133,
    title: "Quranic supplications",
    entries: [
      {
        id: "extra-good-both-worlds",
        title: "Good in this world and the Hereafter — 2:201",
        blocks: [
          {
            kind: "dua",
            arabic:
              "رَبَّنَا آتِنَا فِي الدُّنْيَا حَسَنَةً وَفِي الْآخِرَةِ حَسَنَةً وَقِنَا عَذَابَ النَّارِ",
            transliteration:
              "Rabbana atina fid-dunya hasanatan wa fil-akhirati hasanatan wa qina 'adhaban-nar.",
            translation:
              "Our Lord, give us good in this world and good in the Hereafter, and protect us from the punishment of the Fire.",
          },
        ],
      },
      {
        id: "extra-knowledge",
        title: "Increase me in knowledge — 20:114",
        blocks: [
          {
            kind: "dua",
            arabic: "رَبِّ زِدْنِي عِلْمًا",
            transliteration: "Rabbi zidni 'ilma.",
            translation: "My Lord, increase me in knowledge.",
          },
        ],
      },
      {
        id: "extra-steadfast-hearts",
        title: "Keep our hearts firm — 3:8",
        blocks: [
          {
            kind: "dua",
            arabic:
              "رَبَّنَا لَا تُزِغْ قُلُوبَنَا بَعْدَ إِذْ هَدَيْتَنَا وَهَبْ لَنَا مِن لَّدُنكَ رَحْمَةً ۚ إِنَّكَ أَنتَ الْوَهَّابُ",
            transliteration:
              "Rabbana la tuzigh qulubana ba'da idh hadaytana wa hab lana min ladunka rahmatan, innaka antal-wahhab.",
            translation:
              "Our Lord, let not our hearts deviate after You have guided us, and grant us mercy from Yourself. Indeed, You are the Bestower.",
          },
        ],
      },
      {
        id: "extra-righteous-family",
        title: "Comfort in family — 25:74",
        blocks: [
          {
            kind: "dua",
            arabic:
              "رَبَّنَا هَبْ لَنَا مِنْ أَزْوَاجِنَا وَذُرِّيَّاتِنَا قُرَّةَ أَعْيُنٍ وَاجْعَلْنَا لِلْمُتَّقِينَ إِمَامًا",
            transliteration:
              "Rabbana hab lana min azwajina wa dhurriyyatina qurrata a'yunin waj'alna lil-muttaqina imama.",
            translation:
              "Our Lord, grant us from among our spouses and offspring comfort to our eyes, and make us an example for the righteous.",
          },
        ],
      },
      {
        id: "extra-prayer-parents",
        title: "Establish prayer and forgive parents — 14:40–41",
        blocks: [
          {
            kind: "dua",
            arabic:
              "رَبِّ اجْعَلْنِي مُقِيمَ الصَّلَاةِ وَمِن ذُرِّيَّتِي ۚ رَبَّنَا وَتَقَبَّلْ دُعَاءِ ۝ رَبَّنَا اغْفِرْ لِي وَلِوَالِدَيَّ وَلِلْمُؤْمِنِينَ يَوْمَ يَقُومُ الْحِسَابُ",
            transliteration:
              "Rabbij'alni muqimas-salati wa min dhurriyyati, rabbana wa taqabbal du'a'. Rabbanaghfir li wa liwalidayya wa lil-mu'minina yawma yaqumul-hisab.",
            translation:
              "My Lord, make me an establisher of prayer, and many from my descendants. Our Lord, accept my supplication. Our Lord, forgive me and my parents and the believers the Day the account is established.",
          },
        ],
      },
      {
        id: "extra-distress",
        title: "Relief from distress — 21:87",
        blocks: [
          {
            kind: "dua",
            arabic:
              "لَّا إِلَٰهَ إِلَّا أَنتَ سُبْحَانَكَ إِنِّي كُنتُ مِنَ الظَّالِمِينَ",
            transliteration:
              "La ilaha illa anta subhanaka inni kuntu minaz-zalimin.",
            translation:
              "There is no deity except You; exalted are You. Indeed, I have been of the wrongdoers.",
          },
        ],
      },
      {
        id: "extra-trust",
        title: "Sufficient is Allah — 3:173",
        blocks: [
          {
            kind: "dua",
            arabic: "حَسْبُنَا اللَّهُ وَنِعْمَ الْوَكِيلُ",
            transliteration: "Hasbunallahu wa ni'mal-wakil.",
            translation:
              "Sufficient for us is Allah, and He is the best Disposer of affairs.",
          },
        ],
      },
      {
        id: "extra-pardon",
        title: "Pardon and mercy — 2:286",
        blocks: [
          {
            kind: "dua",
            arabic:
              "رَبَّنَا لَا تُؤَاخِذْنَا إِن نَّسِينَا أَوْ أَخْطَأْنَا ۚ رَبَّنَا وَلَا تَحْمِلْ عَلَيْنَا إِصْرًا كَمَا حَمَلْتَهُ عَلَى الَّذِينَ مِن قَبْلِنَا ۚ رَبَّنَا وَلَا تُحَمِّلْنَا مَا لَا طَاقَةَ لَنَا بِهِ ۖ وَاعْفُ عَنَّا وَاغْفِرْ لَنَا وَارْحَمْنَا ۚ أَنتَ مَوْلَانَا فَانصُرْنَا عَلَى الْقَوْمِ الْكَافِرِينَ",
            transliteration:
              "Rabbana la tu'akhidhna in nasina aw akhta'na. Rabbana wa la tahmil 'alayna isran kama hamaltahu 'alal-ladhina min qablina. Rabbana wa la tuhammilna ma la taqata lana bih, wa'fu 'anna waghfir lana warhamna, anta mawlana fansurna 'alal-qawmil-kafirin.",
            translation:
              "Our Lord, do not take us to task if we forget or fall into error. Our Lord, do not place upon us a burden like that which You placed upon those before us. Our Lord, do not burden us with that which we have no strength to bear. Pardon us, forgive us, and have mercy upon us. You are our Protector, so grant us victory over the disbelieving people.",
          },
        ],
      },
      {
        id: "extra-ease",
        title: "Ease my task — 20:25–26",
        blocks: [
          {
            kind: "dua",
            arabic: "رَبِّ اشْرَحْ لِي صَدْرِي وَيَسِّرْ لِي أَمْرِي",
            transliteration: "Rabbishrah li sadri wa yassir li amri.",
            translation:
              "My Lord, expand my chest for me and ease my task for me.",
          },
        ],
      },
      {
        id: "extra-parents-mercy",
        title: "Mercy for parents — 17:24",
        blocks: [
          {
            kind: "dua",
            arabic: "رَّبِّ ارْحَمْهُمَا كَمَا رَبَّيَانِي صَغِيرًا",
            transliteration: "Rabbi irhamhuma kama rabbayani saghira.",
            translation:
              "My Lord, have mercy upon them as they brought me up when I was small.",
          },
        ],
      },
      {
        id: "extra-gratitude",
        title: "Gratitude and righteous deeds — 27:19",
        blocks: [
          {
            kind: "dua",
            arabic:
              "رَبِّ أَوْزِعْنِي أَنْ أَشْكُرَ نِعْمَتَكَ الَّتِي أَنْعَمْتَ عَلَيَّ وَعَلَىٰ وَالِدَيَّ وَأَنْ أَعْمَلَ صَالِحًا تَرْضَاهُ وَأَدْخِلْنِي بِرَحْمَتِكَ فِي عِبَادِكَ الصَّالِحِينَ",
            transliteration:
              "Rabbi awzi'ni an ashkura ni'matakallati an'amta 'alayya wa 'ala walidayya wa an a'mala salihan tardahu wa adkhilni birahmatika fi 'ibadikas-salihin.",
            translation:
              "My Lord, enable me to be grateful for Your favor which You have bestowed upon me and upon my parents, and to do righteousness of which You approve. And admit me by Your mercy among Your righteous servants.",
          },
        ],
      },
      {
        id: "extra-own-wrongs",
        title: "We have wronged ourselves — 7:23",
        blocks: [
          {
            kind: "dua",
            arabic:
              "رَبَّنَا ظَلَمْنَا أَنفُسَنَا وَإِن لَّمْ تَغْفِرْ لَنَا وَتَرْحَمْنَا لَنَكُونَنَّ مِنَ الْخَاسِرِينَ",
            transliteration:
              "Rabbana zalamna anfusana wa il lam taghfir lana wa tarhamna lanakunanna minal-khasirin.",
            translation:
              "Our Lord, we have wronged ourselves, and if You do not forgive us and have mercy upon us, we will surely be among the losers.",
          },
        ],
      },
    ],
  },
];
