-- TechSoul OS · Asignar cada orden a una cuenta de usuario.
-- Solo agrega: no modifica ni borra datos de órdenes existentes.
begin;

alter table public.ordenes
  add column if not exists tecnico_id uuid references public.perfiles(id) on delete set null;
create index if not exists ordenes_tecnico_id_idx on public.ordenes(tecnico_id);

-- Los perfiles ajenos solo los lee un admin. Esta función expone únicamente
-- id, nombre y rol de las cuentas activas al personal operativo.
create or replace function public.listar_usuarios_asignables()
returns table (id uuid, nombre text, rol text)
language sql stable security definer set search_path = ''
as $$
  select p.id,
         coalesce(nullif(trim(p.nombre), ''), split_part(p.email, '@', 1), 'Usuario')::text,
         p.rol::text
  from public.perfiles p
  where p.activo
    and p.rol::text in ('admin', 'recepcion', 'tecnico')
    and public.mi_rol()::text in ('admin', 'recepcion', 'tecnico')
  order by 2;
$$;
revoke all on function public.listar_usuarios_asignables() from public, anon;
grant execute on function public.listar_usuarios_asignables() to authenticated;

-- Mantiene de acuerdo la cuenta (tecnico_id) y el nombre visible (tecnico).
create or replace function public.sincronizar_tecnico_orden()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare v_nombre text;
begin
  if new.tecnico_id is not null
     and (tg_op = 'INSERT' or new.tecnico_id is distinct from old.tecnico_id) then
    select coalesce(nullif(trim(p.nombre), ''), split_part(p.email, '@', 1), 'Usuario')
      into v_nombre
    from public.perfiles p
    where p.id = new.tecnico_id and p.activo
      and p.rol::text in ('admin', 'recepcion', 'tecnico');
    if v_nombre is null then
      raise exception 'El usuario elegido no está activo o no puede trabajar órdenes.';
    end if;
    new.tecnico := v_nombre;
  elsif tg_op = 'UPDATE' and new.tecnico_id is not null
        and new.tecnico is distinct from old.tecnico then
    -- Una versión anterior de la app cambió solo el nombre.
    new.tecnico_id := null;
  end if;
  return new;
end;
$$;
revoke all on function public.sincronizar_tecnico_orden() from public, anon, authenticated;

drop trigger if exists ordenes_sincronizar_tecnico on public.ordenes;
create trigger ordenes_sincronizar_tecnico
before insert or update of tecnico, tecnico_id on public.ordenes
for each row execute function public.sincronizar_tecnico_orden();

commit;

notify pgrst, 'reload schema';
