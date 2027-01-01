-- Monatskontingent fuer die Pilotphase (Entscheidung 01.01.2027): 100 Generierungen je Verein.
alter table public.workspace_entitlements alter column monthly_generations set default 100;
update public.workspace_entitlements set monthly_generations = 100 where monthly_generations < 100;
