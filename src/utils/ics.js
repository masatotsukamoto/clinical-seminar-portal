export function generateIcs(seminar) {
  const dateStr = seminar.date.replace(/-/g, '')
  const startDt = `${dateStr}T${seminar.startTime.replace(':', '')}00`
  const endDt = `${dateStr}T${seminar.endTime.replace(':', '')}00`

  const ics = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Clinical Seminar Portal//JA',
    'BEGIN:VEVENT',
    `DTSTART;TZID=Asia/Tokyo:${startDt}`,
    `DTEND;TZID=Asia/Tokyo:${endDt}`,
    `SUMMARY:${seminar.title}`,
    `DESCRIPTION:主催: ${seminar.organizer}\\n費用: ${seminar.costDetail}\\n形式: ${seminar.format}\\n公式ページ: ${seminar.officialUrl}`,
    `URL:${seminar.officialUrl}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n')

  const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `seminar-${seminar.id}.ics`
  a.click()
  URL.revokeObjectURL(url)
}
