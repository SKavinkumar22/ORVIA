import { PDFDocument, rgb, type RGB } from 'pdf-lib'
import fontkit from '@pdf-lib/fontkit'
import fontUrl from 'dejavu-fonts-ttf/ttf/DejaVuSans.ttf?url'
import QRCode from 'qrcode'

type BoardingDocument = {
  reference: string
  state: string
  qrPayload: string | null
  passenger: string
  accommodation: string
  mission: string
  destination: string
  spacecraft: string
  travelClass: string
  departureAt: string
}

const themes: Record<string, {
  collection: string
  accent: RGB
  surface: RGB
}> = {
  'explorer class': {
    collection: 'ESSENTIAL COLLECTION',
    accent: rgb(.78, .75, .85),
    surface: rgb(.09, .075, .13),
  },
  'business orbital class': {
    collection: 'EXECUTIVE COLLECTION',
    accent: rgb(.75, .64, .98),
    surface: rgb(.12, .07, .20),
  },
  'first class': {
    collection: 'PRESTIGE COLLECTION',
    accent: rgb(.84, .88, .94),
    surface: rgb(.075, .10, .16),
  },
  'elite suite': {
    collection: 'IMPERIAL COLLECTION',
    accent: rgb(.91, .72, .64),
    surface: rgb(.16, .09, .14),
  },
  'sovereign private suite': {
    collection: 'SIGNATURE COLLECTION',
    accent: rgb(.88, .77, .53),
    surface: rgb(.10, .075, .13),
  },
}

export async function downloadBoardingPass(
  pass: BoardingDocument,
  opensAt: string,
  closesAt: string,
) {
  if (
    pass.state !== 'ISSUED' ||
    !pass.qrPayload ||
    pass.qrPayload !== pass.reference ||
    !/^ORV-BP-[A-F0-9]{24}$/.test(pass.reference)
  ) {
    throw new Error('A currently valid boarding credential is required.')
  }

  const theme = themes[pass.travelClass.trim().toLowerCase().replace(/\s+/g, ' ')]
    ?? themes['explorer class']

  const doc = await PDFDocument.create()

  doc.registerFontkit(fontkit)

  const response = await fetch(fontUrl)

  if (!response.ok) {
    throw new Error('Unable to load boarding document typography.')
  }

  const font = await doc.embedFont(
    await response.arrayBuffer(),
    { subset: true },
  )

  const supported = new Set(font.getCharacterSet())

  const page = doc.addPage([842, 460])

  const white = rgb(.98, .96, 1)
  const muted = rgb(.78, .75, .83)
  const black = rgb(.045, .035, .065)

  function text(
    value: string,
    x: number,
    y: number,
    size: number,
    color = white,
    width = 530,
  ) {
    const content = Array.from(
      value.replace(/[\r\n\t]/g, ' '),
    ).map(char =>
      supported.has(char.codePointAt(0) ?? 0)
        ? char : '?',
    ).join('')

    let adjusted = size

    while (
      font.widthOfTextAtSize(content, adjusted) > width &&
      adjusted > 8
    ) {
      adjusted -= .5
    }

    if (font.widthOfTextAtSize(content, adjusted) > width) {
      throw new Error('A boarding document field exceeds its available space.')
    }

    page.drawText(content, {
      x, y, size: adjusted, font, color,
    })
  }

  function field(
    title: string,
    value: string,
    x: number,
    y: number,
    width = 170,
  ) {
    text(title, x, y, 8, theme.accent, width)
    text(value, x, y - 19, 13, white, width)
  }

  const date = (value: string) =>
    new Date(value).toLocaleString('en-GB', {
      dateStyle: 'medium',
      timeStyle: 'short',
      timeZone: 'UTC',
    }) + ' UTC'

  page.drawRectangle({
    x: 0, y: 0,
    width: 842, height: 460,
    color: black,
  })

  page.drawRectangle({
    x: 12, y: 12,
    width: 818, height: 436,
    color: theme.surface,
    borderColor: theme.accent,
    borderWidth: .7,
  })

  for (let i = 0; i < 6; i++) {
    page.drawEllipse({
      x: 450,
      y: 380,
      xScale: 32 + i * 9,
      yScale: 12 + i * 5,
      borderColor: theme.accent,
      borderWidth: .4,
      borderOpacity: .12,
    })
  }

  text('O R V I A', 34, 410, 28, white)

  text('BEYOND THE ORDINARY',
    36, 388, 8, theme.accent)

  text(theme.collection,
    36, 369, 9, theme.accent)

  text('PREPARED EXCLUSIVELY FOR',
    34, 341, 8, muted)

  text(pass.passenger,
    34, 314, 25, white, 530)

  text(pass.travelClass.toUpperCase(),
    34, 289, 12, theme.accent)

  page.drawLine({
    start: { x: 34, y: 274 },
    end: { x: 558, y: 274 },
    thickness: .6,
    color: theme.accent,
    opacity: .5,
  })

  text('ORIGIN', 34, 255, 8, muted)
  text('DESTINATION', 275, 255, 8, muted)

  text('EARTH', 34, 224, 26, white, 140)

  text(pass.destination.toUpperCase(),
    275, 224, 26, white, 280)

  page.drawLine({
    start: { x: 180, y: 234 },
    end: { x: 250, y: 234 },
    thickness: .8,
    color: theme.accent,
  })

  for (const x of [180, 250]) {
    page.drawCircle({
      x, y: 234, size: 2,
      color: theme.accent,
    })
  }

  field('MISSION', pass.mission,
    34, 191, 330)

  field('SPACECRAFT', pass.spacecraft,
    390, 191, 168)

  field('DEPARTURE', date(pass.departureAt),
    34, 140, 330)

  field('ACCOMMODATION', pass.accommodation,
    390, 140, 168)

  field('BOARDING OPENS', date(opensAt),
    34, 89, 245)

  field('BOARDING CLOSES', date(closesAt),
    305, 89, 253)

  for (let y = 40; y < 430; y += 9) {
    page.drawLine({
      start: { x: 580, y },
      end: { x: 580, y: y + 4 },
      thickness: .6,
      color: theme.accent,
      opacity: .5,
    })
  }

  text('EXCLUSIVE ACCESS',
    602, 403, 16, theme.accent, 205)

  text('PERSONAL BOARDING CREDENTIAL',
    602, 381, 8, muted, 205)

  const qrData = await QRCode.toDataURL(
    pass.qrPayload,
    {
      width: 640,
      margin: 4,
      errorCorrectionLevel: 'M',
    },
  )

  const qr = await doc.embedPng(qrData)

  page.drawRectangle({
    x: 615, y: 175,
    width: 182, height: 182,
    color: rgb(1, 1, 1),
  })

  page.drawImage(qr, {
    x: 620, y: 180,
    width: 172, height: 172,
  })

  text(pass.reference,
    600, 150, 9, white, 214)

  text('Keep this credential private.',
    600, 128, 9, muted, 214)

  text('Staff verification is required.',
    600, 108, 9, muted, 214)

  text('Status at generation: Issued',
    600, 88, 9, theme.accent, 214)

  text(
    'SIMULATION ONLY - NOT VALID FOR REAL TRAVEL',
    34, 28, 9, theme.accent, 750,
  )

  doc.setTitle('ORVIA - Signature Boarding Credential')
  doc.setAuthor('ORVIA')

  const bytes = await doc.save()

  const blob = new Blob(
    [Uint8Array.from(bytes).buffer],
    { type: 'application/pdf' },
  )

  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')

  anchor.href = url
  anchor.download = 'ORVIA-Signature-Boarding-Pass.pdf'

  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()

  window.setTimeout(() => URL.revokeObjectURL(url), 10000)
}
