-- =====================================================================
-- EXC PANELİ — "Rift League" (Yarık Savaş Alanı Ligi) etkinlik türü
-- =====================================================================
-- Sezonluk bir lig. Bir sezon en fazla 8 OTURUMDAN oluşur:
--   Ön Elemeler 1-5 (Kum Fırtınası haritası, kayıtta seçilen saat dilimi)
--   Elemeler 1. Tur (İlk 64), 2. Tur (İlk 16), Zirve Çarpışması (final)
-- Panelde her oturum ayrı bir sütundur — bu yüzden "hafta" tablosunun
-- her satırı burada bir OTURUMDUR (league_weeks), diğer etkinlik
-- türlerinin ortak hafta/kayıt altyapısı (js/events.js) aynen kullanılır.
--
-- Oturum alanları:
--   season  — aynı sezonun oturumlarını gruplar (katılımcı listesi sezon
--             boyunca kilitli olduğu için listeye alma/çıkarma tüm sezona
--             uygulanır, bkz. js/events.js -> saveEntry).
--   stage   — 'pre' (ön eleme) / 'elim' (eleme 1-2. tur) / 'final'.
--   round   — aşama içindeki tur numarası.
--   status  — 'planned' (henüz oynanmadı) / 'played' (oynandı) /
--             'skipped' (elendiğimiz için oynanmayacak). Katılım
--             Yarışması'nda SADECE 'played' oturumlar sayılır.
--
-- Kayıt alanları:
--   in_roster — üye bu sezonun katılımcı listesinde mi (10-60 kişi).
--               Listede olmayanlar için oturum hesaba HİÇ girmez.
--   points    — oyun içi savaş puanı. 200.000 ve üzeri -> katıldı
--               (Katılım Yarışması'nda oturum başına 1 puan), altı ->
--               katılmadı (bkz. js/config.js -> LEAGUE_MIN_POINTS).
--
-- Güvenlik modeli stellar_weeks/stellar_records ile BİREBİR aynı: OKUMA
-- giriş yapan herkese (admin + "üye" rolü), YAZMA sadece admin'e açık.
--
-- ÖNEMLİ SIRA: Bu SQL, panel kodunun yeni sürümü yayına alınmadan ÖNCE
-- çalıştırılmalı (yeni kod league_weeks/league_records'u okur).
-- Supabase SQL Editor'de bir kere çalıştırmanız yeterli.
-- =====================================================================

create table if not exists league_weeks (
  id          uuid primary key default gen_random_uuid(),
  label       text not null,
  week_date   date,
  season      text,
  stage       text not null default 'pre' check (stage in ('pre','elim','final')),
  round       int not null default 1,
  status      text not null default 'planned' check (status in ('planned','played','skipped')),
  created_at  timestamptz not null default now()
);

create table if not exists league_records (
  id          uuid primary key default gen_random_uuid(),
  week_id     uuid not null references league_weeks(id) on delete cascade,
  member_id   uuid not null references members(id) on delete cascade,
  in_roster   boolean not null default true,
  points      bigint not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (week_id, member_id)
);

create index if not exists idx_league_records_week   on league_records (week_id);
create index if not exists idx_league_records_member on league_records (member_id);

drop trigger if exists trg_league_records_updated_at on league_records;
create trigger trg_league_records_updated_at
  before update on league_records
  for each row execute function set_updated_at();

do $$
declare
  t text;
begin
  for t in select unnest(array['league_weeks', 'league_records'])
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
  alter publication supabase_realtime add table league_weeks, league_records;
exception when duplicate_object then null;
end $$;

NOTIFY pgrst, 'reload schema';
