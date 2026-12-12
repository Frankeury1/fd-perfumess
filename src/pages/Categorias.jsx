import { useEffect, useState } from 'react'
import { Toast, useToast } from '../components/Toast'
import {
  listarCategorias, crearCategoria, actualizarCategoria,
  contarProductosDeCategoria, eliminarCategoria,
} from '../services/categorias'
import { listarTodosPerfumes } from '../services/perfumes'

const VACIO = { nombre: '', descripcion: '', estado: 'Activo' }

export default function Categorias({ session }) {
  const uid = session.user.id
  const { toast, show } = useToast()
  const [categorias, setCategorias] = useState([])
  const [conteo, setConteo]         = useState({})
  const [form, setForm]             = useState(VACIO)
  const [editId, setEditId]         = useState(null)
  const [loading, setLoading]       = useState(false)
  const [cargando, setCargando]     = useState(true)

  async function cargar() {
    try {
      const [c, p] = await Promise.all([listarCategorias(uid), listarTodosPerfumes(uid)])
      setCategorias(c)
      const m = {}
      p.forEach(x => { if (x.categoria_id) m[x.categoria_id] = (m[x.categoria_id] || 0) + 1 })
      setConteo(m)
    } catch (e) { show(e.message, 'error') }
    setCargando(false)
  }
  useEffect(() => { cargar() }, [uid])

  const set = k => e => setForm(f => ({ ...f, [k]: e.target.value }))
  function limpiar() { setForm(VACIO); setEditId(null) }

  async function guardar(e) {
    e.preventDefault()
    const nombre = form.nombre.trim()
    if (!nombre) return show('El nombre de la categoría es obligatorio.', 'error')
    setLoading(true)
    try {
      const datos = { nombre, descripcion: form.descripcion.trim() || null, estado: form.estado }
      if (editId) await actualizarCategoria(editId, datos)
      else await crearCategoria(uid, datos)
      show(editId ? 'Categoría actualizada' : 'Categoría agregada')
      limpiar()
      await cargar()
    } catch (err) { show(err.message, 'error') }
    setLoading(false)
  }

  function editar(c) {
    setEditId(c.id)
    setForm({ nombre: c.nombre, descripcion: c.descripcion || '', estado: c.estado })
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  async function cambiarEstado(c) {
    const nuevo = c.estado === 'Activo' ? 'Inactivo' : 'Activo'
    if (nuevo === 'Inactivo' && !confirm(`¿Desactivar la categoría "${c.nombre}"? Sus productos se conservan.`)) return
    try {
      await actualizarCategoria(c.id, { estado: nuevo })
      show(nuevo === 'Activo' ? 'Categoría activada' : 'Categoría desactivada')
      await cargar()
    } catch (err) { show(err.message, 'error') }
  }

  async function eliminar(c) {
    try {
      const n = await contarProductosDeCategoria(c.id)
      if (n > 0) {
        return show(`"${c.nombre}" tiene ${n} producto${n > 1 ? 's' : ''} asociado${n > 1 ? 's' : ''}. Desactívala, o cambia la categoría de esos productos antes de eliminarla.`, 'error')
      }
      if (!confirm(`¿Eliminar la categoría "${c.nombre}"?`)) return
      await eliminarCategoria(c.id)
      show('Categoría eliminada')
      if (editId === c.id) limpiar()
      await cargar()
    } catch (err) { show(err.message, 'error') }
  }

  return (
    <div>
      <Toast toast={toast} />
      <h1 className="text-2xl font-bold mb-1">Categorías</h1>
      <p className="text-gray-400 text-sm mb-6">Organiza tus perfumes por categoría (ej. Hombre, Mujer, Unisex, Árabes)</p>

      <div className="card mb-6">
        <h2 className="text-sm font-semibold text-gray-300 mb-4">{editId ? 'Editar categoría' : 'Agregar nueva categoría'}</h2>
        <form onSubmit={guardar}>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-4">
            <div>
              <label className="text-xs text-gray-400 mb-1.5 block">Nombre</label>
              <input className="input" placeholder="ej. Unisex" value={form.nombre} onChange={set('nombre')} required />
            </div>
            <div className="lg:col-span-2">
              <label className="text-xs text-gray-400 mb-1.5 block">Descripción (opcional)</label>
              <input className="input" placeholder="ej. Fragancias para todos" value={form.descripcion} onChange={set('descripcion')} />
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
              {loading ? 'Guardando...' : editId ? 'Guardar cambios' : '+ Agregar categoría'}
            </button>
            {editId && <button type="button" className="btn-secondary" onClick={limpiar}>Cancelar edición</button>}
          </div>
        </form>
      </div>

      <div className="card">
        <h2 className="text-sm font-semibold text-gray-300 mb-4">Catálogo de categorías</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-xs text-gray-500 border-b border-gray-800">
                <th className="text-left pb-2 pr-3">Nombre</th>
                <th className="text-left pb-2 pr-3">Descripción</th>
                <th className="text-center pb-2 pr-3">Productos</th>
                <th className="text-center pb-2 pr-3">Estado</th>
                <th className="text-center pb-2">Acciones</th>
              </tr>
            </thead>
            <tbody>
              {cargando ? (
                <tr><td colSpan={5} className="text-center text-gray-600 py-10 text-xs">Cargando...</td></tr>
              ) : categorias.length ? categorias.map(c => (
                <tr key={c.id} className={`border-b border-gray-800/50 hover:bg-gray-800/20 transition-colors ${c.estado === 'Inactivo' ? 'opacity-60' : ''}`}>
                  <td className="py-3 pr-3 font-medium text-gray-100">{c.nombre}</td>
                  <td className="py-3 pr-3 text-gray-400">{c.descripcion || '—'}</td>
                  <td className="py-3 pr-3 text-center text-gray-300">{conteo[c.id] || 0}</td>
                  <td className="py-3 pr-3 text-center">
                    <span className={c.estado === 'Activo' ? 'badge-decant' : 'badge-perfume'}>{c.estado}</span>
                  </td>
                  <td className="py-3">
                    <div className="flex gap-2 justify-center">
                      <button onClick={() => editar(c)} className="text-xs bg-gray-800 text-gray-300 px-3 py-1.5 rounded-lg hover:bg-gray-700 transition-colors">Editar</button>
                      <button onClick={() => cambiarEstado(c)} className="text-xs bg-amber-950 text-amber-400 border border-amber-900 px-3 py-1.5 rounded-lg hover:bg-amber-900 transition-colors">
                        {c.estado === 'Activo' ? 'Desactivar' : 'Activar'}
                      </button>
                      <button onClick={() => eliminar(c)} className="text-xs bg-red-950 text-red-400 border border-red-900 px-2 py-1.5 rounded-lg hover:bg-red-900 transition-colors">✕</button>
                    </div>
                  </td>
                </tr>
              )) : (
                <tr><td colSpan={5} className="text-center text-gray-600 py-10 text-xs">Aún no hay categorías. Agrega la primera arriba.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
