-- =====================================================================
-- EXC PANELİ — "Stellar Pursuit" etkinlik türü
-- =====================================================================
-- Puana dayalı, kayıt/başvuru OLMAYAN bir etkinlik. Haftada iki ayrı
-- oturumda (saat diliminde) oynanır; oyuncu birine ya da ikisine birden
-- katılabilir. Bu yüzden her kayıt iki ayrı puan tutar (points_1 /
-- points_2). Katılım Yarışması'nda bir hafta için en fazla 1 puan verir:
-- oturumlardan herhangi birinde puanı 0'dan büyükse katılmış sayılır
-- (bkz. js/engagement.js -> isStellarPoint).
--
-- Güvenlik modeli kodgvg_weeks/kodgvg_records ile BİREBİR aynı: OKUMA
-- giriş yapan herkese (admin + "üye" rolü), YAZMA sadece admin'e açık.
-- current_user_role() fonksiyonunun zaten var olması gerekir
-- (add_member_role.sql daha önce çalıştırılmış olmalı).
--
-- Ayrıca self_report_submissions.event_type kısıtına 'stellar' eklenir —
-- oyuncular Stellar Pursuit puanlarını Discord'dan / panelden kendileri
-- bildirebilsin diye.
--
-- ÖNEMLİ SIRA: Bu SQL, panel kodunun yeni sürümü yayına alınmadan ÖNCE
-- çalıştırılmalı (yeni kod stellar_weeks/stellar_records'u okur).
-- Supabase SQL Editor'de bir kere çalıştırmanız yeterli.
-- =====================================================================

create table if not exists stellar_weeks (
  id          uuid primary key default gen_random_uuid(),
  label       text not null,
  week_date   date,
  created_at  timestamptz not null default now()
);

create table if not exists stellar_records (
  id          uuid primary key default gen_random_uuid(),
  week_id     uuid not null references stellar_weeks(id) on delete cascade,
  member_id   uuid not null references members(id) on delete cascade,
  points_1    bigint not null default 0, -- 1. oturum puanı
  points_2    bigint not null default 0, -- 2. oturum puanı
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (week_id, member_id)
);

create index if not exists idx_stellar_records_week   on stellar_records (week_id);
create index if not exists idx_stellar_records_member on stellar_records (member_id);

drop trigger if exists trg_stellar_records_updated_at on stellar_records;
create trigger trg_stellar_records_updated_at
  before update on stellar_records
  for each row execute function set_updated_at();

do $$
declare
  t text;
begin
  for t in select unnest(array['stellar_weeks', 'stellar_records'])
  loop
    execute format('alter table %I enable row level security;', t);

    execute format('drop policy if exists %I on %I;', t || '_select_auth', t);
    execute format(
      'create policy %I on %I for select using (auth.role() = ''authenticated'');',
      t || '_select_auth', t
    );

    execute format('drop policy if exists %I on %I;', t || '_insert_auth', t);
    execute format(
      'create policy %I on %I for insert with check (auth.role() = ''authenticated'' and public.current_user_role() = ''admin'');',
      t || '_insert_auth', t
    );

    execute format('drop policy if exists %I on %I;', t || '_update_auth', t);
    execute format(
      'create policy %I on %I for update using (auth.role() = ''authenticated'' and public.current_user_role() = ''admin'') with check (auth.role() = ''authenticated'' and public.current_user_role() = ''admin'');',
      t || '_update_auth', t
    );

    execute format('drop policy if exists %I on %I;', t || '_delete_auth', t);
    execute format(
      'create policy %I on %I for delete using (auth.role() = ''authenticated'' and public.current_user_role() = ''admin'');',
      t || '_delete_auth', t
    );
  end loop;
end $$;

-- Realtime — anlık güncellemelerin diğer sekmeler gibi çalışması için.
do $$
begin
  alter publication supabase_realtime add table stellar_weeks, stellar_records;
exception when duplicate_object then null;
end $$;

-- Kendi kendine bildirim: event_type kısıtına 'stellar' eklenir. Kısıtın
-- adı otomatik üretildiği için (self_report_submissions_event_type_check)
-- adıyla değil, event_type'a dokunan check kısıtı aranarak kaldırılır.
do $$
declare
  c record;
begin
  for c in
    select conname from pg_constraint
    where conrelid = 'public.self_report_submissions'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) like '%event_type%'
  loop
    execute format('alter table self_report_submissions drop constraint %I;', c.conname);
  end loop;
end $$;

alter table self_report_submissions add constraint self_report_submissions_event_type_check
  check (event_type in ('svs','ss','kod','gvg','kodgvg','stellar'));

NOTIFY pgrst, 'reload schema';
