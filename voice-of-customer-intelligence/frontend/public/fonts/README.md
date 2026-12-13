# Locally hosted typography

Unmodified variable TrueType assets downloaded on 12 December 2026 from the Google Fonts repository. Inter is used for headings, navigation, buttons and KPI values; IBM Plex Sans for body text, charts and original reviews. Applicable copyright and SIL Open Font License notices are retained alongside each asset. These files are served locally; runtime and production builds do not fetch fonts from an external service.

- Inter: https://github.com/google/fonts/tree/main/ofl/inter ; `INTER-OFL.txt`.
- IBM Plex Sans: https://github.com/google/fonts/tree/main/ofl/ibmplexsans ; `IBM-PLEX-OFL.txt`.

Only upright variable faces are shipped. System fonts (including Segoe UI and Nirmala UI where installed) provide fallback glyphs for scripts not present in these assets. Preloads reuse the same local URLs as the font-face rules; font-display swap avoids invisible text. Fast local font loading limits, but does not guarantee zero, fallback-to-font layout movement.
