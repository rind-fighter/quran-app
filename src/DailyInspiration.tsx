import { dailyHadith } from "./dailyHadith";
import DailyVerseCard from "./DailyVerseCard";
import { useLocale } from "./i18n";
import type { SurahMeta } from "./quranApi";

interface Props {
  surahs: SurahMeta[];
  onOpenSurah: (surah: number, name: string, ayah?: number) => void;
}

/**
 * Today's hadith and verse as a pair of framed cards. They share one heading so
 * the section reads as a single daily reflection rather than two panels.
 */
export default function DailyInspiration({ surahs, onOpenSurah }: Props) {
  const { t, locale } = useLocale();
  const hadith = dailyHadith();
  const text =
    locale === "ur"
      ? { body: hadith.urdu, lang: "ur", dir: "rtl" as const }
      : locale === "ar"
        ? { body: hadith.arabic, lang: "ar", dir: "rtl" as const }
        : { body: hadith.english, lang: "en", dir: "ltr" as const };

  return (
    <section className="dash-group dash-group-verse dash-group-inspiration">
      <h3 className="dash-inspiration-title">{t("dash.inspiration")}</h3>
      <div className="dash-inspiration-grid">
        <article className="dash-card dash-hadith">
          <span className="dash-inspiration-badge" aria-hidden="true">
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="1.5"
            >
              <path d="M5 4.5h9.5A2.5 2.5 0 0 1 17 7v12H7.5A2.5 2.5 0 0 1 5 16.5Z" />
              <path d="M17 7h1.5A1.5 1.5 0 0 1 20 8.5v9.9" />
              <path d="m10.2 8 .7 1.7 1.7.7-1.7.7-.7 1.7-.8-1.7-1.6-.7 1.6-.7Z" />
            </svg>
          </span>
          <span className="dash-inspiration-kicker">
            {t("dash.hadithOfDay")}
          </span>
          <span className="dash-inspiration-label">
            {t("dash.hadithLabel")}
          </span>
          <span className="dash-inspiration-source" dir="ltr">
            {hadith.source}
          </span>
          <p className="dash-inspiration-text" lang={text.lang} dir={text.dir}>
            {text.body}
          </p>
        </article>

        <DailyVerseCard surahs={surahs} onOpenSurah={onOpenSurah} />
      </div>
    </section>
  );
}
