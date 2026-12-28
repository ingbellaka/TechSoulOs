-- TechSoul OS · Tablero de Taller.
-- Solo agrega columnas; no cambia el estado de ninguna orden.
begin;

alter table public.ordenes
  add column if not exists pieza_pendiente text,
  add column if not exists pieza_llega_el date,
  add column if not exists avisado_en timestamptz,
  add column if not exists etapa_desde timestamptz;

-- Solo órdenes abiertas: toma la fecha de su último cambio de estado.
update public.ordenes o set etapa_desde = coalesce(
  (select max(h.created_at) from public.orden_historial h
   where h.orden_id = o.id and h.estado_nuevo = o.estado
     and h.estado_anterior is distinct from h.estado_nuevo),
  o.fecha_ingreso)
where o.etapa_desde is null
  and o.estado not in ('Entregado', 'Cancelado', 'Devuelto sin reparación');

create or replace function public.marcar_etapa_orden()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  if tg_op = 'INSERT' or new.estado is distinct from old.estado then
    new.etapa_desde := now();
    if new.estado <> 'Listo' then new.avisado_en := null; end if;
  end if;
  return new;
end;
$$;
revoke all on function public.marcar_etapa_orden() from public, anon, authenticated;

drop trigger if exists ordenes_marcar_etapa on public.ordenes;
create trigger ordenes_marcar_etapa
before insert or update of estado on public.ordenes
for each row execute function public.marcar_etapa_orden();

-- Actualización en vivo. Cada quien recibe solo lo que sus permisos le dejan leer.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables
                     where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'ordenes') then
    alter publication supabase_realtime add table public.ordenes;
  end if;
end;
$$;

commit;

notify pgrst, 'reload schema';
