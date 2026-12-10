# Web obce Řetůvka – prototyp CMS

Jednoduchý návod pro pracovníky obce je v [uživatelské dokumentaci](./UZIVATELSKY_NAVOD.md).

Statický, responzivní web s oddělenou administrací. Obsah a přihlašování
zajišťuje Supabase. Bez Supabase konfigurace se administrace nepřihlásí a
veřejný web výslovně označí zástupný obsah.

## Spuštění lokálně

Vyžaduje Node.js LTS a npm.

1. Zkopírujte `.env.example` do `.env`.
2. Doplňte URL Supabase projektu a veřejný anon/publishable klíč.
3. V kořeni projektu spusťte:

   ```sh
   npm install
   npm run dev
   ```

4. Otevřete URL, kterou vypíše Vite (obvykle `http://localhost:5173/`).
   Kontakty jsou na `/kontakty.html` a administrace na `/admin.html`.
   Detail zveřejněné aktuality, události, dokumentu nebo alba používá společnou
   adresu ve tvaru `/detail.html?type=events&id=<UUID>`; typy jsou `news`,
   `events`, `board` a `gallery`. Informační stránka je dostupná na
   `/detail.html?type=pages&slug=<slug>`.

Kód používá pouze veřejný Supabase klíč. Nikdy do `.env`, klientského
JavaScriptu ani Cloudflare Pages nevkládejte `service_role` klíč.

## Založení Supabase projektu

1. Založte projekt v Supabase a poznamenejte si Project URL a veřejný
   anon/publishable key z Project Settings → API.
2. V SQL Editoru spusťte obsah
   `supabase/migrations/202611140001_initial_cms.sql`.
   Potom spusťte také novější migraci
   `supabase/migrations/202611160001_scheduled_publication.sql` a migraci
   `supabase/migrations/202612100001_contact_details.sql` a migraci
   `supabase/migrations/202612100002_deputy_mayor.sql`.
3. Spusťte `supabase/seed.sql` pro několik výhradně smyšlených ukázkových
   záznamů. Ukázkový dokument je koncept bez souboru.
4. Ověřte v Authentication → Providers, že Email je povolený. Veřejná
   registrace je vypnutá v `supabase/config.toml`; nastavení Auth v
   hostovaném projektu se při aplikaci SQL migrace samo nemění — vypněte
   sign-ups také v Supabase Dashboard → Authentication → Settings.
5. V Authentication → URL Configuration povolte lokální adresu
   `http://localhost:5173/**` a budoucí produkční doménu.
6. V Authentication → Users založte prvního uživatele přes **Add user**.
   Potom v SQL Editoru jednorázově nastavte správcovskou roli, nahrazením
   adresy svého nového účtu:

   ```sql
   update public.profiles
   set role = 'admin'
   where email = 'vas-ucet@example.cz';
   ```

7. Správce může pozvat další účty v Authentication → Users. Nový účet
   dostane výchozí roli Redaktor; správce ji může změnit v administraci.
   Role se ověřují také databázovými RLS pravidly.

Souborové úložiště `site-media` a jeho pravidla vytvoří migrace. Úložiště je
soukromé; veřejný web dostane časově omezený odkaz pouze k souborům, které
patří ke zveřejněnému obsahu.

## Cloudflare Pages

1. Nahrajte projekt do vlastního GitHub repozitáře a připojte jej v Cloudflare
   Pages.
2. Nastavte build command `npm run build` a output directory `dist`.
3. V nastavení projektu → Variables and Secrets přidejte
   `VITE_SUPABASE_URL` a `VITE_SUPABASE_ANON_KEY`. Tyto proměnné jsou veřejnou
   konfigurací klienta; bezpečnost zajišťují databázové RLS politiky.
4. Přidejte nasazenou doménu do povolených Supabase Auth redirect URLs.

## Rozsah a omezení prototypu

- Aktuality, události, dokumenty, alba a informační stránky mají společné
  formuláře, filtrování, náhled, archivaci, smazání a databázové ukládání.
- Zveřejněné informační stránky se zobrazují v sekci „Další informace“ a
  každá má sdílitelnou adresu odvozenou od svého slugu. Stránka `obec`
  současně doplňuje úvodní sekci o obci.
- Kontakty na obecní úřad, starostu a účetní, IČO, datovou schránku a oznámení
  lze upravovat správcem webu a veřejně se zobrazují na `/kontakty.html`.
  Zveřejněné aktuality,
  události, úřední deska, galerie a kontakty se načítají na veřejné stránce.
- Fotografie a PDF se nahrávají do soukromého úložiště; podporované jsou JPG,
  PNG, WebP, GIF a PDF do 10 MB na soubor.
- Změna role existujícího uživatele funguje pro správce. Pozvání účtů probíhá
  zatím ručně přes Supabase Dashboard.
- Stav „Naplánováno“ vyžaduje datum zveřejnění. Od tohoto dne se obsah
  automaticky zpřístupní při načtení veřejného webu; samostatný běžící
  plánovač není potřeba. Databáze stav vyhodnocuje v časovém pásmu
  Europe/Prague a RLS stejným pravidlem chrání obsah i soubory.
- Jde o vývojový prototyp: před produkcí je nutné prověřit zálohy, obnovu,
  přístupnost, provozní monitoring, správu účtů a zákonné požadavky na
  zveřejňování/archivaci úřední desky.
