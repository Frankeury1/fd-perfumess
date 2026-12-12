import { useEffect, useState } from 'react'
import { Toast, useToast } from '../components/Toast'
import { fmt } from '../lib/format'
import { listarDecants, crearDecant, eliminarDecant } from '../services/decants'
import { listarLineasActivas } from '../services/ventas'
import { ajustarStock } from '../services/inventario'

export default function Decants({ session }) {
  const uid = session.user.id
  const { toast, show } = useToast()
  const [decants, setDecants]       = useState([])
  const [ventas, setVentas]         = useState([])
  const [loading, setLoading]       = useState(false)
  const [restockId, setRestockId]   = useState(null)
  const [restockMl, setRestockMl]   = useState('')
  const [form, setForm]             = useState({ nombre:'', marca:'', p5:'', p10:'', stock:'', alerta_stock:'', costo_perfume:'', gastos_extras:'' })

  async function cargar() {
    try {
      const [d, v] = await Promise.all([listarDecants(uid), listarLineasActivas(uid)])
      setDecants(d)
      setVentas(v.filter(x => x.tipo === 'Decant'))   // las ventas anuladas ya vienen excluidas
    } catch (e) { show(e.message, 'error') }
  }

  useEffect(() => { cargar() }, [uid])

  function set(k) { return e => setForm(f => ({ ...f, [k]: e.target.value })) }

  // Ventas acumuladas por nombre de decant
  function ventasDecant(nombre) {
    return ventas.filter(v => v.nombre === nombre).reduce((s, v) => s + v.total, 0)
  }

  // Ganancia real = ventas acumuladas - (costo perfume + gastos extras)
  function gananciaReal(d) {
    const costoTotal = (d.costo_perfume || 0) + (d.gastos_extras || 0)
    const recaudado  = ventasDecant(d.nombre)
    return recaudado - costoTotal
  }

  async function agregar(e) {
    e.preventDefault()
    if (!form.nombre.trim()) return show('El nombre es obligatorio.', 'error')
    const p5 = parseFloat(form.p5) || 0, p10 = parseFloat(form.p10) || 0
    const stock = parseFloat(form.stock) || 0
    const costo = parseFloat(form.costo_perfume) || 0, extras = parseFloat(form.gastos_extras) || 0
    if ([p5, p10, stock, costo, extras].some(n => n < 0)) return show('Los precios, costos y el stock no pueden ser negativos.', 'error')
    setLoading(true)
    try {
      await crearDecant(uid, {
        nombre: form.nombre.trim(),
        marca: form.marca.trim(),
        p5, p10, stock,                       // el stock inicial genera su movimiento automáticamente
        alerta_stock: parseFloat(form.alerta_stock) || 10,
        costo_perfume: costo,
        gastos_extras: extras,
      })
      setForm({ nombre:'', marca:'', p5:'', p10:'', stock:'', alerta_stock:'', costo_perfume:'', gastos_extras:'' })
      show('Decant agregado')
      await cargar()
    } catch (err) { show(err.message, 'error') }
    setLoading(false)
  }

  async function eliminar(id) {
    if (!confirm('¿Eliminar este decant? Su historial de movimientos y ventas se conserva.')) return
    try {
      await eliminarDecant(id)
      setDecants(d => d.filter(x => x.id !== id))
      show('Eliminado')
    } catch (err) { show(err.message, 'error') }
  }

  async function resetStock(id) {
    if (!confirm('¿Resetear el stock a 0? Haz esto cuando se agote la muestra completa.')) return
    const motivo = prompt('Motivo del reset (obligatorio):', 'Se agotó la muestra completa')
    if (!motivo || motivo.trim().length < 3) return show('Hace falta un motivo para resetear el stock.', 'error')
    try {
      await ajustarStock({ tipoProducto: 'Decant', productoId: id, tipo: 'Ajuste', cantidad: 0, motivo: motivo.trim() })
      show('Stock reseteado a 0')
      await cargar()
    } catch (err) { show(err.message, 'error') }
  }

  async function agregarStock(id) {
    const cant = parseFloat(restockMl)
    if (!cant || cant <= 0) return show('Escribe una cantidad mayor que cero.', 'error')
    try {
      await ajustarStock({ tipoProducto: 'Decant', productoId: id, tipo: 'Entrada', cantidad: cant, motivo: 'Reposición de stock' })
      setRestockId(null); setRestockMl('')
      show(`+${cant} muestras agregadas`)
      await cargar()
    } catch (err) { show(err.message, 'error') }
  }

  function stockColor(s) {
    if (!s || s <= 0) return '#ef4444'
    if (s <= 20) return '#f59e0b'
    return '#34d399'
  }

  return (
    <div>
      <Toast toast={toast} />

      <h1 className="text-2xl font-bold mb-1">Decants / Muestras</h1>
      <p className="text-gray-400 text-sm mb-6">Gestiona stock, precios y costos reales por perfume</p>

      {/* Formulario */}
      <div className="card mb-6">
        <h2 className="text-sm font-semibold text-gray-300 mb-4">Agregar nuevo decant</h2>
        <form onSubmit={agregar}>
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 mb-4">
            <div className="lg:col-span-2">
              <label className="text-xs text-gray-400 mb-1.5 block">Nombre del perfume</label>
              <input className="input" placeholder="ej. Mandarin Sky" value={form.nombre} onChange={set('nombre')} required />
            </div>
            <div>
              <label className="text-xs text-gray-400 mb-1.5 block">Marca</label>
              <input className="input" placeholder="ej. Armaf" value={form.marca} onChange={set('marca')} />
            </div>
            <div>
              <label className="text-xs text-gray-400 mb-1.5 block">Precio 5ml ($)</label>
              <input className="input" type="number" placeholder="0" value={form.p5} onChange={set('p5')} />
            </div>
            <div>
              <label className="text-xs text-gray-400 mb-1.5 block">Precio 10ml ($)</label>
              <input className="input" type="number" placeholder="0" value={form.p10} onChange={set('p10')} />
            </div>
            <div>
              <label className="text-xs text-gray-400 mb-1.5 block">Stock inicial (unidades de muestra)</label>
              <input className="input" type="number" placeholder="0" value={form.stock} onChange={set('stock')} />
            </div>
            <div>
              <label className="text-xs text-amber-400 mb-1.5 block">⚠️ Alerta cuando queden (unidades)</label>
              <input className="input" type="number" placeholder="ej. 20" value={form.alerta_stock} onChange={set('alerta_stock')} />
            </div>
            <div>
              <label className="text-xs text-amber-500 mb-1.5 block">Costo del perfume ($)</label>
              <input className="input" type="number" placeholder="ej. 1600" value={form.costo_perfume} onChange={set('costo_perfume')} />
            </div>
            <div>
              <label className="text-xs text-amber-500 mb-1.5 block">Gastos extras ($) <span className="text-gray-500">(bolsitas, etiquetas, courier...)</span></label>
              <input className="input" type="number" placeholder="ej. 1500" value={form.gastos_extras} onChange={set('gastos_extras')} />
            </div>
          </div>

          {/* Preview costo total */}
          {(form.costo_perfume || form.gastos_extras) && (
            <div className="bg-amber-950/30 border border-amber-900 rounded-xl px-4 py-3 mb-4 flex gap-6 flex-wrap text-sm">
              <span className="text-gray-400">Costo perfume: <strong className="text-amber-400">{fmt(parseFloat(form.costo_perfume)||0)}</strong></span>
              <span className="text-gray-400">Gastos extras: <strong className="text-amber-400">{fmt(parseFloat(form.gastos_extras)||0)}</strong></span>
              <span className="text-gray-400">Costo total real: <strong className="text-white">{fmt((parseFloat(form.costo_perfume)||0)+(parseFloat(form.gastos_extras)||0))}</strong></span>
              <span className="text-gray-500 text-xs">← Debes superar esto en ventas para generar ganancia</span>
            </div>
          )}

          <button className="btn-primary" type="submit" disabled={loading}>
            {loading ? 'Agregando...' : '+ Agregar decant'}
          </button>
        </form>
      </div>

      {/* Tabla */}
      <div className="card">
        <h2 className="text-sm font-semibold text-gray-300 mb-4">Catálogo de decants</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-xs text-gray-500 border-b border-gray-800">
                <th className="text-left pb-2 pr-3">Nombre</th>
                <th className="text-right pb-2 pr-3">5ml</th>
                <th className="text-right pb-2 pr-3">10ml</th>
                <th className="text-right pb-2 pr-3">Costo total</th>
                <th className="text-right pb-2 pr-3">Recaudado</th>
                <th className="text-right pb-2 pr-3">Ganancia real</th>
                <th className="text-center pb-2 pr-3">Stock</th>
                <th className="text-center pb-2">Acciones</th>
              </tr>
            </thead>
            <tbody>
              {decants.length ? decants.map(d => {
                const costoTotal = (d.costo_perfume || 0) + (d.gastos_extras || 0)
                const recaudado  = ventasDecant(d.nombre)
                const ganancia   = gananciaReal(d)
                return (
                  <>
                    <tr key={d.id} className="border-b border-gray-800/50 hover:bg-gray-800/20 transition-colors">
                      <td className="py-3 pr-3">
                        <div className="font-medium text-gray-100">{d.nombre}</div>
                        {d.marca && <div className="text-xs text-gray-500">{d.marca}</div>}
                      </td>
                      <td className="py-3 pr-3 text-right text-emerald-400 font-semibold">{d.p5 ? fmt(d.p5) : '—'}</td>
                      <td className="py-3 pr-3 text-right text-emerald-400 font-semibold">{d.p10 ? fmt(d.p10) : '—'}</td>
                      <td className="py-3 pr-3 text-right text-amber-400">{costoTotal ? fmt(costoTotal) : '—'}</td>
                      <td className="py-3 pr-3 text-right text-blue-400 font-semibold">{fmt(recaudado)}</td>
                      <td className="py-3 pr-3 text-right font-bold">
                        {costoTotal ? (
                          <span className={ganancia >= 0 ? 'text-emerald-400' : 'text-red-400'}>
                            {ganancia >= 0 ? fmt(ganancia) : `-${fmt(Math.abs(ganancia))}`}
                          </span>
                        ) : <span className="text-gray-600">Sin costo</span>}
                      </td>
                      <td className="py-3 pr-3 text-center">
                        <span style={{color: stockColor(d.stock)}} className="font-bold">{d.stock} uds.</span>
                        {(!d.stock || d.stock <= 0) && (
                          <div className="text-xs bg-red-950 text-red-400 border border-red-900 px-2 py-0.5 rounded-full mt-1 inline-block">Agotado</div>
                        )}
                        {d.stock > 0 && d.stock <= 20 && (
                          <div className="text-xs bg-amber-950 text-amber-400 border border-amber-900 px-2 py-0.5 rounded-full mt-1 inline-block">Poco</div>
                        )}
                      </td>
                      <td className="py-3">
                        <div className="flex gap-2 justify-center">
                          <button onClick={() => { setRestockId(restockId === d.id ? null : d.id); setRestockMl('') }}
                            className="text-xs bg-emerald-950 text-emerald-400 border border-emerald-900 px-3 py-1.5 rounded-lg hover:bg-emerald-900 transition-colors">
                            + Stock
                          </button>
                          <button onClick={() => resetStock(d.id)}
                            className="text-xs bg-amber-950 text-amber-400 border border-amber-900 px-3 py-1.5 rounded-lg hover:bg-amber-900 transition-colors">
                            Reset
                          </button>
                          <button onClick={() => eliminar(d.id)}
                            className="text-xs bg-red-950 text-red-400 border border-red-900 px-2 py-1.5 rounded-lg hover:bg-red-900 transition-colors">
                            ✕
                          </button>
                        </div>
                      </td>
                    </tr>
                    {restockId === d.id && (
                      <tr key={d.id + '-restock'}>
                        <td colSpan={8} className="pb-3 pt-1">
                          <div className="bg-emerald-950/40 border border-emerald-900 rounded-xl px-4 py-3 flex items-center gap-3 flex-wrap">
                            <span className="text-xs text-emerald-400">Agregar muestras al stock de <strong>{d.nombre}</strong>:</span>
                            <input type="number" placeholder="ej. 20" value={restockMl}
                              onChange={e => setRestockMl(e.target.value)}
                              className="input" style={{width:100}} />
                            <span className="text-xs text-emerald-400">muestras</span>
                            <button onClick={() => agregarStock(d.id)}
                              className="text-xs bg-emerald-700 text-white px-3 py-1.5 rounded-lg hover:bg-emerald-600 transition-colors font-medium">
                              Confirmar
                            </button>
                            <button onClick={() => setRestockId(null)}
                              className="text-xs text-gray-500 hover:text-gray-300 transition-colors">
                              Cancelar
                            </button>
                          </div>
                        </td>
                      </tr>
                    )}
                  </>
                )
              }) : (
                <tr><td colSpan={8} className="text-center text-gray-600 py-10 text-xs">Sin decants agregados</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
