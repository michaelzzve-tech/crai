import { supabase } from './supabaseClient';

export interface PrestamoLibro {
  id: string;
  inicio: string;
  devolucion: string | null;
  nombre: string;
  condicion: string;
  instituto: string;
  carrera: string;
  semestre: string;
  sexo: string;
  telefono: string;
  correo: string;
  titulo: string;
  autor: string;
  genero: string;
  retraso: number;
}

const tabla = 'prestamos_libros';
const clave = 'biblioteca.v3.' + tabla;

function locales(): PrestamoLibro[] {
  return JSON.parse(localStorage.getItem(clave) ?? '[]');
}

export async function listarLibros(): Promise<PrestamoLibro[]> {
  if (!supabase) return locales();
  const registros: PrestamoLibro[] = [];
  for (;;) {
    const desde = registros.length;
    const { data, error } = await supabase.from(tabla).select('*').order('inicio', { ascending: false })
      .order('id').range(desde, desde + 499);
    if (error) throw new Error(error.code === 'PGRST205' ? 'Para habilitar Libros, ejecute libros.sql en Supabase.' : error.message);
    registros.push(...data);
    if (data.length < 500) return registros;
  }
}

export async function guardarLibro(libro: PrestamoLibro, nuevo: boolean) {
  if (supabase) {
    const consulta = supabase.from(tabla);
    const resultado = nuevo ? consulta.insert(libro) : consulta.update(libro).eq('id', libro.id).is('devolucion', null);
    const { error } = await resultado.select('id').single();
    if (error) throw new Error(error.message);
    return;
  }
  const lista = locales();
  const indice = lista.findIndex(r => r.id === libro.id);
  if (nuevo) lista.unshift(libro);
  else if (indice >= 0 && !lista[indice].devolucion) lista[indice] = libro;
  else throw new Error('Este préstamo ya no está activo.');
  localStorage.setItem(clave, JSON.stringify(lista));
}
