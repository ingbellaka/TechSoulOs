import { createRouter, createWebHistory } from 'vue-router'
import { useAuthStore } from '../stores/auth'

import LoginView from '../views/LoginView.vue'
const RecuperarContrasenaView = () => import('../views/RecuperarContrasenaView.vue')
const RestablecerContrasenaView = () => import('../views/RestablecerContrasenaView.vue')
const SinPermisoView = () => import('../views/SinPermisoView.vue')
const MoreView = () => import('../views/MoreView.vue')
import DashboardView from '../views/DashboardView.vue'
const ClientesView = () => import('../views/ClientesView.vue')
const EquiposView = () => import('../views/EquiposView.vue')
const NuevaOrdenView = () => import('../views/NuevaOrdenView.vue')
const OrdenesView = () => import('../views/OrdenesView.vue')
const DetalleOrdenView = () => import('../views/DetalleOrdenView.vue')
const EditarOrdenView = () => import('../views/EditarOrdenView.vue')
const InventarioView = () => import('../views/InventarioView.vue')
const CatalogoServiciosView = () => import('../views/CatalogoServiciosView.vue')
const VentasView = () => import('../views/VentasView.vue')
const ComprasView = () => import('../views/ComprasView.vue')
const OrdenCompraDetalleView = () => import('../views/OrdenCompraDetalleView.vue')
const CajaView = () => import('../views/CajaView.vue')
const AgendaView = () => import('../views/AgendaView.vue')
const TableroTallerView = () => import('../views/TableroTallerView.vue')
const TallerView = () => import('../views/TallerView.vue')
const ControlCalidadView = () => import('../views/ControlCalidadView.vue')
const CorteCajaView = () => import('../views/CorteCajaView.vue')
const ConfiguracionView = () => import('../views/ConfiguracionView.vue')
const GarantiasView = () => import('../views/GarantiasView.vue')
const ReportesView = () => import('../views/ReportesView.vue')
const UsuariosView = () => import('../views/UsuariosView.vue')
const TarifarioView = () => import('../views/TarifarioView.vue')
const CotizadorView = () => import('../views/CotizadorView.vue')
const ComisionesView = () => import('../views/ComisionesView.vue')
const RentabilidadView = () => import('../views/RentabilidadView.vue')
const FirmaGarantiaPublicaView = () => import('../views/FirmaGarantiaPublicaView.vue')

/* Módulos desactivados por simplificación (código intacto en src/views, solo
   desconectados del router y del menú). Para reactivar alguno: descomenta su
   import aquí arriba, agrega su ruta abajo, y agrégalo de vuelta en
   AppSidebar.vue.
   - ConversacionesView, AIHubView, AutomatizacionesView, InteligenciaPreciosView,
     BaseConocimientoView, PromocionesView, PlantillasView, AuditoriaView,
     IAConfigView, AgenteIAView, ConfigAgenteIAView, PresupuestosView
*/

const OPERACION = ['admin', 'recepcion', 'tecnico']
const FINANZAS = ['admin', 'recepcion']
const SOLO_ADMIN = ['admin']

const routes = [
  { path: '/login', name: 'login', component: LoginView, meta: { public: true, guestOnly: true } },
  { path: '/recuperar-contrasena', name: 'recuperarContrasena', component: RecuperarContrasenaView, meta: { public: true, guestOnly: true } },
  { path: '/restablecer-contrasena', name: 'restablecerContrasena', component: RestablecerContrasenaView, meta: { public: true } },
  { path: '/firma-garantia/:token', name: 'firmaGarantiaPublica', component: FirmaGarantiaPublicaView, meta: { public: true } },
  { path: '/sin-permiso', name: 'sinPermiso', component: SinPermisoView },
  { path: '/mas', name: 'mas', component: MoreView },
  { path: '/', name: 'dashboard', component: DashboardView },
  { path: '/clientes', name: 'clientes', component: ClientesView, meta: { roles: OPERACION } },
  { path: '/equipos', name: 'equipos', component: EquiposView, meta: { roles: OPERACION } },
  { path: '/nueva-orden', name: 'nuevaOrden', component: NuevaOrdenView, meta: { roles: OPERACION } },
  { path: '/ordenes', name: 'ordenes', component: OrdenesView, meta: { roles: OPERACION } },
  { path: '/agenda', name: 'agenda', component: AgendaView, meta: { roles: OPERACION } },
  {
    path: '/taller', name: 'taller', component: TableroTallerView, meta: { roles: OPERACION },
    // Los enlaces a una sola orden conservan la vista con diagnóstico, fotos y pruebas.
    beforeEnter: to => to.query.orden ? { name: 'seguimientoTaller', params: { id: to.query.orden } } : true
  },
  { path: '/taller/:id/seguimiento', name: 'seguimientoTaller', component: TallerView, props: r => ({ orderId: r.params.id }), meta: { roles: OPERACION } },
  { path: '/taller/:id/control', name: 'controlCalidad', component: ControlCalidadView, meta: { roles: OPERACION } },
  { path: '/ordenes/:id', name: 'detalleOrden', component: DetalleOrdenView, meta: { roles: OPERACION } },
  { path: '/ordenes/:id/editar', name: 'editarOrden', component: EditarOrdenView, meta: { roles: OPERACION } },
  { path: '/catalogo-servicios', name: 'catalogoServicios', component: CatalogoServiciosView, meta: { roles: OPERACION } },
  { path: '/inventario', name: 'inventario', component: InventarioView, meta: { roles: OPERACION } },
  { path: '/ventas', name: 'ventas', component: VentasView, meta: { roles: FINANZAS } },
  { path: '/tarifario', name: 'tarifario', component: TarifarioView, meta: { roles: OPERACION } },
  { path: '/cotizador', name: 'cotizador', component: CotizadorView, meta: { roles: OPERACION } },
  { path: '/lista-de-precios', name: 'listaPrecios', component: CotizadorView, meta: { roles: OPERACION } },
  { path: '/compras', name: 'compras', component: ComprasView, meta: { roles: FINANZAS } },
  { path: '/compras/:id', name: 'ordenCompraDetalle', component: OrdenCompraDetalleView, meta: { roles: FINANZAS } },
  { path: '/caja', name: 'caja', component: CajaView, meta: { roles: FINANZAS } },
  { path: '/corte-caja', name: 'corteCaja', component: CorteCajaView, meta: { roles: FINANZAS } },
  { path: '/garantias', name: 'garantias', component: GarantiasView, meta: { roles: OPERACION } },
  { path: '/reportes', name: 'reportes', component: ReportesView, meta: { roles: FINANZAS } },
  { path: '/comisiones', name: 'comisiones', component: ComisionesView, meta: { roles: OPERACION } },
  { path: '/rentabilidad', name: 'rentabilidad', component: RentabilidadView, meta: { roles: SOLO_ADMIN } },
  { path: '/usuarios', name: 'usuarios', component: UsuariosView, meta: { roles: SOLO_ADMIN } },
  { path: '/configuracion', name: 'configuracion', component: ConfiguracionView, meta: { roles: SOLO_ADMIN } },
  { path: '/:pathMatch(.*)*', redirect: '/' }
]

const router = createRouter({ history: createWebHistory(), routes })

router.beforeEach(async (to) => {
  const auth = useAuthStore()
  await auth.initialize()

  if (to.meta.guestOnly && auth.isLoggedIn) return '/'
  if (to.meta.public) return true
  if (!auth.isLoggedIn) return { path: '/login', query: { redirect: to.fullPath } }
  if (!auth.perfil || auth.perfil.activo === false) {
    await auth.logout()
    return '/login'
  }
  if (Array.isArray(to.meta.roles) && !auth.can(to.meta.roles)) return '/sin-permiso'
  return true
})

// Tras un despliegue, una pestaña abierta puede pedir archivos que ya no existen.
// Se recarga una sola vez en la ruta destino para obtener la versión nueva.
const RECARGA_KEY = 'techsoul:recarga-version'
let falloCarga = false
window.addEventListener('vite:preloadError', () => { falloCarga = true })

router.onError((error, to) => {
  const esFalloCarga = falloCarga || /dynamically imported module|module script failed/i.test(error?.message || '')
  falloCarga = false
  if (!esFalloCarga || sessionStorage.getItem(RECARGA_KEY)) return
  sessionStorage.setItem(RECARGA_KEY, '1')
  window.location.assign(to.fullPath)
})

router.afterEach((_to, _from, failure) => {
  if (!failure) sessionStorage.removeItem(RECARGA_KEY)
})

export default router
