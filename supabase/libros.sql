begin;
create table if not exists public.prestamos_libros (
  id uuid primary key,
  nombre text not null,
  condicion text not null,
  instituto text not null,
  carrera text not null,
  semestre text not null,
  sexo text not null,
  telefono text not null,
  correo text not null,
  titulo text not null,
  autor text not null,
  genero text not null,
  retraso integer not null default 0 check (retraso >= 0),
  inicio timestamptz not null default now(),
  devolucion timestamptz
);
alter table public.prestamos_libros enable row level security;
revoke all on public.prestamos_libros from anon, public;
grant select, insert, update on public.prestamos_libros to authenticated;
drop policy if exists bibliotecarios on public.prestamos_libros;
create policy bibliotecarios on public.prestamos_libros for all to authenticated using (true) with check (true);
commit;
