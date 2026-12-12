import { Routes, Route } from 'react-router-dom'
import Sidebar from '../components/Sidebar'
import Totales from './Totales'
import Ventas from './Ventas'
import Decants from './Decants'
import Perfumes from './Perfumes'
import Categorias from './Categorias'
import Proveedores from './Proveedores'
import Clientes from './Clientes'
import Movimientos from './Movimientos'
import Reportes from './Reportes'

export default function Dashboard({ session }) {
  return (
    <div className="flex min-h-screen">
      <Sidebar session={session} />
      <main className="flex-1 p-8 overflow-auto">
        <Routes>
          <Route path="/"         element={<Totales  session={session} />} />
          <Route path="/ventas"   element={<Ventas   session={session} />} />
          <Route path="/decants"  element={<Decants  session={session} />} />
          <Route path="/perfumes" element={<Perfumes session={session} />} />
          <Route path="/categorias"  element={<Categorias  session={session} />} />
          <Route path="/proveedores" element={<Proveedores session={session} />} />
          <Route path="/clientes"    element={<Clientes    session={session} />} />
          <Route path="/movimientos" element={<Movimientos session={session} />} />
          <Route path="/reportes"    element={<Reportes    session={session} />} />
        </Routes>
      </main>
    </div>
  )
}
