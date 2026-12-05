import { BASMALA, hasSeparateBasmala, type Ayah } from "./quranApi";

export interface AyahMarker {
  hizbChanged: boolean;
  hizb: number | null;
  rukuChanged: boolean;
  ruku: number;
}

/** Marks the ayahs where the hizb or ruku changes inside one surah. The first
 * ayah is skipped so the basmala header stays uncluttered. */
export function buildAyahMarkers(ayahs: Ayah[]): AyahMarker[] {
  let hizb = 0;
  let ruku: number | undefined;
  let rukuOrdinal = 1;

  return ayahs.map((ayah, index) => {
    if (index === 0) {
      hizb = ayah.hizbQuarter ? Math.ceil(ayah.hizbQuarter / 4) : 0;
      ruku = ayah.ruku;
      return {
        hizbChanged: false,
        hizb: hizb || null,
        rukuChanged: false,
        ruku: 1,
      };
    }

    const nextHizb = ayah.hizbQuarter ? Math.ceil(ayah.hizbQuarter / 4) : null;
    const hizbChanged = nextHizb !== null && nextHizb !== hizb;
    if (nextHizb !== null) hizb = nextHizb;

    const rukuChanged = ayah.ruku !== undefined && ayah.ruku !== ruku;
    if (rukuChanged) {
      ruku = ayah.ruku;
      rukuOrdinal += 1;
    }

    return { hizbChanged, hizb: nextHizb, rukuChanged, ruku: rukuOrdinal };
  });
}

export type PlaybackAyah = Ayah & { basmala?: boolean };

/** Every surah except Al-Fatiha and At-Tawbah opens with the basmala, so audio
 * playback starts with it too. The Al-Fatiha basmala ayah provides the audio. */
export function buildPlaybackQueue(
  ayahs: Ayah[],
  surahNumber: number | null
): PlaybackAyah[] {
  if (
    surahNumber === null ||
    !hasSeparateBasmala(surahNumber) ||
    ayahs.length === 0
  ) {
    return ayahs;
  }

  const first = ayahs[0];
  return [
    {
      ...first,
      globalNumber: 1,
      numberInSurah: 0,
      arabic: BASMALA,
      translation: "",
      translationUrdu: "",
      basmala: true,
    },
    ...ayahs,
  ];
}
