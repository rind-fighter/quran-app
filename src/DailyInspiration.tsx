import { assetUrl } from "./assetUrl";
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
          <span className="dash-inspiration-badge">
            <img src={assetUrl("images/daily-hadith.jpg")} alt="" aria-hidden="true" />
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
