// Formatos para República Dominicana

export const fmt = n =>
  'RD$' + Number(n || 0).toLocaleString('es-DO', { minimumFractionDigits: 0, maximumFractionDigits: 2 })

// Fecha de hoy (YYYY-MM-DD) en hora de República Dominicana
export const hoyRD = () =>
  new Date().toLocaleDateString('en-CA', { timeZone: 'America/Santo_Domingo' })

// 'YYYY-MM-DD' o ISO -> "18 oct 2026"
export function fechaLegible(fecha) {
  if (!fecha) return '—'
  const s = String(fecha)
  const d = new Date(s.length <= 10 ? s + 'T12:00:00' : s)
  return d.toLocaleDateString('es-DO', { day: '2-digit', month: 'short', year: 'numeric' })
}

export const fechaHora = iso =>
  new Date(iso).toLocaleString('es-DO', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Santo_Domingo' })

export const numVenta = n => 'V-' + String(n).padStart(5, '0')

// Descarga un CSV (abre bien en Excel: UTF-8 con BOM)
export function descargarCSV(nombreArchivo, filas) {
  const esc = v => {
    const s = v == null ? '' : String(v)
    return /[",\n;]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s
  }
  const contenido = '\uFEFF' + filas.map(f => f.map(esc).join(',')).join('\r\n')
  const url = URL.createObjectURL(new Blob([contenido], { type: 'text/csv;charset=utf-8;' }))
  const a = document.createElement('a')
  a.href = url
  a.download = nombreArchivo
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}
