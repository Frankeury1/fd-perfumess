import { useEffect, useMemo, useState } from 'react'
import { Toast, useToast } from '../components/Toast'
import { listarClientes, crearCliente, actualizarCliente, eliminarCliente } from '../services/clientes'
import { fechaLegible } from '../lib/format'

const VACIO = { nombre: '', telefono: '', correo: '', direccion: '', tipo_cliente: 'Regular', notas: '' }

export default function Clientes({ session }) {
  const uid = session.user.id
  const { toast, show } = useToast()
  const [clientes, setClientes] = useState([])
  const [form, setForm]         = useState(VACIO)
  const [editId, setEditId]     = useState(null)
  const [loading, setLoading]   = useState(false)
  const [cargando, setCargando] = useState(true)
  const [busqueda, setBusqueda] = useState('')

  async function cargar() {
    try { setClientes(await listarClientes(uid)) } catch (e) { show(e.message, 'error') }
    setCargando(false)
  }
  useEffect(() => { cargar() }, [uid])

  const set = k => e => setForm(f => ({ ...f, [k]: e.target.value }))
  function limpiar() { setForm(VACIO); setEditId(null) }

  const filtrados = useMemo(() => {
    const b = busqueda.trim().toLowerCase()
    if (!b) return clientes
    return clientes.filter(c => [c.nombre, c.telefono, c.correo].some(v => (v || '').toLowerCase().includes(b)))
  }, [clientes, busqueda])

  async function guardar(e) {
    e.preventDefault()
    if (!form.nombre.trim()) return show('El nombre del cliente es obligatorio.', 'error')
    if (form.correo && !/^\S+@\S+\.\S+$/.test(form.correo.trim())) return show('El correo electrónico no es válido.', 'error')
    setLoading(true)
    try {
      const datos = {
        nombre: form.nombre.trim(), telefono: form.telefono.trim() || null, correo: form.correo.trim() || null,
        direccion: form.direccion.trim() || null, tipo_cliente: form.tipo_cliente, notas: form.notas.trim() || null,
      }
      if (editId) await actualizarCliente(editId, datos)
      else await crearCliente(uid, datos)
      show(editId ? 'Cliente actualizado' : 'Cliente agregado')
      limpiar()
      await cargar()
    } catch (err) { show(err.message, 'error') }
    setLoading(false)
  }

  function editar(c) {
    setEditId(c.id)
    setForm({
      nombre: c.nombre || '', telefono: c.telefono || '', correo: c.correo || '',
      direccion: c.direccion || '', tipo_cliente: c.tipo_cliente || 'Regular', notas: c.notas || '',
    })
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  async function eliminar(c) {
    if (!confirm(`¿Eliminar al cliente "${c.nombre}"? Sus ventas anteriores se conservan con su nombre.`)) return
    try {
      await eliminarCliente(c.id)
      show('Cliente eliminado')
      if (editId === c.id) limpiar()
      await cargar()
    } catch (err) { show(err.message, 'error') }
  }

  return (
    <div>
      <Toast toast={toast} />
      <h1 className="text-2xl font-bold mb-1">Clientes</h1>
      <p className="text-gray-400 text-sm mb-6">Registra a tus clientes. En las ventas también puedes usar "Consumidor final" sin pedir datos</p>

      <div className="card mb-6">
        <h2 className="text-sm font-semibold text-gray-300 mb-4">{editId ? 'Editar cliente' : 'Agregar nuevo cliente'}</h2>
        <form onSubmit={guardar}>
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 mb-4">
            <div className="lg:col-span-2">
              <label className="text-xs text-gray-400 mb-1.5 block">Nombre</label>
              <input className="input" placeholder="ej. María López" value={form.nombre} onChange={set('nombre')} required />
            </div>
            <div>
              <label className="text-xs text-gray-400 mb-1.5 block">Teléfono (opcional)</label>
              <input className="input" placeholder="ej. 809-555-1122" value={form.telefono} onChange={set('telefono')} />
            </div>
            <div>
              <label className="text-xs text-gray-400 mb-1.5 block">Correo (opcional)</label>
              <input className="input" type="email" placeholder="cliente@correo.com" value={form.correo} onChange={set('correo')} />
            </div>
            <div className="lg:col-span-2">
              <label className="text-xs text-gray-400 mb-1.5 block">Dirección (opcional)</label>
              <input className="input" placeholder="ej. Santo Domingo, RD" value={form.direccion} onChange={set('direccion')} />
            </div>
            <div>
              <label className="text-xs text-gray-400 mb-1.5 block">Tipo de cliente</label>
              <select className="input" value={form.tipo_cliente} onChange={set('tipo_cliente')}>
                <option>Regular</option>
                <option>Frecuente</option>
                <option>Mayorista</option>
              </select>
            </div>
            <div>
              <label className="text-xs text-gray-400 mb-1.5 block">Notas (opcional)</label>
              <input className="input" placeholder="ej. Prefiere fragancias dulces" value={form.notas} onChange={set('notas')} />
            </div>
          </div>
          <div className="flex gap-3">
            <button className="btn-primary" type="submit" disabled={loading}>
              {loading ? 'Guardando...' : editId ? 'Guardar cambios' : '+ Agregar cliente'}
            </button>
            {editId && <button type="button" className="btn-secondary" onClick={limpiar}>Cancelar edición</button>}
          </div>
        </form>
      </div>

      <div className="card">
        <div className="flex items-center justify-between gap-4 mb-4 flex-wrap">
          <h2 className="text-sm font-semibold text-gray-300">Catálogo de clientes</h2>
          <input className="input !w-64" placeholder="Buscar por nombre, teléfono o correo..." value={busqueda} onChange={e => setBusqueda(e.target.value)} />
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-xs text-gray-500 border-b border-gray-800">
                <th className="text-left pb-2 pr-3">Nombre</th>
                <th className="text-left pb-2 pr-3">Teléfono</th>
                <th className="text-left pb-2 pr-3">Correo</th>
                <th className="text-center pb-2 pr-3">Tipo</th>
                <th className="text-left pb-2 pr-3">Registro</th>
                <th className="text-center pb-2">Acciones</th>
              </tr>
            </thead>
            <tbody>
              {cargando ? (
                <tr><td colSpan={6} className="text-center text-gray-600 py-10 text-xs">Cargando...</td></tr>
              ) : filtrados.length ? filtrados.map(c => (
                <tr key={c.id} className="border-b border-gray-800/50 hover:bg-gray-800/20 transition-colors">
                  <td className="py-3 pr-3">
                    <div className="font-medium text-gray-100">{c.nombre}</div>
                    {c.notas && <div className="text-xs text-gray-500">{c.notas}</div>}
                  </td>
                  <td className="py-3 pr-3 text-gray-400">{c.telefono || '—'}</td>
                  <td className="py-3 pr-3 text-gray-400">{c.correo || '—'}</td>
                  <td className="py-3 pr-3 text-center"><span className="badge-perfume">{c.tipo_cliente}</span></td>
                  <td className="py-3 pr-3 text-gray-500 text-xs">{fechaLegible(c.created_at)}</td>
                  <td className="py-3">
                    <div className="flex gap-2 justify-center">
                      <button onClick={() => editar(c)} className="text-xs bg-gray-800 text-gray-300 px-3 py-1.5 rounded-lg hover:bg-gray-700 transition-colors">Editar</button>
                      <button onClick={() => eliminar(c)} className="text-xs bg-red-950 text-red-400 border border-red-900 px-2 py-1.5 rounded-lg hover:bg-red-900 transition-colors">✕</button>
                    </div>
                  </td>
                </tr>
              )) : (
                <tr><td colSpan={6} className="text-center text-gray-600 py-10 text-xs">{busqueda ? 'No hay resultados para tu búsqueda.' : 'Aún no hay clientes. Agrega el primero arriba.'}</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
