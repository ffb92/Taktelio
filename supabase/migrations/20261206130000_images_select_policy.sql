-- Nachtrag zu 20261206120000_images.sql: Leserecht im Bild-Bucket.
--
-- Beim ersten Upload mit x-upsert=true sucht Storage die vorhandene Zeile in
-- storage.objects. Dafür braucht der aufrufende Nutzer ein SELECT-Recht; ohne
-- dieses Recht antwortet Storage mit 400, obwohl der Bucket öffentlich ist.
-- Die Dateien sind ohnehin über die öffentliche URL lesbar, das Leserecht
-- erweitert also nichts Sichtbares.
--
-- Eigene Migration, weil 20261206120000 auf Produktion bereits angewendet ist
-- und dort nicht erneut läuft.

do $$
begin
 -- to_regclass prüft auch das Schema; fehlt es, wird nichts angelegt.
 if to_regclass('storage.objects') is null then return; end if;

 drop policy if exists avatars_select on storage.objects;
 create policy avatars_select on storage.objects for select to authenticated
 using(bucket_id='avatars');
end $$;
