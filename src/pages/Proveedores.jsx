import { Fragment, useEffect, useMemo, useState } from 'react'
import { Toast, useToast } from '../components/Toast'
import {
  listarProveedores, crearProveedor, actualizarProveedor,
  eliminarProveedor, relacionadosDeProveedor,
} from '../services/proveedores'
import { fechaHora } from '../lib/format'

const VACIO = { nombre: '', rnc: '', telefono: '', correo: '', direccion: '', contacto: '', notas: '', estado: 'Activo' }

export default function Proveedores({ session }) {
  const uid = session.user.id
  const { toast, show } = useToast()
  const [proveedores, setProveedores] = useState([])
  const [form, setForm]               = useState(VACIO)
  const [editId, setEditId]           = useState(null)
  const [loading, setLoading]         = useState(false)
  const [cargando, setCargando]       = useState(true)
  const [busqueda, setBusqueda]       = useState('')
  const [abierto, setAbierto]         = useState(null)   // proveedor con "relacionados" desplegado
  const [rel, setRel]                 = useState(null)

  async function cargar() {
    try { setProveedores(await listarProveedores(uid)) } catch (e) { show(e.message, 'error') }
    setCargando(false)
  }
  useEffect(() => { cargar() }, [uid])

  const set = k => e => setForm(f => ({ ...f, [k]: e.target.value }))
  function limpiar() { setForm(VACIO); setEditId(null) }

  const filtrados = useMemo(() => {
    const b = busqueda.trim().toLowerCase()
    if (!b) return proveedores
    return proveedores.filter(p =>
      [p.nombre, p.rnc, p.contacto, p.telefono, p.correo].some(v => (v || '').toLowerCase().includes(b)))
  }, [proveedores, busqueda])

  async function guardar(e) {
    e.preventDefault()
    if (!form.nombre.trim()) return show('El nombre del proveedor es obligatorio.', 'error')
    if (form.correo && !/^\S+@\S+\.\S+$/.test(form.correo.trim())) return show('El correo electrónico no es válido.', 'error')
    setLoading(true)
    try {
      const datos = {
        nombre: form.nombre.trim(), rnc: form.rnc.trim() || null, telefono: form.telefono.trim() || null,
        correo: form.correo.trim() || null, direccion: form.direccion.trim() || null,
        contacto: form.contacto.trim() || null, notas: form.notas.trim() || null, estado: form.estado,
      }
      if (editId) await actualizarProveedor(editId, datos)
      else await crearProveedor(uid, datos)
      show(editId ? 'Proveedor actualizado' : 'Proveedor agregado')
      limpiar()
      await cargar()
    } catch (err) { show(err.message, 'error') }
    setLoading(false)
  }

  function editar(p) {
    setEditId(p.id)
    setForm({
      nombre: p.nombre || '', rnc: p.rnc || '', telefono: p.telefono || '', correo: p.correo || '',
      direccion: p.direccion || '', contacto: p.contacto || '', notas: p.notas || '', estado: p.estado || 'Activo',
    })
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  async function cambiarEstado(p) {
    const nuevo = p.estado === 'Activo' ? 'Inactivo' : 'Activo'
    if (nuevo === 'Inactivo' && !confirm(`¿Desactivar al proveedor "${p.nombre}"?`)) return
    try {
      await actualizarProveedor(p.id, { estado: nuevo })
      show(nuevo === 'Activo' ? 'Proveedor activado' : 'Proveedor desactivado')
      await cargar()
    } catch (err) { show(err.message, 'error') }
  }

  async function eliminar(p) {
    if (!confirm(`¿Eliminar al proveedor "${p.nombre}"? Los productos y entradas que lo mencionan conservarán su historial sin proveedor.`)) return
    try {
      await eliminarProveedor(p.id)
      show('Proveedor eliminado')
      if (editId === p.id) limpiar()
      await cargar()
    } catch (err) { show(err.message, 'error') }
  }

  async function verRelacionados(p) {
    if (abierto === p.id) { setAbierto(null); return }
    setAbierto(p.id); setRel(null)
    try { setRel(await relacionadosDeProveedor(uid, p.id)) }
    catch (err) { show(err.message, 'error'); setAbierto(null) }
  }

  return (
    <div>
      <Toast toast={toast} />
      <h1 className="text-2xl font-bold mb-1">Proveedores</h1>
      <p className="text-gray-400 text-sm mb-6">Gestiona los proveedores de tus perfumes y las entradas de mercancía</p>

      <div className="card mb-6">
        <h2 className="text-sm font-semibold text-gray-300 mb-4">{editId ? 'Editar proveedor' : 'Agregar nuevo proveedor'}</h2>
        <form onSubmit={guardar}>
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 mb-4">
            <div className="lg:col-span-2">
              <label className="text-xs text-gray-400 mb-1.5 block">Nombre comercial o razón social</label>
              <input className="input" placeholder="ej. Distribuidora Aroma" value={form.nombre} onChange={set('nombre')} required />
            </div>
            <div>
              <label className="text-xs text-gray-400 mb-1.5 block">RNC (opcional)</label>
              <input className="input" placeholder="ej. 130123456" value={form.rnc} onChange={set('rnc')} />
            </div>
            <div>
              <label className="text-xs text-gray-400 mb-1.5 block">Persona de contacto</label>
              <input className="input" placeholder="ej. Carlos Peña" value={form.contacto} onChange={set('contacto')} />
            </div>
            <div>
              <label className="text-xs text-gray-400 mb-1.5 block">Teléfono</label>
              <input className="input" placeholder="ej. 809-555-0101" value={form.telefono} onChange={set('telefono')} />
            </div>
            <div>
              <label className="text-xs text-gray-400 mb-1.5 block">Correo</label>
              <input className="input" type="email" placeholder="proveedor@correo.com" value={form.correo} onChange={set('correo')} />
            </div>
            <div className="lg:col-span-2">
              <label className="text-xs text-gray-400 mb-1.5 block">Dirección</label>
              <input className="input" placeholder="ej. Santiago, RD" value={form.direccion} onChange={set('direccion')} />
            </div>
            <div className="lg:col-span-3">
              <label className="text-xs text-gray-400 mb-1.5 block">Notas</label>
              <input className="input" placeholder="ej. Entrega en 3 días, acepta transferencia" value={form.notas} onChange={set('notas')} />
            </div>
            <div>
              <label className="text-xs text-gray-400 mb-1.5 block">Estado</label>
              <select className="input" value={form.estado} onChange={set('estado')}>
                <option>Activo</option>
                <option>Inactivo</option>
              </select>
            </div>
          </div>
          <div className="flex gap-3">
            <button className="btn-primary" type="submit" disabled={loading}>
              {loading ? 'Guardando...' : editId ? 'Guardar cambios' : '+ Agregar proveedor'}
            </button>
            {editId && <button type="button" className="btn-secondary" onClick={limpiar}>Cancelar edición</button>}
          </div>
        </form>
      </div>

      <div className="card">
        <div className="flex items-center justify-between gap-4 mb-4 flex-wrap">
          <h2 className="text-sm font-semibold text-gray-300">Catálogo de proveedores</h2>
          <input className="input !w-64" placeholder="Buscar por nombre, RNC, contacto..." value={busqueda} onChange={e => setBusqueda(e.target.value)} />
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-xs text-gray-500 border-b border-gray-800">
                <th className="text-left pb-2 pr-3">Nombre</th>
                <th className="text-left pb-2 pr-3">RNC</th>
                <th className="text-left pb-2 pr-3">Contacto</th>
                <th className="text-left pb-2 pr-3">Teléfono</th>
                <th className="text-center pb-2 pr-3">Estado</th>
                <th className="text-center pb-2">Acciones</th>
              </tr>
            </thead>
            <tbody>
              {cargando ? (
                <tr><td colSpan={6} className="text-center text-gray-600 py-10 text-xs">Cargando...</td></tr>
              ) : filtrados.length ? filtrados.map(p => (
                <Fragment key={p.id}>
                  <tr className={`border-b border-gray-800/50 hover:bg-gray-800/20 transition-colors ${p.estado === 'Inactivo' ? 'opacity-60' : ''}`}>
                    <td className="py-3 pr-3">
                      <div className="font-medium text-gray-100">{p.nombre}</div>
                      {p.notas && <div className="text-xs text-gray-500">{p.notas}</div>}
                    </td>
                    <td className="py-3 pr-3 text-gray-400">{p.rnc || '—'}</td>
                    <td className="py-3 pr-3 text-gray-400">{p.contacto || '—'}</td>
                    <td className="py-3 pr-3 text-gray-400">{p.telefono || '—'}</td>
                    <td className="py-3 pr-3 text-center"><span className={p.estado === 'Activo' ? 'badge-decant' : 'badge-perfume'}>{p.estado}</span></td>
                    <td className="py-3">
                      <div className="flex gap-2 justify-center flex-wrap">
                        <button onClick={() => verRelacionados(p)} className="text-xs bg-brand-900/50 text-brand-400 border border-brand-800 px-3 py-1.5 rounded-lg hover:bg-brand-800 transition-colors">Relacionados</button>
                        <button onClick={() => editar(p)} className="text-xs bg-gray-800 text-gray-300 px-3 py-1.5 rounded-lg hover:bg-gray-700 transition-colors">Editar</button>
                        <button onClick={() => cambiarEstado(p)} className="text-xs bg-amber-950 text-amber-400 border border-amber-900 px-3 py-1.5 rounded-lg hover:bg-amber-900 transition-colors">
                          {p.estado === 'Activo' ? 'Desactivar' : 'Activar'}
                        </button>
                        <button onClick={() => eliminar(p)} className="text-xs bg-red-950 text-red-400 border border-red-900 px-2 py-1.5 rounded-lg hover:bg-red-900 transition-colors">✕</button>
                      </div>
                    </td>
                  </tr>
                  {abierto === p.id && (
                    <tr>
                      <td colSpan={6} className="pb-3 pt-1">
                        <div className="bg-gray-800/40 border border-gray-800 rounded-xl px-4 py-3 text-xs text-gray-400 grid md:grid-cols-2 gap-4">
                          {!rel ? <span>Cargando...</span> : (
                            <>
                              <div>
                                <p className="text-gray-300 font-semibold mb-1">Perfumes asignados ({rel.productos.length})</p>
                                {rel.productos.length
                                  ? rel.productos.map(x => <p key={x.id}>{x.nombre} · stock {x.stock}</p>)
                                  : <p>Ningún perfume asignado a este proveedor.</p>}
                              </div>
                              <div>
                                <p className="text-gray-300 font-semibold mb-1">Últimas entradas de mercancía</p>
                                {rel.entradas.length
                                  ? rel.entradas.map(x => <p key={x.id}>+{x.cantidad} {x.nombre} · {fechaHora(x.created_at)}</p>)
                                  : <p>Sin entradas registradas con este proveedor.</p>}
                              </div>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  )}
                </Fragment>
              )) : (
                <tr><td colSpan={6} className="text-center text-gray-600 py-10 text-xs">{busqueda ? 'No hay resultados para tu búsqueda.' : 'Aún no hay proveedores. Agrega el primero arriba.'}</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
