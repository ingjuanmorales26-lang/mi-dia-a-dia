-- Ejecutar completo en Supabase > SQL Editor.

-- ===== TABLAS =====
create table ingresos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid default auth.uid() references auth.users(id) on delete cascade,
  fecha date not null,
  concepto text,
  monto numeric not null,
  created_at timestamptz default now()
);

create table gastos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid default auth.uid() references auth.users(id) on delete cascade,
  fecha date not null,
  categoria text,
  concepto text,
  monto numeric not null,
  created_at timestamptz default now()
);

-- tipo: 'deuda' (recordatorios) o 'tarjeta' (tarjetas de crédito)
create table deudas (
  id uuid primary key default gen_random_uuid(),
  user_id uuid default auth.uid() references auth.users(id) on delete cascade,
  tipo text not null default 'deuda' check (tipo in ('deuda','tarjeta')),
  nombre text not null,
  saldo numeric,
  tasa numeric,
  cuota numeric,
  fecha_pago date,
  estado text not null default 'pendiente',
  created_at timestamptz default now()
);

create table indrive (
  id uuid primary key default gen_random_uuid(),
  user_id uuid default auth.uid() references auth.users(id) on delete cascade,
  fecha date not null,
  ingresos numeric default 0,
  gastos numeric default 0,
  km numeric default 0,
  rendimiento numeric default 31,      -- km por galón
  precio_galon numeric default 15000,  -- COP por galón
  galones numeric default 0,
  costo_combustible numeric default 0,
  created_at timestamptz default now()
);

create table becas (
  id uuid primary key default gen_random_uuid(),
  user_id uuid default auth.uid() references auth.users(id) on delete cascade,
  nombre text not null,
  entidad text,
  fecha_limite date,
  estado text not null default 'Por inscribirse',
  notas text,
  created_at timestamptz default now()
);

create table academico (
  id uuid primary key default gen_random_uuid(),
  user_id uuid default auth.uid() references auth.users(id) on delete cascade,
  tipo text not null default 'Paper',
  titulo text not null,
  estado text not null default 'Borrador',
  fecha_envio date,
  notas text,
  archivo_path text,
  created_at timestamptz default now()
);

-- ===== SEGURIDAD (RLS): cada usuario solo ve sus datos =====
do $$
declare t text;
begin
  foreach t in array array['ingresos','gastos','deudas','indrive','becas','academico'] loop
    execute format('alter table %I enable row level security', t);
    execute format('create policy "propio" on %I for all using (auth.uid() = user_id) with check (auth.uid() = user_id)', t);
  end loop;
end $$;

-- ===== ALMACENAMIENTO DE DOCUMENTOS (bucket privado) =====
insert into storage.buckets (id, name, public) values ('documentos', 'documentos', false)
on conflict (id) do nothing;

create policy "docs propios" on storage.objects for all to authenticated
using (bucket_id = 'documentos' and (storage.foldername(name))[1] = auth.uid()::text)
with check (bucket_id = 'documentos' and (storage.foldername(name))[1] = auth.uid()::text);
