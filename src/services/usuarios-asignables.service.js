import { supabase } from '../lib/supabase'

/** Cuentas activas que pueden trabajar un equipo, o null si no se pudo obtener la lista. */
export async function listarUsuariosAsignables() {
  try {
    const { data, error } = await supabase.rpc('listar_usuarios_asignables')
    if (error) throw error
    return data || []
  } catch (error) {
    console.warn('No se pudo cargar la lista de usuarios asignables:', error.message)
    return null
  }
}
