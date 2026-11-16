insert into public.content_items
  (id, content_type, title, summary, body, category, status, content_date)
values
  ('00000000-0000-4000-8000-000000000001', 'news', 'Ukázková zpráva pro občany', 'Tento smyšlený text slouží pouze k otestování publikování.', 'Demonstrační obsah bez skutečných údajů.', 'Informace z obce', 'published', current_date),
  ('00000000-0000-4000-8000-000000000002', 'events', 'Ukázkové setkání v obci', 'Zkušební položka kalendáře.', 'Tato ukázková událost nemá skutečné datum ani místo konání.', 'Obec', 'published', current_date + 7),
  ('00000000-0000-4000-8000-000000000003', 'board', 'Demonstrační záznam úřední desky', 'Smyšlený záznam bez přiloženého úředního dokumentu.', 'Pouze testovací data, nejde o skutečný dokument.', 'Oznámení', 'draft', current_date)
on conflict (id) do nothing;
