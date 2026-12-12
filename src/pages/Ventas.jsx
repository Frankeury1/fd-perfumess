import { Fragment, useCallback, useEffect, useState } from 'react'
import { Toast, useToast } from '../components/Toast'
import { fmt, fechaLegible, hoyRD, numVenta } from '../lib/format'
import { useDebounce } from '../lib/useDebounce'
import { listarPerfumesActivos } from '../services/perfumes'
import { listarDecants } from '../services/decants'
import { listarClientes } from '../services/clientes'
import {
  registrarVenta, anularVenta, listarComprobantes, listarVentasAnteriores,
} from '../services/ventas'

const METODOS = ['Efectivo', 'Transferencia', 'Tarjeta', 'Otro']
const ITEM_VACIO = { tipo: 'Decant', productoId: '', ml: '', cant: 1, precio: '' }

export default function Ventas({ session }) {
  const uid = session.user.id
  const { toast, show } = useToast()

  const [perfumes, setPerfumes] = useState([])
  const [decants, setDecants]   = useState([])
  const [clientes, setClientes] = useState([])

  const [venta, setVenta]       = useState({ fecha: hoyRD(), clienteId: '', metodo: 'Efectivo' })
  const [item, setItem]         = useState(ITEM_VACIO)
  const [carrito, setCarrito]   = useState([])
  const [aviso, setAviso]       = useState('')
  const [guardando, setGuardando] = useState(false)
  const [comprobante, setComprobante] = useState(null)       // comprobante abierto para imprimir

  const [historial, setHistorial] = useState([])
  const [cargandoHist, setCargandoHist] = useState(true)
  const [filtros, setFiltros]   = useState({ busqueda: '', desde: '', hasta: '', estado: 'Todos' })
  const filtrosAplicados = useDebounce(filtros, 350)
  const [expandido, setExpandido] = useState(null)
  const [anulando, setAnulando] = useState(null)             // { id, numero, motivo }
  const [anulandoLoading, setAnulandoLoading] = useState(false)
  const [anteriores, setAnteriores] = useState(null)         // null = no cargadas

  const cargarCatalogos = useCallback(async () => {
    try {
      const [p, d, c] = await Promise.all([listarPerfumesActivos(uid), listarDecants(uid), listarClientes(uid)])
      setPerfumes(p); setDecants(d); setClientes(c)
    } catch (e) { show(e.message, 'error') }
  }, [uid])

  const cargarHistorial = useCallback(async () => {
    setCargandoHist(true)
    try { setHistorial(await listarComprobantes(uid, filtrosAplicados)) } catch (e) { show(e.message, 'error') }
    setCargandoHist(false)
  }, [uid, filtrosAplicados])

  useEffect(() => { cargarCatalogos() }, [cargarCatalogos])
  useEffect(() => { cargarHistorial() }, [cargarHistorial])

  // ---------- armado de la venta ----------
  const lista  = item.tipo === 'Decant' ? decants : perfumes
  const sel    = lista.find(x => x.id === item.productoId)
  const unidad = item.tipo === 'Decant' ? 'muestras' : 'unidades'
  const alertaDe = p => p.alerta_stock ?? (item.tipo === 'Decant' ? 10 : 2)
  const totalCarrito = carrito.reduce((s, l) => s + l.cant * l.precio, 0)

  function cambiarTipo(tipo) { setItem({ ...ITEM_VACIO, tipo }); setAviso('') }

  function elegirProducto(id) {
    const p = lista.find(x => x.id === id)
    if (!p) { setItem(i => ({ ...i, productoId: id, ml: '', precio: '' })); setAviso(''); return }
    if (item.tipo === 'Perfume Completo') setItem(i => ({ ...i, productoId: id, ml: p.ml || 100, precio: p.precio ?? '' }))
    else setItem(i => ({ ...i, productoId: id, ml: '', precio: '' }))
    if ((p.stock || 0) <= 0) setAviso(`🔴 ${p.nombre} está agotado`)
    else if (p.stock <= alertaDe(p)) setAviso(`⚠️ Stock bajo: quedan ${p.stock} ${unidad} de ${p.nombre}`)
    else setAviso('')
  }

  function elegirTamano(ml) {
    const precio = sel ? (Number(ml) === 5 ? sel.p5 : Number(ml) === 10 ? sel.p10 : '') : ''
    setItem(i => ({ ...i, ml, precio: precio || '' }))
  }

  function agregarAlCarrito(e) {
    e.preventDefault()
    if (!sel) return show('Selecciona un producto.', 'error')
    const cant = Number(item.cant), precio = Number(item.precio)
    if (!(cant > 0)) return show('La cantidad debe ser mayor que cero.', 'error')
    if (item.tipo === 'Decant' && !item.ml) return show('Selecciona el tamaño del decant.', 'error')
    if (item.precio === '' || Number.isNaN(precio) || precio < 0) return show('Indica un precio válido.', 'error')

    // misma validación que hará el servidor (que es quien decide), para avisar antes
    const yaEnCarrito = carrito.filter(l => l.tipo === item.tipo && l.productoId === sel.id).reduce((s, l) => s + l.cant, 0)
    if (yaEnCarrito + cant > (sel.stock || 0)) {
      return show(`Inventario insuficiente de ${sel.nombre}: disponibles ${sel.stock || 0} ${unidad}${yaEnCarrito ? ` (ya tienes ${yaEnCarrito} en esta venta)` : ''}.`, 'error')
    }
    setCarrito(c => [...c, {
      key: crypto.randomUUID(), tipo: item.tipo, productoId: sel.id, nombre: sel.nombre,
      ml: Number(item.ml) || null, cant, precio,
    }])
    setItem(i => ({ ...ITEM_VACIO, tipo: i.tipo }))
    setAviso('')
  }

  const quitar = key => setCarrito(c => c.filter(l => l.key !== key))

  async function registrar() {
    if (!carrito.length) return show('Agrega al menos un producto a la venta.', 'error')
    setGuardando(true)
    try {
      const res = await registrarVenta({
        clienteId: venta.clienteId || null,
        metodoPago: venta.metodo,
        fecha: venta.fecha,
        items: carrito.map(l => ({
          tipo: l.tipo, producto_id: l.productoId, cantidad: l.cant, precio: l.precio,
          ...(l.tipo === 'Decant' ? { ml: l.ml } : {}),
        })),
      })
      const cliente = clientes.find(c => c.id === venta.clienteId)
      setComprobante({
        numero: res.numero, fecha: venta.fecha, cliente: cliente?.nombre || 'Consumidor final',
        metodo: venta.metodo, total: res.total,
        items: carrito.map(l => ({ nombre: l.nombre, tipo: l.tipo, ml: l.ml, cant: l.cant, precio: l.precio })),
      })
      setCarrito([]); setItem(ITEM_VACIO); setAviso('')
      setVenta(v => ({ ...v, clienteId: '', fecha: hoyRD() }))
      show(`Venta ${numVenta(res.numero)} registrada ✓`)
    } catch (err) {
      show(err.message, 'error')
    }
    await Promise.all([cargarCatalogos(), cargarHistorial()])   // refresca stock e historial pase lo que pase
    setGuardando(false)
  }

  // ---------- anulación ----------
  async function confirmarAnulacion() {
    if (!anulando) return
    if (anulando.motivo.trim().length < 3) return show('Indica el motivo de la anulación.', 'error')
    setAnulandoLoading(true)
    try {
      await anularVenta(anulando.id, anulando.motivo.trim())
      show(`Venta ${numVenta(anulando.numero)} anulada. El inventario fue devuelto.`)
      setAnulando(null)
    } catch (err) { show(err.message, 'error') }
    await Promise.all([cargarCatalogos(), cargarHistorial()])
    setAnulandoLoading(false)
  }

  function abrirComprobante(c) {
    setComprobante({
      numero: c.numero, fecha: c.fecha, cliente: c.cliente_nombre, metodo: c.metodo_pago, total: c.total,
      anulada: c.estado === 'Anulada',
      items: (c.items || []).map(l => ({ nombre: l.nombre, tipo: l.tipo, ml: l.ml, cant: l.cant, precio: l.precio })),
    })
  }

  async function verAnteriores() {
    if (anteriores) { setAnteriores(null); return }
    try { setAnteriores(await listarVentasAnteriores(uid)) } catch (e) { show(e.message, 'error') }
  }

  const setF = k => e => setFiltros(f => ({ ...f, [k]: e.target.value }))

  return (
    <div>
      <Toast toast={toast} />
      <h1 className="text-2xl font-bold mb-1">Registrar venta</h1>
      <p className="text-gray-400 text-sm mb-6">Una venta puede llevar varios productos. El inventario se descuenta automáticamente y queda en Movimientos</p>

      {/* ---------- Nueva venta ---------- */}
      <div className="card mb-6">
        <div className="grid grid-cols-2 md:grid-cols-3 gap-4 mb-5">
          <div>
            <label className="text-xs text-gray-400 mb-1.5 block">Fecha</label>
            <input className="input" type="date" value={venta.fecha} onChange={e => setVenta(v => ({ ...v, fecha: e.target.value }))} />
          </div>
          <div>
            <label className="text-xs text-gray-400 mb-1.5 block">Cliente</label>
            <select className="input" value={venta.clienteId} onChange={e => setVenta(v => ({ ...v, clienteId: e.target.value }))}>
              <option value="">Consumidor final</option>
              {clientes.map(c => <option key={c.id} value={c.id}>{c.nombre}</option>)}
            </select>
          </div>
          <div>
            <label className="text-xs text-gray-400 mb-1.5 block">Método de pago</label>
            <select className="input" value={venta.metodo} onChange={e => setVenta(v => ({ ...v, metodo: e.target.value }))}>
              {METODOS.map(m => <option key={m}>{m}</option>)}
            </select>
          </div>
        </div>

        <form onSubmit={agregarAlCarrito} className="border-t border-gray-800 pt-4">
          <h2 className="text-sm font-semibold text-gray-300 mb-3">Agregar producto</h2>
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4 mb-3">
            <div>
              <label className="text-xs text-gray-400 mb-1.5 block">Tipo</label>
              <select className="input" value={item.tipo} onChange={e => cambiarTipo(e.target.value)}>
                <option value="Decant">Decant</option>
                <option value="Perfume Completo">Perfume Completo</option>
              </select>
            </div>
            <div className="lg:col-span-2">
              <label className="text-xs text-gray-400 mb-1.5 block">Perfume</label>
              <select className="input" value={item.productoId} onChange={e => elegirProducto(e.target.value)}>
                <option value="">— seleccionar —</option>
                {lista.map(p => {
                  const icon = (p.stock || 0) <= 0 ? '🔴' : p.stock <= alertaDe(p) ? '🟡' : '🟢'
                  return <option key={p.id} value={p.id}>{icon} {p.nombre}{p.marca ? ` — ${p.marca}` : ''}</option>
                })}
              </select>
            </div>
            <div>
              <label className="text-xs text-gray-400 mb-1.5 block">Tamaño (ml)</label>
              <select className="input" value={item.ml} onChange={e => elegirTamano(e.target.value)} disabled={!sel}>
                <option value="">—</option>
                {item.tipo === 'Decant' ? (
                  <>
                    {sel?.p5 > 0 && <option value="5">5 ml</option>}
                    {sel?.p10 > 0 && <option value="10">10 ml</option>}
                  </>
                ) : sel && <option value={sel.ml || 100}>{sel.ml || 100} ml</option>}
              </select>
            </div>
            <div>
              <label className="text-xs text-gray-400 mb-1.5 block">Cantidad</label>
              <input className="input" type="number" min="1" step="any" value={item.cant} onChange={e => setItem(i => ({ ...i, cant: e.target.value }))} />
            </div>
            <div>
              <label className="text-xs text-gray-400 mb-1.5 block">Precio unitario (RD$)</label>
              <input className="input" type="number" min="0" step="any" placeholder="0" value={item.precio} onChange={e => setItem(i => ({ ...i, precio: e.target.value }))} />
            </div>
          </div>

          {aviso && <div className="bg-amber-950/40 border border-amber-800 text-amber-400 text-xs px-4 py-2.5 rounded-xl mb-3">{aviso}</div>}
          {sel && (
            <p className="text-xs text-gray-500 mb-3">
              Stock de <strong className="text-gray-300">{sel.nombre}</strong>:{' '}
              <span className={`font-bold ${(sel.stock || 0) <= 0 ? 'text-red-400' : sel.stock <= alertaDe(sel) ? 'text-amber-400' : 'text-emerald-400'}`}>{sel.stock || 0} {unidad}</span>
            </p>
          )}
          <button type="submit" className="btn-secondary">+ Agregar a la venta</button>
        </form>

        {/* Carrito */}
        <div className="border-t border-gray-800 mt-5 pt-4">
          <h2 className="text-sm font-semibold text-gray-300 mb-3">Productos de esta venta</h2>
          {carrito.length ? (
            <table className="w-full text-sm mb-4">
              <thead>
                <tr className="text-xs text-gray-500 border-b border-gray-800">
                  <th className="text-left pb-2 pr-3">Producto</th>
                  <th className="text-left pb-2 pr-3">Tipo</th>
                  <th className="text-center pb-2 pr-3">ml</th>
                  <th className="text-center pb-2 pr-3">Cant.</th>
                  <th className="text-right pb-2 pr-3">Precio</th>
                  <th className="text-right pb-2 pr-3">Subtotal</th>
                  <th className="pb-2"></th>
                </tr>
              </thead>
              <tbody>
                {carrito.map(l => (
                  <tr key={l.key} className="border-b border-gray-800/50 last:border-0">
                    <td className="py-2.5 pr-3 font-medium text-gray-100">{l.nombre}</td>
                    <td className="py-2.5 pr-3"><span className={l.tipo === 'Decant' ? 'badge-decant' : 'badge-perfume'}>{l.tipo}</span></td>
                    <td className="py-2.5 pr-3 text-center text-gray-400">{l.ml ? `${l.ml}ml` : '—'}</td>
                    <td className="py-2.5 pr-3 text-center text-gray-400">{l.cant}</td>
                    <td className="py-2.5 pr-3 text-right text-gray-400">{fmt(l.precio)}</td>
                    <td className="py-2.5 pr-3 text-right font-semibold text-blue-400">{fmt(l.cant * l.precio)}</td>
                    <td className="py-2.5"><button onClick={() => quitar(l.key)} className="text-gray-600 hover:text-red-400 transition-colors text-xs px-2 py-1 rounded-lg hover:bg-red-950/30">✕</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : <p className="text-xs text-gray-600 mb-4">Aún no has agregado productos a esta venta.</p>}

          <div className="flex items-center gap-4 flex-wrap">
            <span className="text-sm text-gray-400">Total: <strong className="text-blue-400 text-xl">{fmt(totalCarrito)}</strong></span>
            <button className="btn-primary" disabled={guardando || !carrito.length} onClick={registrar}>
              {guardando ? 'Registrando...' : 'Registrar venta'}
            </button>
            {carrito.length > 0 && <button className="btn-ghost" onClick={() => setCarrito([])}>Vaciar</button>}
          </div>
          <p className="text-[11px] text-gray-600 mt-2">El total definitivo lo calcula el sistema al registrar la venta.</p>
        </div>
      </div>

      {/* ---------- Historial ---------- */}
      <div className="card mb-6">
        <div className="flex items-end justify-between gap-4 mb-4 flex-wrap">
          <h2 className="text-sm font-semibold text-gray-300">Historial de ventas</h2>
          <div className="flex gap-2 flex-wrap">
            <input className="input !w-52" placeholder="N° de venta o cliente..." value={filtros.busqueda} onChange={setF('busqueda')} />
            <input className="input !w-40" type="date" title="Desde" value={filtros.desde} onChange={setF('desde')} />
            <input className="input !w-40" type="date" title="Hasta" value={filtros.hasta} onChange={setF('hasta')} />
            <select className="input !w-36" value={filtros.estado} onChange={setF('estado')}>
              <option>Todos</option><option>Completada</option><option>Anulada</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-xs text-gray-500 border-b border-gray-800">
                <th className="text-left pb-2 pr-3">N°</th>
                <th className="text-left pb-2 pr-3">Fecha</th>
                <th className="text-left pb-2 pr-3">Cliente</th>
                <th className="text-left pb-2 pr-3">Pago</th>
                <th className="text-right pb-2 pr-3">Total</th>
                <th className="text-center pb-2 pr-3">Estado</th>
                <th className="text-center pb-2">Acciones</th>
              </tr>
            </thead>
            <tbody>
              {cargandoHist ? (
                <tr><td colSpan={7} className="text-center text-gray-600 py-10 text-xs">Cargando...</td></tr>
              ) : historial.length ? historial.map(c => (
                <Fragment key={c.id}>
                  <tr className={`border-b border-gray-800/50 hover:bg-gray-800/20 transition-colors ${c.estado === 'Anulada' ? 'opacity-60' : ''}`}>
                    <td className="py-3 pr-3 font-mono text-xs text-gray-300">{numVenta(c.numero)}</td>
                    <td className="py-3 pr-3 text-gray-400">{fechaLegible(c.fecha)}</td>
                    <td className="py-3 pr-3 text-gray-300">{c.cliente_nombre}</td>
                    <td className="py-3 pr-3 text-gray-400">{c.metodo_pago}</td>
                    <td className={`py-3 pr-3 text-right font-semibold ${c.estado === 'Anulada' ? 'text-gray-500 line-through' : 'text-blue-400'}`}>{fmt(c.total)}</td>
                    <td className="py-3 pr-3 text-center">
                      <span className={c.estado === 'Anulada' ? 'text-xs bg-red-950 text-red-400 border border-red-900 px-2 py-0.5 rounded-full' : 'badge-decant'}>{c.estado}</span>
                    </td>
                    <td className="py-3">
                      <div className="flex gap-2 justify-center flex-wrap">
                        <button onClick={() => setExpandido(expandido === c.id ? null : c.id)} className="text-xs bg-gray-800 text-gray-300 px-3 py-1.5 rounded-lg hover:bg-gray-700 transition-colors">Detalle</button>
                        <button onClick={() => abrirComprobante(c)} className="text-xs bg-brand-900/50 text-brand-400 border border-brand-800 px-3 py-1.5 rounded-lg hover:bg-brand-800 transition-colors">Comprobante</button>
                        {c.estado === 'Completada' && (
                          <button onClick={() => setAnulando({ id: c.id, numero: c.numero, motivo: '' })} className="text-xs bg-red-950 text-red-400 border border-red-900 px-3 py-1.5 rounded-lg hover:bg-red-900 transition-colors">Anular</button>
                        )}
                      </div>
                    </td>
                  </tr>

                  {expandido === c.id && (
                    <tr>
                      <td colSpan={7} className="pb-3 pt-1">
                        <div className="bg-gray-800/40 border border-gray-800 rounded-xl px-4 py-3">
                          <table className="w-full text-xs">
                            <thead><tr className="text-gray-500"><th className="text-left pb-1">Producto</th><th className="text-center pb-1">ml</th><th className="text-center pb-1">Cant.</th><th className="text-right pb-1">Precio</th><th className="text-right pb-1">Subtotal</th></tr></thead>
                            <tbody>
                              {(c.items || []).map(l => (
                                <tr key={l.id} className="text-gray-300">
                                  <td className="py-1">{l.nombre} <span className="text-gray-600">· {l.tipo}</span></td>
                                  <td className="py-1 text-center">{l.ml ? `${l.ml}ml` : '—'}</td>
                                  <td className="py-1 text-center">{l.cant}</td>
                                  <td className="py-1 text-right">{fmt(l.precio)}</td>
                                  <td className="py-1 text-right">{fmt(l.total)}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                          {c.estado === 'Anulada' && (
                            <p className="text-xs text-red-400 mt-2">Anulada el {fechaLegible(c.anulada_at)} · Motivo: {c.motivo_anulacion}</p>
                          )}
                        </div>
                      </td>
                    </tr>
                  )}

                  {anulando?.id === c.id && (
                    <tr>
                      <td colSpan={7} className="pb-3 pt-1">
                        <div className="bg-red-950/30 border border-red-900 rounded-xl px-4 py-3 flex items-end gap-3 flex-wrap">
                          <div className="flex-1 min-w-[220px]">
                            <label className="text-[11px] text-red-400 mb-1 block">
                              Motivo para anular la venta {numVenta(c.numero)} — se devolverá el inventario y no se puede deshacer
                            </label>
                            <input className="input" autoFocus placeholder="ej. El cliente devolvió el producto" value={anulando.motivo} onChange={e => setAnulando(a => ({ ...a, motivo: e.target.value }))} />
                          </div>
                          <button disabled={anulandoLoading} onClick={confirmarAnulacion} className="text-xs bg-red-700 text-white px-4 py-2.5 rounded-lg hover:bg-red-600 transition-colors font-medium disabled:opacity-50">
                            {anulandoLoading ? 'Anulando...' : 'Confirmar anulación'}
                          </button>
                          <button onClick={() => setAnulando(null)} className="text-xs text-gray-500 hover:text-gray-300 transition-colors py-2.5">Cancelar</button>
                        </div>
                      </td>
                    </tr>
                  )}
                </Fragment>
              )) : (
                <tr><td colSpan={7} className="text-center text-gray-600 py-10 text-xs">
                  {filtros.busqueda || filtros.desde || filtros.hasta || filtros.estado !== 'Todos' ? 'No hay ventas que coincidan con los filtros.' : 'Aún no hay ventas registradas.'}
                </td></tr>
              )}
            </tbody>
          </table>
        </div>
        {historial.length >= 100 && <p className="text-[11px] text-gray-600 mt-3">Se muestran las 100 ventas más recientes; usa los filtros para ver otras.</p>}
      </div>

      {/* ---------- Ventas anteriores ---------- */}
      <div className="card">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-gray-300">Ventas anteriores</h2>
            <p className="text-xs text-gray-600">Registradas antes de que existieran los comprobantes. Solo lectura.</p>
          </div>
          <button className="btn-secondary" onClick={verAnteriores}>{anteriores ? 'Ocultar' : 'Mostrar'}</button>
        </div>
        {anteriores && (
          <div className="overflow-x-auto mt-4">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-xs text-gray-500 border-b border-gray-800">
                  <th className="text-left pb-2 pr-3">Fecha</th><th className="text-left pb-2 pr-3">Cliente</th>
                  <th className="text-left pb-2 pr-3">Perfume</th><th className="text-left pb-2 pr-3">Tipo</th>
                  <th className="text-center pb-2 pr-3">ml</th><th className="text-center pb-2 pr-3">Cant.</th>
                  <th className="text-right pb-2">Total</th>
                </tr>
              </thead>
              <tbody>
                {anteriores.length ? anteriores.map(v => (
                  <tr key={v.id} className="border-b border-gray-800/50 last:border-0">
                    <td className="py-2.5 pr-3 text-gray-400">{fechaLegible(v.fecha)}</td>
                    <td className="py-2.5 pr-3 text-gray-300">{v.cliente || '—'}</td>
                    <td className="py-2.5 pr-3 text-gray-100">{v.nombre}</td>
                    <td className="py-2.5 pr-3"><span className={v.tipo === 'Decant' ? 'badge-decant' : 'badge-perfume'}>{v.tipo}</span></td>
                    <td className="py-2.5 pr-3 text-center text-gray-400">{v.ml}ml</td>
                    <td className="py-2.5 pr-3 text-center text-gray-400">{v.cant}</td>
                    <td className="py-2.5 text-right text-blue-400 font-semibold">{fmt(v.total)}</td>
                  </tr>
                )) : <tr><td colSpan={7} className="text-center text-gray-600 py-6 text-xs">No hay ventas anteriores.</td></tr>}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* ---------- Comprobante (imprimible) ---------- */}
      {comprobante && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4 overflow-auto">
          <style>{`@media print {
            body * { visibility: hidden !important; }
            #comprobante-imprimible, #comprobante-imprimible * { visibility: visible !important; }
            #comprobante-imprimible { position: fixed; left: 0; top: 0; width: 100%; box-shadow: none !important; }
            .no-imprimir { display: none !important; }
          }`}</style>
          <div className="w-full max-w-md">
            <div id="comprobante-imprimible" className="bg-white text-gray-900 rounded-xl p-6 shadow-xl">
              <div className="text-center mb-4">
                <p style={{ fontFamily: 'Georgia,serif', letterSpacing: '2px' }} className="font-bold text-lg">F&D PERFUMES</p>
                <p className="text-xs text-gray-500">Comprobante de venta</p>
              </div>
              <div className="text-xs text-gray-600 mb-3 space-y-0.5">
                <p><strong>N°:</strong> {numVenta(comprobante.numero)}</p>
                <p><strong>Fecha:</strong> {fechaLegible(comprobante.fecha)}</p>
                <p><strong>Cliente:</strong> {comprobante.cliente}</p>
                <p><strong>Pago:</strong> {comprobante.metodo}</p>
                {comprobante.anulada && <p className="text-red-600 font-bold">VENTA ANULADA</p>}
              </div>
              <table className="w-full text-xs mb-3">
                <thead><tr className="border-b border-gray-300 text-gray-500"><th className="text-left py-1">Producto</th><th className="text-center py-1">Cant.</th><th className="text-right py-1">Precio</th><th className="text-right py-1">Subtotal</th></tr></thead>
                <tbody>
                  {comprobante.items.map((l, i) => (
                    <tr key={i} className="border-b border-gray-100">
                      <td className="py-1">{l.nombre}{l.tipo === 'Decant' ? ` (decant ${l.ml}ml)` : l.ml ? ` ${l.ml}ml` : ''}</td>
                      <td className="py-1 text-center">{l.cant}</td>
                      <td className="py-1 text-right">{fmt(l.precio)}</td>
                      <td className="py-1 text-right">{fmt(l.cant * l.precio)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="flex justify-between font-bold text-base border-t border-gray-300 pt-2">
                <span>Total</span><span>{fmt(comprobante.total)}</span>
              </div>
              <p className="text-[10px] text-gray-400 text-center mt-4">Comprobante de venta. No es una factura fiscal.</p>
            </div>
            <div className="no-imprimir flex gap-3 justify-center mt-4">
              <button className="btn-primary" onClick={() => window.print()}>Imprimir</button>
              <button className="btn-secondary" onClick={() => setComprobante(null)}>Cerrar</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
