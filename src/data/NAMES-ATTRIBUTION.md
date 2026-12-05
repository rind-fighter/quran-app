# 99 Names of Allah — attribution

The names in `src/names.ts` are bundled from:

- **Dataset:** `packages/data/datasets/asma.json` v1.0.0 in
  [UmmahLibrary/ummah-library](https://github.com/UmmahLibrary/ummah-library)
- **Original source of the Arabic, transliteration and English meaning:**
  the [my-prayers/muslim-data-flutter](https://github.com/my-prayers/muslim-data-flutter)
  `muslim_db` dataset, per UmmahLibrary's `packages/data/ATTRIBUTION.md`.
- **License:** Apache License 2.0. A copy is in
  `src/data/LICENSE-APACHE-2.0.txt`.
- **Status of the texts:** the Names are from the Qur'an and Sunnah (public
  domain). The English meanings are the wording published in the source
  dataset; this app adds no commentary and presents no explanation of its own.

## Modifications

- Kept only `number`, `arabic`, `transliteration` and `meaning`.
- Converted the JSON payload to a typed TypeScript module (`src/names.ts`) so
  the list ships with the app and works offline.

No per-name verse references are included because the source dataset does not
provide any; none were invented.
