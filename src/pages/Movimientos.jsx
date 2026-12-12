import { useCallback, useEffect, useState } from 'react'
import { Toast, useToast } from '../components/Toast'
import Paginacion from '../components/Paginacion'
import { useDebounce } from '../lib/useDebounce'
import { fechaHora } from '../lib/format'
import { listarMovimientos } from '../services/inventario'

const PAGE_SIZE = 20
const tipoColor = {
  'Entrada':   'text-emerald-400 bg-emerald-950 border-emerald-900',
  'Salida':    'text-orange-400 bg-orange-950 border-orange-900',
  'Venta':     'text-blue-400 bg-blue-950 border-blue-900',
  'Anulación': 'text-purple-400 bg-purple-950 border-purple-900',
  'Ajuste':    'text-amber-400 bg-amber-950 border-amber-900',
}

export default function Movimientos({ session }) {
  const uid = session.user.id
  const { toast, show } = useToast()
  const [datos, setDatos]       = useState({ filas: [], total: 0 })
  const [cargando, setCargando] = useState(true)
  const [page, setPage]         = useState(1)
  const [f, setF] = useState({ tipo: 'Todos', productoTipo: 'Todos', busqueda: '', desde: '', hasta: '' })
  const buscar = useDebounce(f.busqueda)
  const set = k => e => setF(x => ({ ...x, [k]: e.target.value }))

  const cargar = useCallback(async () => {
    setCargando(true)
    try { setDatos(await listarMovimientos(uid, { ...f, busqueda: buscar, page, pageSize: PAGE_SIZE })) }
    catch (e) { show(e.message, 'error') }
    setCargando(false)
  }, [uid, f.tipo, f.productoTipo, f.desde, f.hasta, buscar, page])

  useEffect(() => { cargar() }, [cargar])
  useEffect(() => { setPage(1) }, [f.tipo, f.productoTipo, f.desde, f.hasta, buscar])

  return (
    <div>
      <Toast toast={toast} />
      <h1 className="text-2xl font-bold mb-1">Historial de movimientos</h1>
      <p className="text-gray-400 text-sm mb-6">Cada cambio de inventario (entrada, salida, venta, anulación o ajuste) queda registrado aquí y no se puede modificar</p>

      <div className="card mb-6 flex gap-4 flex-wrap items-end">
        <div>
          <label className="text-xs text-gray-400 mb-1.5 block">Movimiento</label>
          <select className="input" value={f.tipo} onChange={set('tipo')}>
            <option>Todos</option><option>Entrada</option><option>Salida</option>
            <option>Venta</option><option>Anulación</option><option>Ajuste</option>
          </select>
        </div>
        <div>
          <label className="text-xs text-gray-400 mb-1.5 block">Producto</label>
          <select className="input" value={f.productoTipo} onChange={set('productoTipo')}>
            <option>Todos</option><option>Perfume</option><option>Decant</option>
          </select>
        </div>
        <div>
          <label className="text-xs text-gray-400 mb-1.5 block">Buscar por nombre</label>
          <input className="input" placeholder="ej. Mandarin" value={f.busqueda} onChange={set('busqueda')} />
        </div>
        <div>
          <label className="text-xs text-gray-400 mb-1.5 block">Desde</label>
          <input className="input" type="date" value={f.desde} onChange={set('desde')} />
        </div>
        <div>
          <label className="text-xs text-gray-400 mb-1.5 block">Hasta</label>
          <input className="input" type="date" value={f.hasta} onChange={set('hasta')} />
        </div>
      </div>

      <div className="card">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-xs text-gray-500 border-b border-gray-800">
                <th className="text-left pb-2 pr-3">Fecha y hora</th>
                <th className="text-left pb-2 pr-3">Movimiento</th>
                <th className="text-left pb-2 pr-3">Producto</th>
                <th className="text-right pb-2 pr-3">Cantidad</th>
                <th className="text-right pb-2 pr-3">Stock</th>
                <th className="text-left pb-2">Motivo / detalle</th>
              </tr>
            </thead>
            <tbody>
              {cargando ? (
                <tr><td colSpan={6} className="text-center text-gray-600 py-10 text-xs">Cargando...</td></tr>
              ) : datos.filas.length ? datos.filas.map(m => (
                <tr key={m.id} className="border-b border-gray-800/50 last:border-0 hover:bg-gray-800/20 transition-colors">
                  <td className="py-3 pr-3 text-gray-400 whitespace-nowrap">{fechaHora(m.created_at)}</td>
                  <td className="py-3 pr-3">
                    <span className={`text-xs px-2 py-0.5 rounded-full border ${tipoColor[m.tipo] || 'text-gray-400 bg-gray-800 border-gray-700'}`}>{m.tipo}</span>
                  </td>
                  <td className="py-3 pr-3">
                    <div className="font-medium text-gray-100">{m.nombre}</div>
                    <span className={m.producto_tipo === 'Decant' ? 'badge-decant' : 'badge-perfume'}>{m.producto_tipo}</span>
                  </td>
                  <td className={`py-3 pr-3 text-right font-semibold ${m.cantidad > 0 ? 'text-emerald-400' : m.cantidad < 0 ? 'text-red-400' : 'text-gray-400'}`}>
                    {m.cantidad > 0 ? '+' : ''}{m.cantidad}
                  </td>
                  <td className="py-3 pr-3 text-right text-gray-400 whitespace-nowrap">
                    {m.stock_antes != null ? <>{m.stock_antes} → <strong className="text-gray-200">{m.stock_despues}</strong></> : '—'}
                  </td>
                  <td className="py-3 text-gray-500 text-xs">{[m.motivo, m.detalle].filter(Boolean).join(' · ') || '—'}</td>
                </tr>
              )) : (
                <tr><td colSpan={6} className="text-center text-gray-600 py-10 text-xs">No hay movimientos que coincidan. Aparecerán aquí al registrar ventas, entradas o ajustes.</td></tr>
              )}
            </tbody>
          </table>
        </div>
        <Paginacion page={page} total={datos.total} pageSize={PAGE_SIZE} onChange={setPage} />
      </div>
    </div>
  )
}
