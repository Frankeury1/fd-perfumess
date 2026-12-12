import { useEffect, useMemo, useState } from 'react'
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts'
import { Toast, useToast } from '../components/Toast'
import { fmt, fechaLegible, descargarCSV, numVenta } from '../lib/format'
import { listarLineasActivas } from '../services/ventas'
import { listarTodosPerfumes } from '../services/perfumes'
import { listarDecants } from '../services/decants'

const SIN_COMPROBANTE = 'Sin registrar (ventas anteriores)'

export default function Reportes({ session }) {
  const uid = session.user.id
  const { toast, show } = useToast()
  const [lineas, setLineas]     = useState([])
  const [perfumes, setPerfumes] = useState([])
  const [decants, setDecants]   = useState([])
  const [cargando, setCargando] = useState(true)
  const [tipo, setTipo]         = useState('Todos')
  const [desde, setDesde]       = useState('')
  const [hasta, setHasta]       = useState('')
  const [producto, setProducto] = useState('')

  useEffect(() => {
    Promise.all([listarLineasActivas(uid), listarTodosPerfumes(uid), listarDecants(uid)])
      .then(([l, p, d]) => { setLineas(l); setPerfumes(p); setDecants(d) })
      .catch(e => show(e.message, 'error'))
      .finally(() => setCargando(false))
  }, [uid])

  const filtradas = useMemo(() => {
    const q = producto.trim().toLowerCase()
    return lineas.filter(v =>
      (tipo === 'Todos' || v.tipo === tipo) &&
      (!desde || v.fecha >= desde) &&
      (!hasta || v.fecha <= hasta) &&
      (!q || (v.nombre || '').toLowerCase().includes(q)))
  }, [lineas, tipo, desde, hasta, producto])

  const totalVendido   = filtradas.reduce((s, v) => s + (v.total || 0), 0)
  const unidades       = filtradas.reduce((s, v) => s + (v.cant || 0), 0)
  const gananciaPerf   = filtradas.filter(v => v.tipo === 'Perfume Completo').reduce((s, v) => s + (v.ganancia || 0), 0)
  const nVentas        = new Set(filtradas.map(v => v.comprobante_id || v.id)).size

  const porDia = useMemo(() => {
    const m = {}
    filtradas.forEach(v => { m[v.fecha] = (m[v.fecha] || 0) + (v.total || 0) })
    return Object.entries(m).sort(([a], [b]) => a.localeCompare(b)).slice(-31)
      .map(([fecha, total]) => ({ dia: fecha.slice(5).split('-').reverse().join('/'), total }))
  }, [filtradas])

  const porProducto = useMemo(() => {
    const m = {}
    filtradas.forEach(v => {
      m[v.nombre] ||= { nombre: v.nombre, total: 0, uds: 0 }
      m[v.nombre].total += v.total || 0
      m[v.nombre].uds += v.cant || 0
    })
    return Object.values(m).sort((a, b) => b.total - a.total).slice(0, 8)
  }, [filtradas])

  const porMetodo = useMemo(() => {
    const m = {}
    filtradas.forEach(v => {
      const k = v.comprobante?.metodo_pago || SIN_COMPROBANTE
      m[k] = (m[k] || 0) + (v.total || 0)
    })
    return Object.entries(m).sort(([, a], [, b]) => b - a)
  }, [filtradas])

  const porTipo = useMemo(() => {
    const m = {}
    filtradas.forEach(v => { m[v.tipo] = (m[v.tipo] || 0) + (v.total || 0) })
    return Object.entries(m)
  }, [filtradas])

  // Inventario actual (no depende de los filtros de ventas)
  const existencias = useMemo(() => [
    ...perfumes.map(p => ({ id: 'p' + p.id, nombre: p.nombre, tipo: 'Perfume', unidad: 'uds.', stock: p.stock || 0, alerta: p.alerta_stock ?? 2, activo: p.estado === 'Activo' })),
    ...decants.map(d => ({ id: 'd' + d.id, nombre: d.nombre, tipo: 'Decant', unidad: 'muestras', stock: d.stock || 0, alerta: d.alerta_stock ?? 10, activo: true })),
  ].sort((a, b) => a.nombre.localeCompare(b.nombre)), [perfumes, decants])
  const bajos = existencias.filter(x => x.activo && x.stock <= x.alerta)

  function exportar() {
    if (!filtradas.length) return show('No hay ventas para exportar con estos filtros.', 'error')
    descargarCSV(`ventas-${new Date().toISOString().slice(0, 10)}.csv`, [
      ['Fecha', 'N° venta', 'Cliente', 'Producto', 'Tipo', 'ml', 'Cantidad', 'Precio unitario', 'Total', 'Método de pago'],
      ...filtradas.map(v => [
        v.fecha, v.comprobante?.numero ? numVenta(v.comprobante.numero) : '', v.cliente || '', v.nombre, v.tipo,
        v.ml ?? '', v.cant, v.precio, v.total, v.comprobante?.metodo_pago || SIN_COMPROBANTE,
      ]),
    ])
  }

  return (
    <div>
      <Toast toast={toast} />
      <h1 className="text-2xl font-bold mb-1">Reportes</h1>
      <p className="text-gray-400 text-sm mb-6">Totales de ventas completadas. Las ventas anuladas no se incluyen</p>

      <div className="card mb-6 flex gap-4 flex-wrap items-end">
        <div>
          <label className="text-xs text-gray-400 mb-1.5 block">Tipo de venta</label>
          <select className="input" value={tipo} onChange={e => setTipo(e.target.value)}>
            <option>Todos</option><option>Decant</option><option>Perfume Completo</option>
          </select>
        </div>
        <div>
          <label className="text-xs text-gray-400 mb-1.5 block">Producto</label>
          <input className="input" placeholder="ej. Mandarin" value={producto} onChange={e => setProducto(e.target.value)} />
        </div>
        <div>
          <label className="text-xs text-gray-400 mb-1.5 block">Desde</label>
          <input className="input" type="date" value={desde} onChange={e => setDesde(e.target.value)} />
        </div>
        <div>
          <label className="text-xs text-gray-400 mb-1.5 block">Hasta</label>
          <input className="input" type="date" value={hasta} onChange={e => setHasta(e.target.value)} />
        </div>
        {(tipo !== 'Todos' || desde || hasta || producto) && (
          <button className="btn-ghost" onClick={() => { setTipo('Todos'); setDesde(''); setHasta(''); setProducto('') }}>Limpiar filtros</button>
        )}
        <button className="btn-secondary ml-auto" onClick={exportar}>⬇ Exportar CSV</button>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-2">
        <div className="card"><p className="text-xs text-gray-500 mb-1">Total vendido</p><p className="text-2xl font-bold text-blue-400">{fmt(totalVendido)}</p></div>
        <div className="card"><p className="text-xs text-gray-500 mb-1">Ventas</p><p className="text-2xl font-bold text-gray-100">{nVentas}</p></div>
        <div className="card"><p className="text-xs text-gray-500 mb-1">Unidades vendidas</p><p className="text-2xl font-bold text-gray-100">{unidades}</p></div>
        <div className="card"><p className="text-xs text-gray-500 mb-1">Ganancia perfumes completos</p><p className="text-2xl font-bold text-emerald-400">{fmt(gananciaPerf)}</p></div>
      </div>
      <p className="text-[11px] text-gray-600 mb-6">La ganancia real de los decants se calcula de forma acumulada en Totales (se descuenta su costo hasta cubrirlo).</p>

      {cargando ? <p className="text-center text-gray-600 py-10 text-xs">Cargando...</p> : !lineas.length ? (
        <div className="card text-center text-gray-500 text-sm py-10">Aún no hay ventas registradas. Cuando registres ventas verás aquí sus reportes.</div>
      ) : (
        <>
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-6">
            <div className="card lg:col-span-2">
              <h2 className="text-sm font-semibold text-gray-300 mb-4">Ventas por día {porDia.length === 31 && <span className="text-xs text-gray-600">(últimos 31 días con ventas)</span>}</h2>
              {porDia.length ? (
                <ResponsiveContainer width="100%" height={220}>
                  <BarChart data={porDia}>
                    <CartesianGrid stroke="#1f2937" vertical={false} />
                    <XAxis dataKey="dia" tick={{ fill: '#6b7280', fontSize: 11 }} />
                    <YAxis tick={{ fill: '#6b7280', fontSize: 11 }} />
                    <Tooltip formatter={v => fmt(v)} contentStyle={{ background: '#111827', border: '1px solid #374151', borderRadius: 8, color: '#f9fafb' }} />
                    <Bar dataKey="total" fill="#9a2fc0" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              ) : <p className="text-center text-gray-600 py-10 text-xs">Sin ventas con estos filtros.</p>}
            </div>

            <div className="card">
              <h2 className="text-sm font-semibold text-gray-300 mb-4">Por método de pago</h2>
              <div className="space-y-3">
                {porMetodo.length ? porMetodo.map(([m, t]) => (
                  <div key={m} className="flex items-center justify-between gap-2">
                    <span className="text-sm text-gray-300">{m}</span>
                    <span className="text-sm font-semibold text-gray-100">{fmt(t)}</span>
                  </div>
                )) : <p className="text-center text-gray-600 py-6 text-xs">Sin datos</p>}
              </div>
              <h2 className="text-sm font-semibold text-gray-300 mt-6 mb-3">Por tipo de venta</h2>
              <div className="space-y-2">
                {porTipo.length ? porTipo.map(([t, total]) => (
                  <div key={t} className="flex items-center justify-between">
                    <span className={t === 'Decant' ? 'badge-decant' : 'badge-perfume'}>{t}</span>
                    <span className="text-sm font-semibold text-gray-100">{fmt(total)}</span>
                  </div>
                )) : <p className="text-center text-gray-600 py-4 text-xs">Sin datos</p>}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
            <div className="card">
              <h2 className="text-sm font-semibold text-gray-300 mb-4">Productos más vendidos</h2>
              {porProducto.length ? (
                <div className="space-y-3">
                  {porProducto.map((r, i) => (
                    <div key={r.nombre}>
                      <div className="flex justify-between text-sm">
                        <span className="text-gray-200 truncate">{i + 1}. {r.nombre}</span>
                        <span className="font-semibold text-blue-400 ml-2">{fmt(r.total)} <span className="text-xs text-gray-500 font-normal">· {r.uds} uds.</span></span>
                      </div>
                      <div className="bg-gray-800 rounded-full h-1.5 mt-1">
                        <div className="bg-brand-500 h-1.5 rounded-full" style={{ width: `${(r.total / porProducto[0].total) * 100}%` }} />
                      </div>
                    </div>
                  ))}
                </div>
              ) : <p className="text-center text-gray-600 py-6 text-xs">Sin ventas con estos filtros.</p>}
            </div>

            <div className="card">
              <h2 className="text-sm font-semibold text-gray-300 mb-1">Inventario bajo</h2>
              <p className="text-xs text-gray-600 mb-3">Productos activos en o por debajo de su alerta de stock</p>
              {bajos.length ? (
                <div className="space-y-2 max-h-64 overflow-auto">
                  {bajos.map(x => (
                    <div key={x.id} className="flex items-center justify-between bg-amber-950/20 border border-amber-900/60 rounded-lg px-3 py-2">
                      <div>
                        <p className="text-sm text-gray-100">{x.nombre}</p>
                        <p className="text-xs text-gray-500">{x.tipo} · alerta en {x.alerta}</p>
                      </div>
                      <span className={`text-xs font-bold ${x.stock <= 0 ? 'text-red-400' : 'text-amber-400'}`}>{x.stock <= 0 ? 'Agotado' : `${x.stock} ${x.unidad}`}</span>
                    </div>
                  ))}
                </div>
              ) : <p className="text-center text-gray-600 py-6 text-xs">Ningún producto con inventario bajo. 👍</p>}
            </div>
          </div>

          <div className="card mb-6">
            <h2 className="text-sm font-semibold text-gray-300 mb-4">Existencias actuales</h2>
            <div className="overflow-x-auto max-h-80 overflow-y-auto">
              <table className="w-full text-sm">
                <thead className="sticky top-0 bg-gray-900">
                  <tr className="text-xs text-gray-500 border-b border-gray-800">
                    <th className="text-left pb-2 pr-3">Producto</th><th className="text-left pb-2 pr-3">Tipo</th>
                    <th className="text-right pb-2 pr-3">Stock</th><th className="text-center pb-2">Estado</th>
                  </tr>
                </thead>
                <tbody>
                  {existencias.length ? existencias.map(x => (
                    <tr key={x.id} className="border-b border-gray-800/50 last:border-0">
                      <td className="py-2 pr-3 text-gray-100">{x.nombre}</td>
                      <td className="py-2 pr-3"><span className={x.tipo === 'Decant' ? 'badge-decant' : 'badge-perfume'}>{x.tipo}</span></td>
                      <td className="py-2 pr-3 text-right text-gray-300">{x.stock} {x.unidad}</td>
                      <td className="py-2 text-center text-xs">
                        {!x.activo ? <span className="text-gray-500">Inactivo</span>
                          : x.stock <= 0 ? <span className="text-red-400">Agotado</span>
                          : x.stock <= x.alerta ? <span className="text-amber-400">Stock bajo</span>
                          : <span className="text-emerald-400">Normal</span>}
                      </td>
                    </tr>
                  )) : <tr><td colSpan={4} className="text-center text-gray-600 py-6 text-xs">Sin productos.</td></tr>}
                </tbody>
              </table>
            </div>
          </div>

          <div className="card">
            <h2 className="text-sm font-semibold text-gray-300 mb-4">Detalle de ventas filtradas <span className="text-xs text-gray-600 font-normal">({filtradas.length})</span></h2>
            <div className="overflow-x-auto max-h-96 overflow-y-auto">
              <table className="w-full text-sm">
                <thead className="sticky top-0 bg-gray-900">
                  <tr className="text-xs text-gray-500 border-b border-gray-800">
                    <th className="text-left pb-2 pr-3">Fecha</th><th className="text-left pb-2 pr-3">N°</th>
                    <th className="text-left pb-2 pr-3">Producto</th><th className="text-left pb-2 pr-3">Tipo</th>
                    <th className="text-right pb-2 pr-3">Cant.</th><th className="text-right pb-2">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {filtradas.length ? filtradas.slice().reverse().map(v => (
                    <tr key={v.id} className="border-b border-gray-800/50 last:border-0">
                      <td className="py-2.5 pr-3 text-gray-400">{fechaLegible(v.fecha)}</td>
                      <td className="py-2.5 pr-3 font-mono text-xs text-gray-500">{v.comprobante?.numero ? numVenta(v.comprobante.numero) : '—'}</td>
                      <td className="py-2.5 pr-3 text-gray-100">{v.nombre}</td>
                      <td className="py-2.5 pr-3"><span className={v.tipo === 'Decant' ? 'badge-decant' : 'badge-perfume'}>{v.tipo}</span></td>
                      <td className="py-2.5 pr-3 text-right text-gray-400">{v.cant}</td>
                      <td className="py-2.5 text-right text-blue-400 font-medium">{fmt(v.total)}</td>
                    </tr>
                  )) : <tr><td colSpan={6} className="text-center text-gray-600 py-8 text-xs">No hay ventas en este rango.</td></tr>}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
