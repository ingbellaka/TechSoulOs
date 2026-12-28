-- TechSoul OS · Conteo y pago de comisiones.
-- Solo agrega: no modifica órdenes ni movimientos existentes.
-- Regla: Emiliano gana 10% de (total - gastos de la orden) cuando el equipo se
-- entregó y quedó liquidado, solo en entregas desde el 28 de diciembre de 2026. Cada pago es una salida en movimientos_caja con
-- referencia_tipo = 'comision' y referencia_id = id de la orden.
begin;

-- Una orden no puede pagarse dos veces.
create unique index if not exists movimientos_caja_comision_unica
  on public.movimientos_caja(referencia_id)
  where tipo = 'Salida' and referencia_tipo = 'comision';

-- Uso interno. Mismas reglas que src/utils/comisiones.js.
create or replace function public.comisiones_ordenes()
returns table (
  orden_id bigint, folio text, equipo text, estado text, fecha timestamptz,
  total numeric, gastos numeric, comision numeric, ganada boolean,
  pagado numeric, fecha_pago timestamptz
)
language sql stable security definer set search_path = ''
as $$
  select o.id, o.folio::text, concat_ws(' ', nullif(e.marca, ''), nullif(e.modelo, '')),
         o.estado::text, coalesce(o.fecha_entrega, o.fecha_ingreso, o.created_at),
         coalesce(o.costo_total, 0), g.gastos,
         round(greatest(0, coalesce(o.costo_total, 0) - g.gastos) * 0.10, 2),
         o.estado = 'Entregado' and coalesce(o.anticipo, 0) >= coalesce(o.costo_total, 0),
         p.monto, p.fecha_movimiento
  from public.ordenes o
  left join public.equipos e on e.id = o.equipo_id
  cross join lateral (
    select coalesce(sum(m.monto), 0) as gastos from public.movimientos_caja m
    where m.tipo = 'Salida' and m.referencia_tipo = 'orden' and m.referencia_id::text = o.id::text
  ) g
  left join public.movimientos_caja p
    on p.tipo = 'Salida' and p.referencia_tipo = 'comision' and p.referencia_id::text = o.id::text
  where p.id is not null
     or (lower(substring(o.tecnico from '\S+')) = 'emiliano'
         and o.estado not in ('Cancelado', 'Devuelto sin reparación')
         and coalesce(o.fecha_entrega,
               case when o.estado = 'Entregado' then coalesce(o.fecha_ingreso, o.created_at) end,
               'infinity'::timestamptz) >= timestamptz '2026-12-28 00:00:00-07');
$$;
revoke all on function public.comisiones_ordenes() from public, anon, authenticated;

-- Administración ve todo; Emiliano ve lo suyo; los demás reciben una lista vacía.
-- Devuelve un solo jsonb para no quedar cortado por el límite de filas de la API.
create or replace function public.listar_comisiones()
returns jsonb
language sql stable security definer set search_path = ''
as $$
  select coalesce(jsonb_agg(to_jsonb(c) order by c.fecha desc, c.orden_id desc), '[]'::jsonb)
  from public.comisiones_ordenes() c
  where exists (
    select 1 from public.perfiles p
    where p.id = auth.uid() and p.activo
      and (p.rol::text = 'admin' or lower(substring(p.nombre from '\S+')) = 'emiliano')
  );
$$;
revoke all on function public.listar_comisiones() from public, anon;
grant execute on function public.listar_comisiones() to authenticated;

-- El importe lo calcula la base; la pantalla solo confirma el total que mostró.
create or replace function public.pagar_comisiones(
  p_ordenes bigint[], p_metodo text, p_total_esperado numeric
) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare v_cantidad integer; v_total numeric;
begin
  if not public.es_admin() then
    raise exception 'Solo administración puede pagar comisiones.';
  end if;
  if coalesce(p_metodo, '') not in ('Efectivo', 'Transferencia', 'Tarjeta', 'Mercado Pago', 'Otro') then
    raise exception 'Método de pago inválido.';
  end if;
  if coalesce(cardinality(p_ordenes), 0) = 0 then
    raise exception 'Elige al menos una comisión.';
  end if;

  perform 1 from public.ordenes where id = any(p_ordenes) order by id for update;

  select count(*), coalesce(sum(c.comision), 0) into v_cantidad, v_total
  from public.comisiones_ordenes() c
  where c.orden_id = any(p_ordenes) and c.ganada and c.pagado is null and c.comision > 0;
  if v_cantidad <> cardinality(p_ordenes) or v_total is distinct from p_total_esperado then
    raise exception 'Las comisiones cambiaron. Recarga antes de pagar.';
  end if;

  insert into public.movimientos_caja
    (tipo, concepto, monto, metodo_pago, referencia_tipo, referencia_id, usuario_id)
  select 'Salida', 'Comisión Emiliano · orden ' || o.folio, c.comision, p_metodo,
         'comision', o.id::text, auth.uid()
  from public.comisiones_ordenes() c
  join public.ordenes o on o.id = c.orden_id
  where c.orden_id = any(p_ordenes);

  return jsonb_build_object('cantidad', v_cantidad, 'total', v_total);
end;
$$;
revoke all on function public.pagar_comisiones(bigint[], text, numeric) from public, anon;
grant execute on function public.pagar_comisiones(bigint[], text, numeric) to authenticated;

commit;

notify pgrst, 'reload schema';
