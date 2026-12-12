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

## Phase 5 spacecraft concepts

### Passenger destination artwork

The owner approved reuse of the five existing cinematic concept illustrations on the landing page and passenger explorer. The shared artwork map uses the listed WebP files. Their existing PNG sources have the same 1672 × 941 dimensions. All ten files decoded during review. The artwork represents cinematic concepts. The explorer's expandable scientific references use the separately credited scientific images where available.

| Concept WebP | Bytes | SHA-256 |
| --- | ---: | --- |
| `Earth.webp` | 401,258 | `9526284128133f92e586e387cb4aa1cc7fb010ee09d52cbf0b0e9c1be69e0451` |
| `Moon.webp` | 416,760 | `fe52b3eb774aca4def58aa9cd0064bc7f652a812b55e8c1754c419966a84c69c` |
| `Mars.webp` | 363,448 | `dc1edde11f616821831afae8292de2476e3be0e87ed1fb59ec979a46dad4c205` |
| `Saturn.webp` | 230,348 | `266e388bef5dc4bc7218840c5d41e6fb751f032228e5b763e4506f072ee28a30` |
| `Europa.webp` | 539,760 | `1e9e54932d995e64a6e4c6de3e0b23abb16583551627a8375d143f278654651d` |

The owner supplied the creative classification and approved local reuse. The original generation records and public redistribution rights require release review. The existing local Project Space display font includes its SIL Open Font License 1.1 and the Alexander Sviridov copyright notice in `public/fonts/Project Space Font/OFL.txt`. The dashboard uses it selectively for headings alongside the existing functional font.

### Fleet artwork

The owner supplied and approved the artwork direction and five original concept renders produced with ChatGPT on December 11, 2026. Each PNG decoded at 1672 × 941. Verified private copies are stored in the local ORVIA AppData source archive. The originals are outside the repository and Vite public directory. Preserve the original hashes and keep all five originals private.

| Original | Bytes | SHA-256 | Visual inspection |
| --- | ---: | --- | --- |
| `aura-01.png` | 2,316,432 | `6dd4e50b380ff67f9a6aeab670ad184e08e2345a18b5bb77e9bd6bc44e5f1481` | SpaceX mark and flag |
| `selene-02.png` | 2,326,348 | `69c26cb5fa8b9512f354a478741b688102bb58502bb36245a10eca2609c89f88` | ORVIA branding |
| `ares-03.png` | 2,267,218 | `4da760d8b9510a388fe49108e1ef30411bf9c9d14551b9810aeb190d581f6638` | NASA insignia and ORVIA branding |
| `helios-04.png` | 2,078,150 | `ecf53c5db267561c28e8cef8ae05a1f5544c56682e543cd2be898943e20ae6a5` | SpaceX mark and flag |
| `infinity-05.png` | 2,327,381 | `35f296be8f59431e27b1a65328e891b76e1d85957a85b78f48f85c1e60724ade` | ORVIA branding |

ChatGPT ImageGen produced 1672 × 941 edits for AURA-01, ARES-03 and HELIOS-04. Visual inspection confirmed removal of the third-party marks and retention of the spacecraft compositions and orange illumination. SELENE-02 and INFINITY-05 were encoded directly from the inspected owner files. All ten derivatives decoded after encoding. The small variants round the scaled height to one whole pixel. Total size fell from 11,315,529 bytes across the five source files to 1,257,424 bytes across the ten WebP files. Fleet and journey cards use responsive sources, explicit image geometry and a neutral fallback.

| WebP under `/media/spacecraft/` | Dimensions | Bytes | SHA-256 |
| --- | --- | ---: | --- |
| `aura-01-836.webp` | 836 × 471 | 63,116 | `6f57713d1f111d8830e22d102bddaa99238c473962716b844ca4c3182bd1f061` |
| `aura-01-1672.webp` | 1672 × 941 | 217,818 | `7257e6fe7db868228d75a168cec7c7947be956b317f8298791cf59a23ed7a96f` |
| `selene-02-836.webp` | 836 × 471 | 62,416 | `610f5df2cb2c34b8f437aeda2a664c57e6532e36a5bdf8a44c98bbbeffef57d8` |
| `selene-02-1672.webp` | 1672 × 941 | 207,906 | `f3adbe147533e1c80d3b13da6e8f3364dd7641532222e6eae34f38d56b10f4f8` |
| `ares-03-836.webp` | 836 × 471 | 51,754 | `f0705e9ea88dd7615efc2f22e4e7a74f55d2dea8ea57e5a4b1f1d3e61590a917` |
| `ares-03-1672.webp` | 1672 × 941 | 188,956 | `8b2645366a5ee6c093d508531a238f9b85d556c79805e7b0728f2620cd8414f1` |
| `helios-04-836.webp` | 836 × 471 | 46,442 | `ec3b84b235019910f66e41b36a2e2f16564fb164a1817178895d66145f10cd9a` |
| `helios-04-1672.webp` | 1672 × 941 | 158,428 | `53abed95d7ac1115b1d392a973de47f3b29e586538255b5f90d68f8f157c3da6` |
| `infinity-05-836.webp` | 836 × 471 | 57,548 | `09ab4a4f054b6083f4b3b3e034f190d970daf60e5133a63464c472a35c64f002` |
| `infinity-05-1672.webp` | 1672 × 941 | 203,040 | `b7ca9be7f8f2c5956c8ff5f019906537f16fc004ee8b32e275122ab413aba49d` |

The WebPs are available for local simulator use. Record owner approval and rights clearance for the final derivatives before public distribution. The simulated spacecraft carry no agency or manufacturer endorsement. The v0.3.1 artwork clearance requirements above also apply to public releases.

## Destination Explorer V2

The Explorer and Fleet now use cinematic 2D imagery. The retired renderer, landing prototype and 32 exclusive texture files were copied to the ignored local `backups/retired-3d-explorer/` archive and SHA-256 checked before removal from the application. The texture records below describe historical provenance. The Moon scientific mosaic and all active destination and fleet artwork remain available.

The fleet selector uses five 320 × 180 WebP thumbnails derived from the approved orange spacecraft artwork. They total 48,054 bytes. The existing hero images and their distribution restrictions remain in effect.

Explorer typography uses the existing local Fontsource Inter Variable package. Its bundled `LICENSE` identifies the Inter Project Authors and SIL Open Font License 1.1. The ORVIA wordmark retains its existing rendering.

The original cinematic Earth, Moon, Mars, Saturn and Europa WebPs remain the main illustrations. New 320 px WebP thumbnails derive from those same files. The five lowercase destination WebPs and thumbnails derive from the Phase 4 scientific references listed above. Mercury uses the MESSENGER enhanced-colour composite and Venus uses the Magellan radar/elevation visualization. Jupiter, Uranus and Neptune use the attributed Voyager reference imagery. The interface labels these five as scientific reference images, and the Science and Sources drawer preserves their credits.

| Assets under `/media/solar-v2/` | Credit and source | Adaptation |
| --- | --- | --- |
| Mercury, Venus, Mars, Jupiter, Saturn, Uranus, Neptune, Sun | [Solar System Scope by INOVE](https://www.solarsystemscope.com/textures/), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | Re-encoded equirectangular maps at 1K and, where provided, 2K and 4K. Solar System Scope describes editorial colour and illustrative fill in coverage gaps. |
| `rings-1024.webp`, `earth-clouds-1024.webp`, `earth-night-1024.webp` | [Solar System Scope by INOVE](https://www.solarsystemscope.com/textures/), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | Resized WebP, ring alpha preserved. The strip is mapped radially across the ring plane. |
| `earth-orbit-1024.webp`; existing `/media/explorer/earth-map.webp` | NASA/Goddard Space Flight Center Scientific Visualization Studio [Blue Marble MODIS mosaic](https://svs.gsfc.nasa.gov/2915/) | Scientific colour mosaic with a smaller overview derivative. |
| Moon colour maps and `moon-bump.webp` | NASA Scientific Visualization Studio [CGI Moon Kit](https://science.nasa.gov/svs/cgi-moon-kit/), LROC colour and LOLA elevation | WebP colour and a 1K visual bump map. Terrain relief in the renderer is illustrative. |
| Europa colour maps | USGS Astrogeology [Galileo/Voyager cylindrical WMS](https://astrowebmaps.wr.usgs.gov/) and [SSI global mosaic](https://astrogeology.usgs.gov/search/map/europa_voyager_galileo_ssi_global_mosaic_500m), NASA/JPL data | Exported the global 2:1 WMS mosaic and encoded 1K and 2K variants. |

Astronomical periods and tilts use the [NASA Planetary Fact Sheet](https://nssdc.gsfc.nasa.gov/planetary/factsheet/index.html), [Moon Fact Sheet](https://nssdc.gsfc.nasa.gov/planetary/factsheet/moonfact.html) and [NASA Europa reference](https://science.nasa.gov/jupiter/jupiter-moons/europa/europa-facts/). The viewer uses illustrative initial phases, compressed spacing and radii, and separate cinematic camera timing.

## Phase 6 cabin imagery

The owner supplied and approved five AI-generated illustrations for the simulator. They depict cabin concepts. The reservation interface takes accommodation and facility descriptions from the database. Public distribution rights remain subject to release review.

The 1672 × 941 PNG originals were decoded and retained locally. The interface requests 420, 1120 and 1672 px WebP derivatives. The fifteen derivatives total 1,843,886 bytes.

| Original | SHA-256 |
| --- | --- |
| `explorer-class.png` | `d342c5c4b321688fe3791f46b34b0cb3eaa49c2388f9db2a66d90d88eb4185ab` |
| `business-orbital.png` | `6884996e2c5375ce777131bccddbfe71cba88dbfb8d7139e34c003617598cf93` |
| `first-class.png` | `b7d41578c5fee22edf9fd8085c90a7c700095bf89532237ee85c6b41c251f555` |
| `elite-suite.png` | `5b390084e28a6ad3d2e614ee3f2292c72f79db426474d3244f28ac791faaa29e` |
| `sovereign-suite.png` | `5c63f49be320596cc64346cc4f443ce12ebdffa15e02c9f089e9b51f59dfee37` |

## Itinerary fonts

The downloadable itinerary uses DejaVu Sans regular and bold from dejavu-fonts-ttf 2.37.3. The web build supplies both fonts locally. See public/fonts/DejaVu-LICENSE.txt for redistribution terms.
