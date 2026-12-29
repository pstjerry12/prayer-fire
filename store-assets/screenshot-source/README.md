# Play Store phone screenshots

`store-assets/screenshots/01…08-*.png` (1080×1920, no transparency) are the Play Console phone
screenshots, in upload order. Made on 2026-12-28 from the owner's own phone screenshots: the status
bar and system buttons are cropped off, and each screen sits in a phone frame on a navy-and-gold
background (matching the logo) under a short headline.

To remake them: put the cropped phone screenshots (`c24.jpg` … `c32.jpg`, as named in `render.js`)
and `logo.png` (a copy of `public/logo-sm.png`) next to `slide.html`, then run
`node render.js <that folder> <output folder>` (needs Playwright). Edit the headlines in `render.js`.
