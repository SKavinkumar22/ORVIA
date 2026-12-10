# ORVIA asset approval register

The owner approved the Violet Universe art direction. Individual files remain pending. Phase 1.5 uses CSS geometry and gradients, locally available system fonts and Lucide interface icons. The wordmark is text. The files below require an approved local copy and licence record before integration. Dimensions and formats are proposed. File sizes will be recorded when files are supplied and optimized.

| Asset | Source | Licence | Target dimensions | File size | Format | Placement | Approval |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Violet Universe background artwork | Owner-approved render or artwork | Pending | 1920 × 1080 master, separate portrait crop | Pending | AVIF, WebP | Persistent static fallback | Direction approved, file pending |
| Earth colour texture | Owner-approved texture provider | Pending | 2048 × 1024 equirectangular | Pending | KTX2 | Diffuse Earth sphere | Pending |
| Earth cloud texture | Owner-approved texture provider | Pending | 2048 × 1024 equirectangular | Pending | KTX2 with alpha | Cloud sphere | Pending |
| Earth night-light texture | Owner-approved texture provider | Pending | 2048 × 1024 equirectangular | Pending | KTX2 | Night-side emissive map | Pending |
| Starfield and nebula assets | Owner-approved render or procedural source | Pending | 1920 × 1080 or procedural | Pending | AVIF, WebP or procedural | Persistent scene | Pending |
| ORVIA wordmark | Owner-supplied artwork | Pending | Scalable vector | Pending | SVG | Header and footer | Pending |
| CENTAURI-style display font | Owner-approved foundry and exact family | Pending, web embedding rights required | Scalable, approved glyph coverage | Pending | WOFF2, 400–500 | Wordmark and major headings | Direction approved, file pending |
| Inter | Official distribution, owner-approved local copy | Verify SIL OFL 1.1 against supplied distribution | Scalable, approved glyph coverage | Pending | Variable WOFF2, 400–700 | Functional and secondary text | Pending |
| Destination photographs | Owner-approved images for Earth orbit, Moon, Mars, Europa and Saturn | Pending | 1600 × 1000 masters | Pending | AVIF, WebP | Destination cards | Pending by image |
| Spacecraft concept renders | Owner-supplied or licensed render | Pending | 1920 × 1080 master | Pending | AVIF, WebP | Fleet features | Pending |
| Space experience imagery | Owner-supplied or licensed renders | Pending | 1600 × 1000 master | Pending | AVIF, WebP | Experiences | Pending by image |
| Luxury interiors | Owner-supplied or licensed cabin renders | Pending | 1600 × 1000 masters | Pending | AVIF, WebP | Travel classes | Pending by image |
| Space equipment | Owner-supplied or licensed imagery | Pending | 1200 × 1200 masters | Pending | AVIF, WebP | Future Space Store | Pending |
| Experience video | Owner-supplied or licensed video | Pending | 1920 × 1080 master and poster | Pending | WebM, MP4, AVIF poster | Optional hero experience | Pending |
| Spacecraft and equipment models | Owner-supplied or licensed meshes | Pending | Scale and triangle budget per model | Pending | Compressed GLB | Future fleet or training | Pending |

For approved fonts, add local font-face definitions and prepend the licensed family to the relevant stack in src/index.css. The display stack is --font-brand and the functional stack is --font-ui. Use font-display: swap and keep the fallback families.

## v0.3.1 artwork audit

All three files decode successfully and are referenced at the public paths below. The files have no embedded EXIF, IPTC, or XMP attribution metadata.

| Public path | Placement | Format | Dimensions | Bytes | Provenance and attribution |
| --- | --- | --- | --- | ---: | --- |
| `/images/auth/space-travel-auth-hero.png` | Authentication background | PNG | 1672 × 941 | 1,921,982 | Creator, source, rights, and credit unverified. Local-only file excluded from Git. A violet gradient is available on clean checkouts. |
| `/images/dashboard/passenger-dashboard.png` | Passenger dashboard background | PNG | 1672 × 941 | 1,703,548 | Creator, source, rights, and credit unverified. Local-only file excluded from Git. A violet gradient is available on clean checkouts. |
| `/media/experiences/space-experience.webp` | Experiences cabin image | WebP | 1672 × 941 | 541,006 | Creator, source, rights, and credit unverified. Already tracked since `3f41263` and retained for local development. |

All three files are uncleared for public distribution. Establish the source, distribution rights, and required attribution for each file, or replace it with cleared artwork, before publishing any build or repository. Review the previously tracked Experiences image in the history intended for distribution as well as in the release tree.
