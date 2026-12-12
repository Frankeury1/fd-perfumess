import { Fragment, useCallback, useEffect, useState } from 'react'
import { Toast, useToast } from '../components/Toast'
import Paginacion from '../components/Paginacion'
import { useDebounce } from '../lib/useDebounce'
import { fmt } from '../lib/format'
import {
  listarPerfumes, crearPerfume, actualizarPerfume, cambiarEstadoPerfume,
} from '../services/perfumes'
import { listarCategorias } from '../services/categorias'
import { listarProveedores } from '../services/proveedores'
import { ajustarStock } from '../services/inventario'

const PAGE_SIZE = 10
const VACIO = {
  nombre: '', marca: '', categoria_id: '', sku: '', proveedor_id: '',
  costo: '', ml: 100, precio: '', stock: '', alerta_stock: 2, descripcion: '',
}
const PANEL_VACIO = { tipo: 'Entrada', cantidad: '', motivo: '', proveedorId: '' }

const num = v => (v === '' || v == null ? 0 : Number(v))

export default function Perfumes({ session }) {
  const uid = session.user.id
  const { toast, show } = useToast()

  const [lista, setLista]           = useState({ filas: [], total: 0 })
  const [cargando, setCargando]     = useState(true)
  const [categorias, setCategorias] = useState([])
  const [proveedores, setProveedores] = useState([])
  const [page, setPage]             = useState(1)
  const [busqueda, setBusqueda]     = useState('')
  const [catFiltro, setCatFiltro]   = useState('')
  const [estadoFiltro, setEstadoFiltro] = useState('Todos')
  const buscar = useDebounce(busqueda)

  const [form, setForm]       = useState(VACIO)
  const [editId, setEditId]   = useState(null)
  const [loading, setLoading] = useState(false)

  const [panelId, setPanelId] = useState(null)      // producto con panel de stock abierto
  const [panel, setPanel]     = useState(PANEL_VACIO)
  const [panelLoading, setPanelLoading] = useState(false)

  const cargar = useCallback(async () => {
    setCargando(true)
    try {
      setLista(await listarPerfumes(uid, { busqueda: buscar, categoriaId: catFiltro, estado: estadoFiltro, page, pageSize: PAGE_SIZE }))
    } catch (e) { show(e.message, 'error') }
    setCargando(false)
  }, [uid, buscar, catFiltro, estadoFiltro, page])

  useEffect(() => { cargar() }, [cargar])
  useEffect(() => { setPage(1) }, [buscar, catFiltro, estadoFiltro])
  useEffect(() => {
    Promise.all([listarCategorias(uid), listarProveedores(uid)])
      .then(([c, p]) => { setCategorias(c); setProveedores(p) })
      .catch(e => show(e.message, 'error'))
  }, [uid])

  const set = k => e => setForm(f => ({ ...f, [k]: e.target.value }))
  function limpiar() { setForm(VACIO); setEditId(null) }

  async function guardar(e) {
    e.preventDefault()
    const nombre = form.nombre.trim()
    if (!nombre) return show('El nombre es obligatorio.', 'error')
    const costo = num(form.costo), precio = num(form.precio), ml = num(form.ml)
    const stock = num(form.stock), alerta = num(form.alerta_stock)
    if ([costo, precio, stock, alerta, ml].some(n => Number.isNaN(n))) return show('Revisa los números: hay un valor no válido.', 'error')
    if (costo < 0 || precio < 0) return show('El costo y el precio no pueden ser negativos.', 'error')
    if (!editId && stock < 0) return show('El stock inicial no puede ser negativo.', 'error')
    if (alerta < 0) return show('La alerta de stock no puede ser negativa.', 'error')
    if (ml <= 0) return show('El tamaño en ml debe ser mayor que cero.', 'error')

    const datos = {
      nombre, marca: form.marca.trim() || null, costo, precio, ml, alerta_stock: alerta,
      categoria_id: form.categoria_id || null, proveedor_id: form.proveedor_id || null,
      sku: form.sku.trim() || null, descripcion: form.descripcion.trim() || null,
    }
    setLoading(true)
    try {
      if (editId) await actualizarPerfume(editId, datos)           // el stock NO se edita aquí
      else await crearPerfume(uid, { ...datos, stock })            // el stock inicial genera su movimiento
      show(editId ? 'Perfume actualizado' : 'Perfume agregado')
      limpiar()
      await cargar()
    } catch (err) { show(err.message, 'error') }
    setLoading(false)
  }

  function editar(p) {
    setEditId(p.id)
    setForm({
      nombre: p.nombre || '', marca: p.marca || '', categoria_id: p.categoria_id || '', sku: p.sku || '',
      proveedor_id: p.proveedor_id || '', costo: p.costo ?? '', ml: p.ml ?? 100, precio: p.precio ?? '',
      stock: p.stock ?? 0, alerta_stock: p.alerta_stock ?? 2, descripcion: p.descripcion || '',
    })
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  async function cambiarEstado(p) {
    const nuevo = p.estado === 'Activo' ? 'Inactivo' : 'Activo'
    if (nuevo === 'Inactivo' &&
        !confirm(`¿Desactivar "${p.nombre}"?\nNo aparecerá para vender, pero se conserva todo su historial.`)) return
    try {
      await cambiarEstadoPerfume(p.id, nuevo)
      show(nuevo === 'Activo' ? 'Perfume activado' : 'Perfume desactivado')
      await cargar()
    } catch (err) { show(err.message, 'error') }
  }

  // Desde el formulario de edición: abre el panel de movimientos del perfume que se está editando
  function cambiarStockDesdeFormulario() {
    const p = lista.filas.find(x => x.id === editId)
    if (!p) return show('Ese perfume no está en la página actual. Búscalo en la tabla y usa su botón Stock.', 'error')
    limpiar()
    setPanelId(p.id); setPanel(PANEL_VACIO)
    setTimeout(() => document.getElementById('catalogo-perfumes')?.scrollIntoView({ behavior: 'smooth' }), 50)
  }

  function abrirPanel(p) {
    if (panelId === p.id) { setPanelId(null); return }
    setPanelId(p.id); setPanel(PANEL_VACIO)
  }

  async function aplicarMovimiento(p) {
    const cant = Number(panel.cantidad)
    if (panel.cantidad === '' || Number.isNaN(cant)) return show('Escribe la cantidad.', 'error')
    if (panel.tipo !== 'Ajuste' && cant <= 0) return show('La cantidad debe ser mayor que cero.', 'error')
    if (panel.tipo === 'Ajuste' && cant < 0) return show('El nuevo stock no puede ser negativo.', 'error')
    if (panel.tipo !== 'Entrada' && panel.motivo.trim().length < 3) return show('Indica el motivo del movimiento.', 'error')
    if (panel.tipo === 'Salida' && cant > (p.stock || 0)) return show(`No hay suficiente inventario: disponibles ${p.stock || 0}.`, 'error')
    setPanelLoading(true)
    try {
      await ajustarStock({
        tipoProducto: 'Perfume', productoId: p.id, tipo: panel.tipo, cantidad: cant,
        motivo: panel.motivo.trim() || (panel.tipo === 'Entrada' ? 'Entrada de mercancía' : null),
        proveedorId: panel.tipo === 'Entrada' ? (panel.proveedorId || p.proveedor_id || null) : null,
      })
      show(`${panel.tipo} registrada en ${p.nombre}`)
      setPanelId(null)
      await cargar()
    } catch (err) { show(err.message, 'error') }
    setPanelLoading(false)
  }

  const stockColor = p => (!p.stock || p.stock <= 0) ? '#ef4444' : p.stock <= (p.alerta_stock ?? 2) ? '#f59e0b' : '#34d399'
  const ganancia = p => (p.precio && p.costo ? p.precio - p.costo : null)

  return (
    <div>
      <Toast toast={toast} />
      <h1 className="text-2xl font-bold mb-1">Perfumes completos</h1>
      <p className="text-gray-400 text-sm mb-6">Productos, costos e inventario. Cada cambio de stock queda registrado en Movimientos</p>

      <div className="card mb-6">
        <h2 className="text-sm font-semibold text-gray-300 mb-4">{editId ? 'Editar perfume' : 'Agregar nuevo perfume'}</h2>
        <form onSubmit={guardar}>
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4 mb-4">
            <div className="lg:col-span-2">
              <label className="text-xs text-gray-400 mb-1.5 block">Nombre</label>
              <input className="input" placeholder="ej. Perfume 9 PM" value={form.nombre} onChange={set('nombre')} required />
            </div>
            <div>
              <label className="text-xs text-gray-400 mb-1.5 block">Marca</label>
              <input className="input" placeholder="ej. Afnan" value={form.marca} onChange={set('marca')} />
            </div>
            <div>
              <label className="text-xs text-gray-400 mb-1.5 block">Categoría</label>
              <select className="input" value={form.categoria_id} onChange={set('categoria_id')}>
                <option value="">— sin categoría —</option>
                {categorias.filter(c => c.estado === 'Activo' || c.id === form.categoria_id).map(c => <option key={c.id} value={c.id}>{c.nombre}</option>)}
              </select>
            </div>
            <div>
              <label className="text-xs text-gray-400 mb-1.5 block">SKU / código (opcional)</label>
              <input className="input" placeholder="ej. AF-9PM-100" value={form.sku} onChange={set('sku')} />
            </div>
            <div>
              <label className="text-xs text-gray-400 mb-1.5 block">Proveedor</label>
              <select className="input" value={form.proveedor_id} onChange={set('proveedor_id')}>
                <option value="">— ninguno —</option>
                {proveedores.filter(p => p.estado === 'Activo' || p.id === form.proveedor_id).map(p => <option key={p.id} value={p.id}>{p.nombre}</option>)}
              </select>
            </div>
            <div>
              <label className="text-xs text-gray-400 mb-1.5 block">Costo compra (RD$)</label>
              <input className="input" type="number" min="0" step="any" placeholder="0" value={form.costo} onChange={set('costo')} />
            </div>
            <div>
              <label className="text-xs text-gray-400 mb-1.5 block">Tamaño (ml)</label>
              <input className="input" type="number" min="1" step="any" value={form.ml} onChange={set('ml')} />
            </div>
            <div>
              <label className="text-xs text-gray-400 mb-1.5 block">Precio venta (RD$)</label>
              <input className="input" type="number" min="0" step="any" placeholder="0" value={form.precio} onChange={set('precio')} />
            </div>
            <div>
              <label className="text-xs text-gray-400 mb-1.5 block">{editId ? 'Stock actual' : 'Stock inicial (unidades)'}</label>
              <input className="input disabled:opacity-50 disabled:cursor-not-allowed" type="number" min="0" step="any" placeholder="0" value={form.stock} onChange={set('stock')} disabled={!!editId} />
              {editId && (
                <p className="text-[11px] text-amber-400 mt-1.5 leading-snug">
                  El stock no se edita aquí para que cada cambio quede registrado.{' '}
                  <button type="button" onClick={cambiarStockDesdeFormulario} className="underline hover:text-amber-300">Cambiar stock</button>
                </p>
              )}
            </div>
            <div>
              <label className="text-xs text-amber-400 mb-1.5 block">⚠️ Alerta cuando queden</label>
              <input className="input" type="number" min="0" step="any" value={form.alerta_stock} onChange={set('alerta_stock')} />
            </div>
            <div className="lg:col-span-2">
              <label className="text-xs text-gray-400 mb-1.5 block">Descripción (opcional)</label>
              <input className="input" placeholder="ej. Oriental dulce, ámbar y vainilla" value={form.descripcion} onChange={set('descripcion')} />
            </div>
          </div>
          <div className="flex gap-3">
            <button className="btn-primary" type="submit" disabled={loading}>
              {loading ? 'Guardando...' : editId ? 'Guardar cambios' : '+ Agregar perfume'}
            </button>
            {editId && <button type="button" className="btn-secondary" onClick={limpiar}>Cancelar edición</button>}
          </div>
        </form>
      </div>

      <div className="card" id="catalogo-perfumes">
        <div className="flex items-center justify-between gap-4 mb-4 flex-wrap">
          <h2 className="text-sm font-semibold text-gray-300">Catálogo de perfumes</h2>
          <div className="flex gap-2 flex-wrap">
            <input className="input !w-56" placeholder="Buscar nombre, marca o SKU..." value={busqueda} onChange={e => setBusqueda(e.target.value)} />
            <select className="input !w-44" value={catFiltro} onChange={e => setCatFiltro(e.target.value)}>
              <option value="">Todas las categorías</option>
              <option value="sin">Sin categoría</option>
              {categorias.map(c => <option key={c.id} value={c.id}>{c.nombre}</option>)}
            </select>
            <select className="input !w-36" value={estadoFiltro} onChange={e => setEstadoFiltro(e.target.value)}>
              <option>Todos</option>
              <option>Activo</option>
              <option>Inactivo</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-xs text-gray-500 border-b border-gray-800">
                <th className="text-left pb-2 pr-3">Perfume</th>
                <th className="text-left pb-2 pr-3">Categoría</th>
                <th className="text-right pb-2 pr-3">Costo</th>
                <th className="text-center pb-2 pr-3">Tamaño</th>
                <th className="text-right pb-2 pr-3">Precio</th>
                <th className="text-right pb-2 pr-3">Ganancia</th>
                <th className="text-center pb-2 pr-3">Stock</th>
                <th className="text-center pb-2">Acciones</th>
              </tr>
            </thead>
            <tbody>
              {cargando ? (
                <tr><td colSpan={8} className="text-center text-gray-600 py-10 text-xs">Cargando...</td></tr>
              ) : lista.filas.length ? lista.filas.map(p => (
                <Fragment key={p.id}>
                  <tr className={`border-b border-gray-800/50 hover:bg-gray-800/20 transition-colors ${p.estado === 'Inactivo' ? 'opacity-60' : ''}`}>
                    <td className="py-3 pr-3">
                      <div className="font-medium text-gray-100">{p.nombre}</div>
                      <div className="text-xs text-gray-500">
                        {[p.marca, p.sku && `SKU ${p.sku}`, p.proveedor?.nombre && `Prov. ${p.proveedor.nombre}`].filter(Boolean).join(' · ') || '—'}
                      </div>
                      {p.estado === 'Inactivo' && <span className="text-[10px] bg-gray-800 text-gray-400 border border-gray-700 px-2 py-0.5 rounded-full">Inactivo</span>}
                    </td>
                    <td className="py-3 pr-3 text-gray-400">{p.categoria?.nombre || '—'}</td>
                    <td className="py-3 pr-3 text-right text-amber-400">{p.costo ? fmt(p.costo) : '—'}</td>
                    <td className="py-3 pr-3 text-center text-gray-400">{p.ml}ml</td>
                    <td className="py-3 pr-3 text-right font-semibold text-blue-400">{fmt(p.precio)}</td>
                    <td className="py-3 pr-3 text-right font-semibold text-emerald-400">{ganancia(p) !== null ? fmt(ganancia(p)) : '—'}</td>
                    <td className="py-3 pr-3 text-center">
                      <span style={{ color: stockColor(p) }} className="font-bold">{p.stock}</span>
                      {(!p.stock || p.stock <= 0) && <span className="ml-2 text-xs bg-red-950 text-red-400 border border-red-900 px-2 py-0.5 rounded-full">Agotado</span>}
                      {p.stock > 0 && p.stock <= (p.alerta_stock ?? 2) && <span className="ml-2 text-xs bg-amber-950 text-amber-400 border border-amber-900 px-2 py-0.5 rounded-full">Stock bajo</span>}
                    </td>
                    <td className="py-3">
                      <div className="flex gap-2 justify-center flex-wrap">
                        <button onClick={() => abrirPanel(p)} className="text-xs bg-emerald-950 text-emerald-400 border border-emerald-900 px-3 py-1.5 rounded-lg hover:bg-emerald-900 transition-colors">Stock</button>
                        <button onClick={() => editar(p)} className="text-xs bg-gray-800 text-gray-300 px-3 py-1.5 rounded-lg hover:bg-gray-700 transition-colors">Editar</button>
                        <button onClick={() => cambiarEstado(p)} className="text-xs bg-amber-950 text-amber-400 border border-amber-900 px-3 py-1.5 rounded-lg hover:bg-amber-900 transition-colors">
                          {p.estado === 'Activo' ? 'Desactivar' : 'Activar'}
                        </button>
                      </div>
                    </td>
                  </tr>
                  {panelId === p.id && (
                    <tr>
                      <td colSpan={8} className="pb-3 pt-1">
                        <div className="bg-emerald-950/40 border border-emerald-900 rounded-xl px-4 py-3 flex items-end gap-3 flex-wrap">
                          <div>
                            <label className="text-[11px] text-emerald-400 mb-1 block">Movimiento</label>
                            <select className="input !w-40" value={panel.tipo} onChange={e => setPanel(x => ({ ...x, tipo: e.target.value }))}>
                              <option value="Entrada">Entrada (suma)</option>
                              <option value="Salida">Salida (resta)</option>
                              <option value="Ajuste">Ajuste (fija el stock)</option>
                            </select>
                          </div>
                          <div>
                            <label className="text-[11px] text-emerald-400 mb-1 block">{panel.tipo === 'Ajuste' ? 'Nuevo stock' : 'Cantidad'}</label>
                            <input type="number" min="0" step="any" className="input !w-28" placeholder="ej. 2" value={panel.cantidad} onChange={e => setPanel(x => ({ ...x, cantidad: e.target.value }))} />
                          </div>
                          {panel.tipo === 'Entrada' && (
                            <div>
                              <label className="text-[11px] text-emerald-400 mb-1 block">Proveedor (opcional)</label>
                              <select className="input !w-44" value={panel.proveedorId} onChange={e => setPanel(x => ({ ...x, proveedorId: e.target.value }))}>
                                <option value="">{p.proveedor?.nombre ? `Habitual: ${p.proveedor.nombre}` : '— ninguno —'}</option>
                                {proveedores.filter(v => v.estado === 'Activo').map(v => <option key={v.id} value={v.id}>{v.nombre}</option>)}
                              </select>
                            </div>
                          )}
                          <div className="flex-1 min-w-[180px]">
                            <label className="text-[11px] text-emerald-400 mb-1 block">Motivo {panel.tipo === 'Entrada' ? '(opcional)' : '(obligatorio)'}</label>
                            <input className="input" placeholder={panel.tipo === 'Entrada' ? 'ej. Compra a proveedor' : 'ej. Se dañó el frasco / conteo físico'} value={panel.motivo} onChange={e => setPanel(x => ({ ...x, motivo: e.target.value }))} />
                          </div>
                          <button disabled={panelLoading} onClick={() => aplicarMovimiento(p)} className="text-xs bg-emerald-700 text-white px-4 py-2.5 rounded-lg hover:bg-emerald-600 transition-colors font-medium disabled:opacity-50">
                            {panelLoading ? 'Guardando...' : 'Confirmar'}
                          </button>
                          <button onClick={() => setPanelId(null)} className="text-xs text-gray-500 hover:text-gray-300 transition-colors py-2.5">Cancelar</button>
                        </div>
                      </td>
                    </tr>
                  )}
                </Fragment>
              )) : (
                <tr><td colSpan={8} className="text-center text-gray-600 py-10 text-xs">
                  {buscar || catFiltro || estadoFiltro !== 'Todos' ? 'No hay perfumes que coincidan con los filtros.' : 'Aún no hay perfumes. Agrega el primero arriba.'}
                </td></tr>
              )}
            </tbody>
          </table>
        </div>
        <Paginacion page={page} total={lista.total} pageSize={PAGE_SIZE} onChange={setPage} />
      </div>
    </div>
  )
}
