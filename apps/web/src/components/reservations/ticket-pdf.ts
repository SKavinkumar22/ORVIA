import fontkit from '@pdf-lib/fontkit'
import { grayscale, PageSizes, PDFDocument, type PDFFont } from 'pdf-lib'
import regular from 'dejavu-fonts-ttf/ttf/DejaVuSans.ttf?url'
import bold from 'dejavu-fonts-ttf/ttf/DejaVuSans-Bold.ttf?url'
import type { Reservation } from './reservation-data'

type Passenger = { name: string | null; accommodation: string }
type Cell = [width: number, label: string, value: string]
const disclaimer = 'SIMULATION ONLY — NOT VALID FOR REAL BOARDING OR TRANSPORTATION.'
const date = (instant: Date, options: Intl.DateTimeFormatOptions) =>
  instant.toLocaleDateString('en-GB', { ...options, timeZone: 'UTC' })
const day = (instant: Date) => date(instant, { day: '2-digit', month: 'short', year: 'numeric' })
const time = (instant: Date) => instant.toISOString().slice(11, 16) + ' UTC'

async function loadFont(doc: PDFDocument, url: string) {
  const response = await fetch(url)
  if (!response.ok) throw Error('Itinerary font unavailable')
  return doc.embedFont(await response.arrayBuffer(), {
    subset: true, features: { liga: false, clig: false, kern: false },
  })
}

function wrap(value: string, font: PDFFont, size: number, width: number) {
  const lines = ['']
  for (const word of value.trim().normalize().split(/\s+/u)) {
    const last = lines.length - 1
    const next = (lines[last] + ' ' + word).trim()
    if (font.widthOfTextAtSize(next, size) <= width) {
      lines[last] = next
      continue
    }
    if (lines[last]) lines.push('')
    for (const char of word) {
      if (font.widthOfTextAtSize(lines[lines.length - 1] + char, size) > width) lines.push('')
      lines[lines.length - 1] += char
    }
  }
  return lines
}

// Both outputs use the same coordinates, in points from the top left of A4.
function itinerary(doc: PDFDocument, fonts: PDFFont[], item: Reservation, person: Passenger,
  number: number, total: number, sheet?: HTMLElement) {
  const page = doc.addPage(PageSizes.A4)
  const height = page.getHeight()
  function span(x: number, y: number) {
    const node = document.createElement('span')
    node.style.left = x + 'pt'
    node.style.top = y + 'pt'
    sheet!.appendChild(node)
    return node
  }
  function text(value: string, x: number, y: number, size = 10, strong = false, shade = 0.1) {
    const font = fonts[Number(strong)]
    page.drawText(value, { x, y: height - y - size, size, font, color: grayscale(shade) })
    if (sheet) {
      const node = span(x, y)
      node.textContent = value
      node.style.font = size + 'pt/1.2 ' + (strong ? 'ItineraryBold' : 'ItineraryRegular')
      node.style.color = 'hsl(0 0% ' + shade * 100 + '%)'
    }
  }
  function box(x: number, y: number, width: number, h: number, gray = 1) {
    page.drawRectangle({ x, y: height - y - h, width, height: h, color: grayscale(gray),
      borderWidth: 0.5, borderColor: grayscale(0.55) })
    if (sheet) Object.assign(span(x, y).style, { width: width + 'pt', height: h + 'pt',
      background: 'hsl(0 0% ' + gray * 100 + '%)', border: '0.5pt solid #888', boxSizing: 'border-box' })
  }

  const from = new Date(item.departureAt)
  const to = new Date(item.arrivalAt)
  const minutes = Math.round((+to - +from) / 60000)
  const duration = [Math.floor(minutes / 1440) + 'd', Math.floor(minutes / 60) % 24 + 'h',
    minutes % 60 + 'm'].filter(part => !part.startsWith('0')).join(' ')
  const name = person.name || 'Not assigned'
  const ref = item.reference || item.id
  let y = 40
  function row(cells: Cell[]) {
    const content = cells.map(([width,, value]) => wrap(value, fonts[0], 9.5, width - 16))
    const h = Math.max(...content.map(lines => lines.length)) * 13 + 15
    let x = 36
    cells.forEach(([width, label], index) => {
      box(x, y, width, 21, 0.93)
      text(label, x + 7, y + 6, 7.5, true, 0.23)
      const cancelled = label.endsWith('STATUS') && item.status === 'CANCELLED'
      box(x, y + 21, width, h, cancelled ? 0.86 : 1)
      content[index].forEach((line, i) => text(line, x + 7, y + 28 + i * 13, 9.5, cancelled))
      x += width
    })
    y += 21 + h
  }

  text('ORVIA', 36, y, 14, true)
  text('ELECTRONIC TICKET  /  TRAVEL ITINERARY', 342, y + 4, 8.5, true)
  y += 28
  box(36, y, 523, 1, 0.2)
  y += 14
  for (const line of wrap(day(from).toUpperCase() + '   /   TRIP TO ' + item.destination.name.toUpperCase(), fonts[1], 13, 520)) {
    text(line, 36, y, 13, true)
    y += 18
  }
  y += 10
  row([[296, 'PREPARED FOR', name], [227, 'RESERVATION REFERENCE', ref]])
  y += 26
  text('DEPARTURE: ' + date(from, {weekday:'long', day:'numeric', month:'long', year:'numeric'}).toUpperCase(), 36, y, 10, true)
  text('ORVIA', 519, y, 10, true)
  y += 22
  row([[148, 'ORVIA MISSION', item.mission.name], [222, 'ROUTE', 'Earth  →  ' + item.destination.name],
    [153, 'SPACECRAFT', item.spacecraft.name]])
  row([[148, 'JOURNEY DURATION', duration || 'Unavailable'], [111, 'DEPARTURE', day(from)],
    [111, 'ARRIVAL', day(to)], [153, 'RESERVATION STATUS', item.status]])
  row([[148, 'TIME STANDARD', 'UTC'], [111, 'DEPARTURE TIME', time(from)],
    [111, 'ARRIVAL TIME', time(to)], [153, 'DESTINATION', item.destination.name]])
  y += 24
  text('PASSENGER INFORMATION', 36, y, 10, true)
  y += 20
  row([[192, 'PASSENGER NAME', name], [91, item.kind, person.accommodation],
    [136, 'TRAVEL CLASS', item.travelClass.name], [104, 'STATUS', item.status]])
  if (y > 741) throw Error('Itinerary exceeds page limits')
  box(36, 748, 523, 1, 0.4)
  text('Reservation reference   ' + ref, 36, 761, 8.5)
  text('Page ' + number + ' of ' + total, 501, 761, 8.5)
  text(disclaimer, 36, 783, 8.5, true)
}

export async function exportItinerary(item: Reservation, people: Passenger[], print: boolean) {
  const doc = await PDFDocument.create()
  doc.registerFontkit(fontkit)
  doc.setTitle('ORVIA electronic ticket / travel itinerary — simulation only')
  doc.setLanguage('en-GB')
  const fonts = await Promise.all([loadFont(doc, regular), loadFont(doc, bold)])
  const sheet = print ? document.createElement('article') : undefined
  people.forEach((person, i) => itinerary(doc, fonts, item, person, i + 1, people.length, sheet))
  if (sheet) {
    await Promise.all([document.fonts.load('10pt ItineraryRegular'), document.fonts.load('10pt ItineraryBold')])
    sheet.className = 'ot-print'
    sheet.setAttribute('aria-label', 'Itinerary for ' + people[0].name)
    document.body.appendChild(sheet)
    try { window.print() } finally {
      sheet.remove()
    }
    return
  }
  const url = URL.createObjectURL(new Blob([new Uint8Array(await doc.save())], { type: 'application/pdf' }))
  const link = document.createElement('a')
  link.href = url
  link.download = item.reference + '-' + (people.length > 1 ? 'all' : people[0].accommodation) + '.pdf'
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 60000)
}
