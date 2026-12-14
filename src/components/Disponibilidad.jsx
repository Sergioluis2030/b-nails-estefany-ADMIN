import { useState, useEffect } from 'react'
import {
  HORARIOS_ESTUDIO,
  MESES,
  DIAS_SEMANA,
  fechaKey,
  construirCeldasMes,
  formatearHora
} from '../utils/fechas'

export default function Disponibilidad({ apiUrl, token, refresh, showToast }) {
  const [month, setMonth] = useState(() => {
    const n = new Date()
    return new Date(n.getFullYear(), n.getMonth(), 1)
  })
  const [selectedFecha, setSelectedFecha] = useState(() => fechaKey(new Date()))
  const [bloqueosMes, setBloqueosMes] = useState([])
  const [loadingMes, setLoadingMes] = useState(true)
  const [errorMes, setErrorMes] = useState('')

  const [bloqueosDia, setBloqueosDia] = useState([])
  const [horariosDia, setHorariosDia] = useState({ bloqueado: false, ocupados: [], horasBloqueadas: [] })
  const [loadingDia, setLoadingDia] = useState(false)

  const [motivo, setMotivo] = useState('')
  const [horaInicio, setHoraInicio] = useState(HORARIOS_ESTUDIO[0])
  const [horaFin, setHoraFin] = useState('')
  const [guardando, setGuardando] = useState(false)
  const [eliminandoKey, setEliminandoKey] = useState(null)
  const [advertenciaCitas, setAdvertenciaCitas] = useState(null)
  const [cargaLocal, setCargaLocal] = useState(0)

  const y = month.getFullYear()
  const m = month.getMonth()
  const mesKey = `${y}-${String(m + 1).padStart(2, '0')}`
  const hoyKey = fechaKey(new Date())
  const celdas = construirCeldasMes(y, m)

  const getToken = () => token || localStorage.getItem('token') || ''

  useEffect(() => {
    let activo = true
    setLoadingMes(true)
    setErrorMes('')
    fetch(`${apiUrl}/api/bloqueos?mes=${mesKey}`)
      .then(async (res) => {
        const data = await res.json().catch(() => null)
        if (!activo) return
        if (!res.ok) {
          setErrorMes(data?.error || 'No se pudieron cargar los bloqueos')
          return
        }
        setBloqueosMes(Array.isArray(data) ? data : [])
      })
      .catch(() => {
        if (activo) setErrorMes('No se pudieron cargar los bloqueos')
      })
      .finally(() => {
        if (activo) setLoadingMes(false)
      })
    return () => {
      activo = false
    }
  }, [apiUrl, mesKey, refresh, cargaLocal])

  useEffect(() => {
    if (!selectedFecha) return
    let activo = true
    setLoadingDia(true)
    Promise.all([
      fetch(`${apiUrl}/api/bloqueos?fecha=${selectedFecha}`).then(async (r) => ({ ok: r.ok, data: await r.json().catch(() => null) })),
      fetch(`${apiUrl}/api/reservas/horarios/${selectedFecha}`).then(async (r) => ({ ok: r.ok, data: await r.json().catch(() => null) }))
    ])
      .then(([resBloq, resHor]) => {
        if (!activo) return
        if (resBloq.ok && Array.isArray(resBloq.data)) {
          setBloqueosDia(resBloq.data)
        }
        if (resHor.ok && resHor.data) {
          setHorariosDia({
            bloqueado: Boolean(resHor.data.bloqueado),
            motivo: resHor.data.motivo || '',
            ocupados: Array.isArray(resHor.data.ocupados) ? resHor.data.ocupados : [],
            horasBloqueadas: Array.isArray(resHor.data.horasBloqueadas) ? resHor.data.horasBloqueadas : []
          })
        }
      })
      .catch(() => {})
      .finally(() => {
        if (activo) setLoadingDia(false)
      })
    return () => {
      activo = false
    }
  }, [apiUrl, selectedFecha, refresh, cargaLocal])

  const cambiaMes = (offset) => {
    setMonth(new Date(y, m + offset, 1))
  }

  const seleccionarFecha = (fecha) => {
    if (!fecha) return
    setSelectedFecha(fecha)
    setAdvertenciaCitas(null)
    const [yy, mm] = fecha.split('-').map(Number)
    if (yy && mm && (yy !== y || mm - 1 !== m)) {
      setMonth(new Date(yy, mm - 1, 1))
    }
  }

  const idxInicio = HORARIOS_ESTUDIO.indexOf(horaInicio)
  const opcionesFin = HORARIOS_ESTUDIO.slice(idxInicio >= 0 ? idxInicio : 0)
  const horasSeleccionadas = (() => {
    if (!horaFin || horaFin === horaInicio) return [horaInicio]
    const idxFin = HORARIOS_ESTUDIO.indexOf(horaFin)
    if (idxInicio < 0 || idxFin < idxInicio) return [horaInicio]
    return HORARIOS_ESTUDIO.slice(idxInicio, idxFin + 1)
  })()

  const handleHoraInicioChange = (nueva) => {
    setHoraInicio(nueva)
    if (horaFin && HORARIOS_ESTUDIO.indexOf(horaFin) < HORARIOS_ESTUDIO.indexOf(nueva)) {
      setHoraFin('')
    }
  }

  const bloqueoDiaCompleto = bloqueosDia.find((b) => b.dia_completo || b.hora === null)
  const bloqueosPorHora = bloqueosDia.filter((b) => !b.dia_completo && b.hora)

  const recargar = () => setCargaLocal((k) => k + 1)

  const crearBloqueo = async (payload) => {
    setGuardando(true)
    setAdvertenciaCitas(null)
    try {
      const res = await fetch(`${apiUrl}/api/bloqueos`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${getToken()}`
        },
        body: JSON.stringify(payload)
      })
      const data = await res.json().catch(() => null)
      if (!res.ok) {
        showToast(data?.error || data?.message || 'No se pudo guardar el bloqueo')
        return
      }
      const omitidosTxt = data?.omitidos?.length
        ? ` (ya estaban bloqueados: ${data.omitidos.map(formatearHora).join(', ')})`
        : ''
      showToast(`${data?.message || 'Bloqueo guardado ✓'}${omitidosTxt}`)
      if (data?.advertencia || data?.citasAfectadas?.length) {
        setAdvertenciaCitas({
          mensaje: data.advertencia || `Existen ${data.citasAfectadas.length} cita(s) activa(s) en el horario bloqueado`,
          citas: data.citasAfectadas || []
        })
      }
      setMotivo('')
      recargar()
    } catch {
      showToast('No se pudo conectar con el servidor')
    } finally {
      setGuardando(false)
    }
  }

  const bloquearDiaCompleto = () => {
    crearBloqueo({
      fecha: selectedFecha,
      dia_completo: true,
      ...(motivo.trim() ? { motivo: motivo.trim() } : {})
    })
  }

  const bloquearRangoHorarios = () => {
    crearBloqueo({
      fecha: selectedFecha,
      horas: horasSeleccionadas,
      ...(motivo.trim() ? { motivo: motivo.trim() } : {})
    })
  }

  const eliminarPorId = async (id) => {
    setEliminandoKey(id)
    try {
      const res = await fetch(`${apiUrl}/api/bloqueos/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${getToken()}` }
      })
      const data = await res.json().catch(() => null)
      if (!res.ok) {
        showToast(data?.error || 'No se pudo eliminar el bloqueo')
        return
      }
      showToast('Bloqueo eliminado ✓')
      recargar()
    } catch {
      showToast('No se pudo eliminar el bloqueo')
    } finally {
      setEliminandoKey(null)
    }
  }

  const eliminarTodosDelDia = async (fecha) => {
    setEliminandoKey(`dia-${fecha}`)
    try {
      const res = await fetch(`${apiUrl}/api/bloqueos?fecha=${fecha}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${getToken()}` }
      })
      const data = await res.json().catch(() => null)
      if (!res.ok) {
        showToast(data?.error || 'No se pudieron eliminar los bloqueos del día')
        return
      }
      showToast('Día habilitado completamente ✓')
      recargar()
    } catch {
      showToast('No se pudieron eliminar los bloqueos del día')
    } finally {
      setEliminandoKey(null)
    }
  }

  const bloqueosAgrupadosPorFecha = bloqueosMes.reduce((acc, b) => {
    if (!acc[b.fecha]) acc[b.fecha] = []
    acc[b.fecha].push(b)
    return acc
  }, {})

  return (
    <div className="p-4 md:p-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-3 mb-6">
        <div>
          <h2 className="text-[32px] font-bold text-[var(--text-primary)] tracking-tight">Disponibilidad</h2>
          <p className="text-sm text-[var(--text-secondary)] mt-1">
            Selecciona una fecha para bloquear el día completo o un rango de horarios
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => cambiaMes(-1)}
            className="w-9 h-9 rounded-full bg-[var(--bg-card)] border border-[var(--border-card)] text-[var(--text-primary)] font-bold hover:border-[#b88a47]"
            style={{ boxShadow: 'var(--shadow-card)' }}
          >
            ←
          </button>
          <span className="min-w-[150px] text-center text-sm font-bold text-[var(--text-primary)]">
            {MESES[m]} {y}
          </span>
          <button
            onClick={() => cambiaMes(1)}
            className="w-9 h-9 rounded-full bg-[var(--bg-card)] border border-[var(--border-card)] text-[var(--text-primary)] font-bold hover:border-[#b88a47]"
            style={{ boxShadow: 'var(--shadow-card)' }}
          >
            →
          </button>
          <button
            onClick={() => {
              const n = new Date()
              setMonth(new Date(n.getFullYear(), n.getMonth(), 1))
              seleccionarFecha(fechaKey(n))
            }}
            className="ml-2 rounded-full bg-[#3f3322] hover:bg-[#2e2518] text-white text-xs font-bold px-4 py-2 transition"
          >
            Hoy
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-[1fr_390px] gap-6 items-start">
        <div className="space-y-6">
          <div
            className="bg-[var(--bg-card)] rounded-[24px] border border-[var(--border-card)] p-4 md:p-6"
            style={{ boxShadow: 'var(--shadow-card)' }}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <div className="flex flex-wrap items-center gap-2">
                {loadingMes && (
                  <span className="text-[11px] text-[var(--text-secondary)] bg-[var(--bg-app)] border border-[var(--border-card)] rounded-full px-3 py-1">
                    Cargando bloqueos...
                  </span>
                )}
                {!loadingMes && errorMes && (
                  <span className="text-[11px] text-red-600 bg-red-50 border border-red-100 rounded-full px-3 py-1">
                    {errorMes}
                  </span>
                )}
                {!loadingMes && !errorMes && (
                  <span className="text-[11px] text-[var(--text-secondary)] bg-[var(--bg-app)] border border-[var(--border-card)] rounded-full px-3 py-1">
                    {bloqueosMes.length} bloqueo(s) en {MESES[m]}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-3 text-[11px] text-[var(--text-secondary)]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-red-500 inline-block" /> Día completo
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-amber-500 inline-block" /> Horas bloqueadas
                </span>
              </div>
            </div>

            <div className="grid grid-cols-7 gap-1.5 mb-1.5">
              {DIAS_SEMANA.map((d, i) => (
                <div key={i} className="text-center text-[10px] font-bold uppercase tracking-wide text-[var(--text-secondary)] py-2">
                  {d}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-1.5">
              {celdas.map((c, i) => {
                const key = fechaKey(new Date(c.yy, c.mm, c.d))
                const lista = bloqueosAgrupadosPorFecha[key] || []
                const esCompleto = lista.some((b) => b.dia_completo || b.hora === null)
                const horas = lista.filter((b) => !b.dia_completo && b.hora)
                const esHoy = key === hoyKey
                const estaSeleccionado = key === selectedFecha

                let cellStyle = 'border-[var(--border-card)] bg-[var(--bg-card)] hover:border-[#b88a47]'
                if (c.other) {
                  cellStyle = 'bg-[var(--bg-app)] border-transparent opacity-60'
                } else if (esCompleto) {
                  cellStyle = 'bg-red-50 border-red-200 hover:border-red-400'
                } else if (horas.length > 0) {
                  cellStyle = 'bg-amber-50/70 border-amber-200 hover:border-amber-400'
                } else if (esHoy) {
                  cellStyle = 'border-[#b88a47] bg-[#fffdf8]'
                }

                return (
                  <button
                    type="button"
                    key={i}
                    onClick={() => seleccionarFecha(key)}
                    className={`min-h-[82px] md:min-h-[100px] rounded-xl border p-1.5 md:p-2 flex flex-col text-left transition ${cellStyle} ${
                      estaSeleccionado ? 'ring-2 ring-[#3f3322] ring-offset-1' : ''
                    }`}
                  >
                    <div className="w-full flex items-center justify-between gap-1">
                      <span
                        className={`text-[11px] md:text-xs font-bold ${
                          c.other
                            ? 'text-[var(--text-secondary)]/60'
                            : esCompleto
                            ? 'text-red-700'
                            : esHoy
                            ? 'text-[#9c743b]'
                            : 'text-[var(--text-primary)]'
                        }`}
                      >
                        {c.d}
                      </span>
                      {!c.other && esHoy && (
                        <span className="text-[9px] font-bold uppercase text-[#9c743b] hidden sm:inline">Hoy</span>
                      )}
                    </div>

                    <div className="mt-1.5 space-y-1 w-full overflow-hidden">
                      {esCompleto && (
                        <span className="block truncate rounded-md bg-red-600 text-white px-1.5 py-0.5 text-[9px] md:text-[10px] font-bold">
                          Bloqueado
                        </span>
                      )}
                      {!esCompleto &&
                        horas.slice(0, 2).map((b) => (
                          <span
                            key={b.id}
                            className="block truncate rounded-md bg-amber-100 text-amber-900 px-1.5 py-0.5 text-[9px] md:text-[10px] font-semibold"
                          >
                            {formatearHora(b.hora)}
                          </span>
                        ))}
                      {!esCompleto && horas.length > 2 && (
                        <span className="block text-[9px] font-bold text-amber-800 px-1">
                          +{horas.length - 2} más
                        </span>
                      )}
                    </div>
                  </button>
                )
              })}
            </div>
          </div>

          <div
            className="bg-[var(--bg-card)] rounded-[24px] border border-[var(--border-card)] p-4 md:p-6"
            style={{ boxShadow: 'var(--shadow-card)' }}
          >
            <h3 className="text-sm font-bold text-[var(--text-primary)] mb-3">
              Bloqueos activos en {MESES[m]} {y}
            </h3>
            {bloqueosMes.length === 0 ? (
              <p className="text-xs text-[var(--text-secondary)]">No hay días ni horarios bloqueados en este mes.</p>
            ) : (
              <div className="space-y-2">
                {bloqueosMes.map((b) => (
                  <div
                    key={b.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border-card)] bg-[var(--bg-app)] px-3.5 py-2.5"
                  >
                    <button
                      type="button"
                      onClick={() => seleccionarFecha(b.fecha)}
                      className="text-left min-w-0 flex-1"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-bold text-[var(--text-primary)]">{b.fecha}</span>
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                            b.dia_completo || b.hora === null
                              ? 'bg-red-100 text-red-700'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {b.dia_completo || b.hora === null ? 'Día completo' : formatearHora(b.hora)}
                        </span>
                        {b.motivo && (
                          <span className="text-xs text-[var(--text-secondary)] truncate">• {b.motivo}</span>
                        )}
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => eliminarPorId(b.id)}
                      disabled={eliminandoKey === b.id}
                      className="shrink-0 text-xs font-bold text-red-600 hover:text-red-800 disabled:opacity-50 px-2 py-1"
                    >
                      {eliminandoKey === b.id ? 'Quitando...' : 'Habilitar'}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div
          className="bg-[var(--bg-card)] rounded-[24px] border border-[var(--border-card)] p-5 md:p-6 space-y-5 xl:sticky xl:top-6"
          style={{ boxShadow: 'var(--shadow-card)' }}
        >
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#7d5c32]">Gestionar fecha</p>
            <div className="mt-2 flex items-center justify-between gap-3">
              <h3 className="text-xl font-bold text-[var(--text-primary)]">{selectedFecha}</h3>
              <input
                type="date"
                value={selectedFecha}
                onChange={(e) => seleccionarFecha(e.target.value)}
                className="text-xs font-semibold rounded-xl border border-[var(--border-card)] bg-[var(--bg-app)] px-3 py-2 text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[#b88a47]"
              />
            </div>
          </div>

          {advertenciaCitas && (
            <div className="rounded-2xl border border-amber-200 bg-amber-50 p-3.5 space-y-2">
              <p className="text-xs font-bold text-amber-900">{advertenciaCitas.mensaje}</p>
              {advertenciaCitas.citas.length > 0 && (
                <ul className="space-y-1 text-[11px] text-amber-800">
                  {advertenciaCitas.citas.map((c) => (
                    <li key={c.id} className="flex justify-between gap-2 border-t border-amber-200/70 pt-1">
                      <span className="font-semibold truncate">
                        {c.nombre} ({c.servicio})
                      </span>
                      <span className="shrink-0">
                        {formatearHora(c.horario)} • {c.estado}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          <div>
            <label className="block text-[10px] font-bold uppercase tracking-wide text-[var(--text-secondary)] mb-1.5">
              Motivo (opcional)
            </label>
            <input
              type="text"
              value={motivo}
              onChange={(e) => setMotivo(e.target.value)}
              placeholder="Ej. Feriado, Descanso, Cita personal..."
              className="w-full text-sm bg-[var(--bg-app)] border border-[var(--border-card)] rounded-xl px-3.5 py-2.5 text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[#b88a47]"
            />
          </div>

          <div className="pt-2 border-t border-[var(--border-card)] space-y-2.5">
            <p className="text-[10px] font-bold uppercase tracking-[0.15em] text-[var(--text-secondary)]">
              Bloqueo de día completo
            </p>
            {bloqueoDiaCompleto ? (
              <div className="rounded-2xl bg-red-50 border border-red-200 p-3.5 space-y-3">
                <div>
                  <p className="text-xs font-bold text-red-700">Este día está completamente bloqueado</p>
                  {bloqueoDiaCompleto.motivo && (
                    <p className="text-xs text-red-600 mt-0.5">Motivo: {bloqueoDiaCompleto.motivo}</p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => eliminarPorId(bloqueoDiaCompleto.id)}
                  disabled={eliminandoKey === bloqueoDiaCompleto.id}
                  className="w-full rounded-xl bg-white border border-red-300 hover:bg-red-100 text-red-700 text-xs font-bold py-2.5 transition disabled:opacity-60"
                >
                  {eliminandoKey === bloqueoDiaCompleto.id ? 'Habilitando...' : 'Habilitar día completo'}
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={bloquearDiaCompleto}
                disabled={guardando}
                className="w-full rounded-xl bg-[#DC2626] hover:bg-[#B91C1C] disabled:opacity-60 text-white text-xs font-bold py-3 transition"
              >
                {guardando ? 'Guardando...' : 'Bloquear todo el día'}
              </button>
            )}
          </div>

          <div className="pt-3 border-t border-[var(--border-card)] space-y-3">
            <p className="text-[10px] font-bold uppercase tracking-[0.15em] text-[var(--text-secondary)]">
              Bloquear por horario o rango
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wide text-[var(--text-secondary)] mb-1">
                  Desde horario
                </label>
                <select
                  value={horaInicio}
                  onChange={(e) => handleHoraInicioChange(e.target.value)}
                  disabled={Boolean(bloqueoDiaCompleto)}
                  className="w-full text-sm bg-[var(--bg-app)] border border-[var(--border-card)] rounded-xl px-3 py-2.5 text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[#b88a47] disabled:opacity-50"
                >
                  {HORARIOS_ESTUDIO.map((h) => (
                    <option key={h} value={h}>
                      {formatearHora(h)}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wide text-[var(--text-secondary)] mb-1">
                  Hasta horario
                </label>
                <select
                  value={horaFin}
                  onChange={(e) => setHoraFin(e.target.value)}
                  disabled={Boolean(bloqueoDiaCompleto)}
                  className="w-full text-sm bg-[var(--bg-app)] border border-[var(--border-card)] rounded-xl px-3 py-2.5 text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[#b88a47] disabled:opacity-50"
                >
                  <option value="">Solo ese horario</option>
                  {opcionesFin.map((h) => (
                    <option key={h} value={h}>
                      {formatearHora(h)}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {!bloqueoDiaCompleto && (
              <p className="text-[11px] text-[var(--text-secondary)]">
                Se {horasSeleccionadas.length === 1 ? 'bloqueará' : `bloquearán ${horasSeleccionadas.length} horarios`}:{' '}
                <span className="font-semibold text-[var(--text-primary)]">
                  {horasSeleccionadas.map(formatearHora).join(', ')}
                </span>
              </p>
            )}

            <button
              type="button"
              onClick={bloquearRangoHorarios}
              disabled={guardando || Boolean(bloqueoDiaCompleto)}
              className="w-full rounded-xl bg-[#3f3322] hover:bg-[#2e2518] disabled:opacity-50 text-white text-xs font-bold py-3 transition"
            >
              {guardando
                ? 'Bloqueando...'
                : horasSeleccionadas.length > 1
                ? `Bloquear ${horasSeleccionadas.length} horarios`
                : 'Bloquear horario'}
            </button>
          </div>

          <div className="pt-3 border-t border-[var(--border-card)] space-y-2.5">
            <div className="flex items-center justify-between">
              <p className="text-[10px] font-bold uppercase tracking-[0.15em] text-[var(--text-secondary)]">
                Estado de horarios del día
              </p>
              {bloqueosDia.length > 0 && !bloqueoDiaCompleto && (
                <button
                  type="button"
                  onClick={() => eliminarTodosDelDia(selectedFecha)}
                  disabled={eliminandoKey === `dia-${selectedFecha}`}
                  className="text-[11px] font-bold text-red-600 hover:underline disabled:opacity-50"
                >
                  Habilitar todos
                </button>
              )}
            </div>

            {loadingDia ? (
              <p className="text-xs text-[var(--text-secondary)]">Cargando horarios...</p>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                {HORARIOS_ESTUDIO.map((h) => {
                  const bloqueo = bloqueosPorHora.find((b) => b.hora === h)
                  const bloqueadoCompleto = Boolean(bloqueoDiaCompleto || horariosDia.bloqueado)
                  const ocupadoCita =
                    !bloqueadoCompleto &&
                    !bloqueo &&
                    horariosDia.ocupados.includes(h) &&
                    !horariosDia.horasBloqueadas.includes(h)

                  if (bloqueadoCompleto) {
                    return (
                      <div
                        key={h}
                        className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 flex items-center justify-between text-xs"
                      >
                        <span className="font-semibold text-red-700">{formatearHora(h)}</span>
                        <span className="text-[10px] font-bold text-red-600">Bloq.</span>
                      </div>
                    )
                  }

                  if (bloqueo) {
                    return (
                      <div
                        key={h}
                        className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 flex items-center justify-between gap-1 text-xs"
                      >
                        <span className="font-semibold text-amber-900 truncate" title={bloqueo.motivo || 'Bloqueado'}>
                          {formatearHora(h)}
                        </span>
                        <button
                          type="button"
                          onClick={() => eliminarPorId(bloqueo.id)}
                          disabled={eliminandoKey === bloqueo.id}
                          className="text-[10px] font-bold text-red-600 hover:text-red-800 shrink-0"
                          title="Desbloquear horario"
                        >
                          {eliminandoKey === bloqueo.id ? '...' : '✕'}
                        </button>
                      </div>
                    )
                  }

                  if (ocupadoCita) {
                    return (
                      <div
                        key={h}
                        className="rounded-xl border border-[#BBF7D0] bg-[#DCFCE7] px-3 py-2 flex items-center justify-between text-xs"
                      >
                        <span className="font-semibold text-[#166534]">{formatearHora(h)}</span>
                        <span className="text-[10px] font-bold text-[#166534]">Cita</span>
                      </div>
                    )
                  }

                  return (
                    <div
                      key={h}
                      className="rounded-xl border border-[var(--border-card)] bg-[var(--bg-app)] px-3 py-2 flex items-center justify-between text-xs"
                    >
                      <span className="font-medium text-[var(--text-primary)]">{formatearHora(h)}</span>
                      <span className="text-[10px] text-[var(--text-secondary)]">Libre</span>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
