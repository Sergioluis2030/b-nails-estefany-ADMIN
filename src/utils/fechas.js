export const HORARIOS_ESTUDIO = ['08:30', '11:00', '14:00', '16:30', '18:30', '20:00']

export const MESES = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'
]

export const DIAS_SEMANA = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom']

export const formatearFecha = (iso) => {
  if (!iso) return ''
  if (/^\d{4}-\d{2}-\d{2}$/.test(String(iso))) return String(iso)
  const f = new Date(iso)
  if (isNaN(f)) return String(iso).slice(0, 10)
  return `${f.getFullYear()}-${String(f.getMonth() + 1).padStart(2, '0')}-${String(f.getDate()).padStart(2, '0')}`
}

export const formatearHora = (h) => {
  if (!h) return ''
  if (/AM|PM/i.test(h)) return h
  const [hh, mm] = String(h).split(':').map(Number)
  if (isNaN(hh)) return h
  const meridiano = hh >= 12 ? 'PM' : 'AM'
  const hora12 = hh % 12 === 0 ? 12 : hh % 12
  return `${hora12}:${String(mm).padStart(2, '0')} ${meridiano}`
}

export const fechaKey = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

export const construirCeldasMes = (y, m) => {
  const offset = (new Date(y, m, 1).getDay() + 6) % 7
  const daysInMonth = new Date(y, m + 1, 0).getDate()
  const prevDays = new Date(y, m, 0).getDate()
  const celdas = []
  for (let i = 0; i < offset; i++) {
    celdas.push({ d: prevDays - offset + 1 + i, other: true, yy: m === 0 ? y - 1 : y, mm: (m + 11) % 12 })
  }
  for (let d = 1; d <= daysInMonth; d++) {
    celdas.push({ d, other: false, yy: y, mm: m })
  }
  const pad = (7 - (celdas.length % 7)) % 7
  for (let d = 1; d <= pad; d++) {
    celdas.push({ d, other: true, yy: m === 11 ? y + 1 : y, mm: (m + 1) % 12 })
  }
  return celdas
}
