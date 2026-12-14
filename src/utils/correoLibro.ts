import type { PrestamoLibro } from '../data/libros';
import { formatearDia } from './fechas';

export function correoLibro(libro: PrestamoLibro, limite: string, hoy: string) {
  if (libro.devolucion || hoy <= limite) return null;
  const asunto = 'CRAI · Recordatorio de devolución de libro';
  const mensaje = [
    `Hola, ${libro.nombre}.`,
    '',
    `El plazo para devolver «${libro.titulo}», de ${libro.autor}, venció el ${formatearDia(limite)}.`,
    'Por favor, devuelve el libro en la biblioteca lo antes posible. Si ya lo devolviste, puedes ignorar este mensaje.',
    '',
    'Gracias,',
    'Biblioteca CRAI',
  ].join('\r\n');
  const destinatario = encodeURIComponent(libro.correo.trim()).replace('%40', '@');
  return `mailto:${destinatario}?subject=${encodeURIComponent(asunto)}&body=${encodeURIComponent(mensaje)}`;
}
