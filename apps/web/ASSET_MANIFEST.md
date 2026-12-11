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

## Phase 4 destination explorer

Files below are optimized WebP derivatives under `/media/explorer/`. Their use is factual and educational inside the simulator. Keep the stated credits and avoid any suggestion of agency or mission endorsement. NASA and JPL guidance permits factual use and sets separate conditions for advertising, trademarks, identifiable people, and third-party material. The individual source records below identify the imagery and credit used. [NASA media guidelines](https://www.nasa.gov/nasa-brand-center/images-and-media/) · [JPL image use policy](https://www.jpl.nasa.gov/jpl-image-use-policy/) · [USGS credit guidance](https://www.usgs.gov/information-policies-and-instructions/acknowledging-or-crediting-usgs)

| File | Source and classification | Reuse basis and required credit | Dimensions / bytes |
| --- | --- | --- | --- |
| `earth-map.webp` | [NASA SVS Blue Marble MODIS mosaic](https://svs.gsfc.nasa.gov/2915/), satellite-derived scientific texture | [SVS public-domain policy](https://svs.gsfc.nasa.gov/) · NASA/Goddard Space Flight Center Scientific Visualization Studio | 1536 × 768 / 105,534 |
| `earth-photo.webp` | [NASA SVS Apollo 17 Blue Marble](https://svs.gsfc.nasa.gov/30613/), astronaut photograph of Earth | SVS public-domain policy · NASA | 1024 × 1024 / 122,972 |
| `moon-map.webp` | [NASA SVS CGI Moon Kit](https://svs.gsfc.nasa.gov/4720/), LRO scientific mosaic with polar albedo fill | SVS public-domain policy · NASA’s Scientific Visualization Studio | 1536 × 768 / 182,068 |
| `mars-photo.webp` | [NASA Mars Planet Globe](https://science.nasa.gov/resource/mars-planet-globe/), Viking imagery projected into a scientific globe | [USGS marks this Viking mosaic public domain](https://www.usgs.gov/media/images/mars-viking-color-mosaic) · NASA/JPL-Caltech | 1200 × 1200 / 130,292 |
| `mercury-photo.webp` | [USGS MESSENGER Color MDIS](https://www.usgs.gov/media/images/mercury-messenger-color-mdis), enhanced-color scientific composite | Asset marked public domain · NASA/Johns Hopkins University Applied Physics Laboratory/Carnegie Institution of Washington | 1013 × 1012 / 283,040 |
| `venus-photo.webp` | [NASA PIA00159](https://science.nasa.gov/resource/hemispheric-view-of-venus/), Magellan radar and elevation visualization | NASA/JPL factual media terms · NASA/JPL/USGS | 1200 × 1200 / 484,030 |
| `jupiter-photo.webp` | [NASA PIA00343](https://science.nasa.gov/photojournal/jupiter/), processed Voyager 2 color imagery | NASA/JPL factual media terms · NASA/JPL/USGS | 1200 × 1200 / 43,454 |
| `saturn-photo.webp` | [NASA PIA12513](https://science.nasa.gov/photojournal/stately-saturn/), Cassini natural-color composite | NASA/JPL factual media terms · NASA/JPL/Space Science Institute | 738 × 1200 / 15,478 |
| `uranus-photo.webp` | [NASA PIA18182](https://science.nasa.gov/resource/uranus-as-seen-by-nasas-voyager-2/), Voyager 2 mission photograph | NASA/JPL factual media terms · NASA/JPL | 1200 × 1200 / 18,236 |
| `neptune-photo.webp` | [NASA PIA01492](https://science.nasa.gov/resource/neptune-full-disk-view/), Voyager 2 color-filter composite | NASA/JPL factual media terms · NASA/JPL | 1200 × 1198 / 65,310 |

The 3D model uses the Earth and Moon science maps. Its other planetary surfaces are original procedural illustrations in the renderer, with separate mission-derived imagery in the reference cards. The legacy landing-page textures were not enrolled as Phase 4 assets.
