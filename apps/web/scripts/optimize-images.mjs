import sharp from 'sharp'
import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const scriptDirectory = path.dirname(
  fileURLToPath(import.meta.url),
)

const mediaDirectory = path.resolve(
  scriptDirectory,
  '../public/media',
)

const images = [
  'backgrounds/orvia-violet-universe-hd.png',

  'destinations/Earth.png',
  'destinations/Moon.png',
  'destinations/Mars.png',
  'destinations/Europa.png',
  'destinations/Saturn.png',

  'interiors/orbital-suite.png',
  'interiors/celestial-residence.png',
  'interiors/private-charter.png',

  'experiences/space-experience.png',
]

let originalTotal = 0
let optimizedTotal = 0
let successful = 0
let failed = 0

const report = []

const toMB = (bytes) =>
  (bytes / 1024 / 1024).toFixed(2)

console.log('\n========================================')
console.log('     ORVIA IMAGE OPTIMIZATION')
console.log('========================================\n')

for (const image of images) {
  const input = path.join(mediaDirectory, image)

  const output = input.replace(
    /\.png$/i,
    '.webp',
  )

  try {
    const original = await fs.stat(input)

    const originalMetadata =
      await sharp(input).metadata()

    await sharp(input)
      .webp({
        quality: 95,
        effort: 6,
        smartSubsample: true,
      })
      .toFile(output)

    const optimized = await fs.stat(output)

    const optimizedMetadata =
      await sharp(output).metadata()

    if (
      originalMetadata.width !== optimizedMetadata.width ||
      originalMetadata.height !== optimizedMetadata.height
    ) {
      throw new Error('Image dimensions changed')
    }

    const reduction =
      (1 - optimized.size / original.size) * 100

    originalTotal += original.size
    optimizedTotal += optimized.size
    successful++

    report.push({
      Image: path.basename(image),
      Resolution:
        `${originalMetadata.width}x${originalMetadata.height}`,
      Original_MB: toMB(original.size),
      WebP_MB: toMB(optimized.size),
      Reduction: `${reduction.toFixed(2)}%`,
      Status: 'SUCCESS',
    })

    console.log(
      `SUCCESS: ${image} | ${reduction.toFixed(2)}% reduction`,
    )

  } catch (error) {
    failed++

    console.error(
      `FAILED: ${image} | ${error.message}`,
    )
  }
}

console.log('\n========================================')
console.log('       OPTIMIZATION REPORT')
console.log('========================================\n')

console.table(report)

console.log(`Images processed : ${successful}`)
console.log(`Failed images    : ${failed}`)
console.log(`Original size    : ${toMB(originalTotal)} MB`)
console.log(`Optimized size   : ${toMB(optimizedTotal)} MB`)
console.log(
  `Storage saved    : ${toMB(originalTotal - optimizedTotal)} MB`,
)

if (originalTotal > 0) {
  console.log(
    `Total reduction  : ${
      (1 - optimizedTotal / originalTotal) * 100
    }%`,
  )
}

console.log('\nOriginal PNG files preserved.')
console.log('8K Earth textures untouched.')
console.log('========================================\n')

if (failed > 0) {
  process.exitCode = 1
}