import jsQR from 'jsqr'

export async function readBoardingImage(file: File) {
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
    throw new Error('Select a PNG, JPEG or WebP image.')
  }

  if (file.size === 0 || file.size > 8 * 1024 * 1024) {
    throw new Error('Select a non-empty image smaller than 8 MB.')
  }

  const bitmap = await createImageBitmap(file)

  try {
    if (
      bitmap.width < 1 ||
      bitmap.height < 1 ||
      bitmap.width * bitmap.height > 40000000
    ) {
      throw new Error('Unsupported image dimensions.')
    }

    const scale = Math.min(
      1,
      1600 / Math.max(bitmap.width, bitmap.height),
    )

    const canvas = document.createElement('canvas')

    canvas.width = Math.max(1, Math.round(bitmap.width * scale))
    canvas.height = Math.max(1, Math.round(bitmap.height * scale))

    const context = canvas.getContext('2d', {
      willReadFrequently: true,
    })

    if (!context) {
      throw new Error('Image decoding is unavailable.')
    }

    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)

    const pixels = context.getImageData(
      0, 0, canvas.width, canvas.height,
    )

    const result = jsQR(
      pixels.data,
      pixels.width,
      pixels.height,
      { inversionAttempts: 'attemptBoth' },
    )

    if (!result) {
      throw new Error('No readable QR found. Try a clearer image.')
    }

    if (!/^ORV-BP-[A-F0-9]{24}$/.test(result.data)) {
      throw new Error('This is not an ORVIA boarding credential.')
    }

    return result.data
  } finally {
    bitmap.close()
  }
}
