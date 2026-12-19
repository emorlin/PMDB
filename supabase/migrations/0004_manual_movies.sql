-- Manuellt tillagda filmer: för filmer som inte finns på TMDB alls.
-- is_manual skiljer dem från CSV-importerade filmer som bara inte matchats än
-- (de får fortfarande en "Matcha mot TMDB"-uppmaning, manuella får det inte).
-- Övriga kolumner ersätter det TMDB annars ger live (poster, handling,
-- regissör, genre) och används bara när is_manual är satt.

alter table pmdb.movies add column if not exists is_manual boolean not null default false;
alter table pmdb.movies add column if not exists overview text;
alter table pmdb.movies add column if not exists poster_url text;
alter table pmdb.movies add column if not exists director text;
alter table pmdb.movies add column if not exists genre text;
