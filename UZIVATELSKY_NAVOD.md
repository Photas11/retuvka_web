# Uživatelský návod k webu obce Řetůvka

Tento návod je určen pracovníkům obce, kteří upravují obsah webu, a správci,
který kontroluje jeho zveřejnění.

## Přihlášení do administrace

1. Otevřete adresu webu a přejděte na `/admin.html`.
2. Přihlaste se přiděleným e-mailem a heslem.
3. Účet zakládá správce webu. Veřejná registrace není povolena.
4. Po práci klikněte na ikonu účtu vpravo nahoře a potvrďte odhlášení.

Pokud se do administrace nedostanete nebo některou sekci nevidíte, obraťte se
na správce webu. Přístupová práva se řídí rolí účtu.

## Co najdete v administraci

- **Přehled** – souhrn obsahu a přihlášeného účtu.
- **Aktuality** – zprávy pro občany.
- **Události** – termíny, časy a místa akcí.
- **Úřední deska** – dokumenty včetně dat vyvěšení a sejmutí.
- **Fotogalerie** – alba a fotografie.
- **Stránky** – trvalejší informace o obci.
- **Kontakty a nastavení** – údaje úřadu, kontakty na starostu a účetní, IČO,
  datová schránka, důležité oznámení a správa rolí; tuto část může měnit pouze
  správce webu.

Veřejná kontaktní stránka je dostupná přes tlačítko **Kontakt** v horní
navigaci nebo na adrese `/kontakty.html`.

### Přístupové role

- **Správce webu** může spravovat veškerý obsah, kontakty a role.
- **Redaktor** může spravovat aktuality, události, galerie a stránky.
- **Správce úřední desky** může spravovat pouze dokumenty úřední desky.

## Přidání nebo úprava obsahu

1. V levém menu vyberte příslušnou sekci.
2. Klikněte na **Přidat…** nebo **Nový obsah**. Existující záznam upravíte
   tlačítkem **Upravit**.
3. Vyplňte údaje. Pole označená hvězdičkou jsou povinná; krátký úvod nebo
   podrobnější text lze podle typu obsahu vynechat.
4. Před uložením můžete použít **Náhled**. Tím se záznam ještě nezveřejní.
5. Zvolte stav a klikněte na **Uložit**.

### Význam stavů

- **Rozepsáno** – obsah není veřejně zobrazen.
- **Naplánováno** – zadejte také datum zveřejnění. Od tohoto dne se obsah
  zpřístupní při načtení webu; samostatný plánovač se nespouští.
- **Zveřejněno** – obsah je určen návštěvníkům webu.
- **Archivováno** – obsah se nezobrazuje jako aktuální. Lze jej obnovit; při
  obnovení se vrátí do stavu rozepsáno.

U úředních dokumentů zkontrolujte také datum vyvěšení a sejmutí. Nový dokument
musí mít přiložené jedno PDF. U již uloženého dokumentu lze ponechat stávající
PDF, pokud ho nenahrazujete.

### Zvláštnosti jednotlivých sekcí

- **Aktualita:** zvolte rubriku a datum; titulní obrázek je nepovinný.
- **Událost:** zkontrolujte datum, čas a místo konání.
- **Úřední deska:** zvolte typ dokumentu, vyplňte data vyvěšení a případného
  sejmutí a přiložte PDF.
- **Fotogalerie:** „Datum galerie“ je datum, které se k albu zobrazí na webu.
  Fotografie lze vybrat více najednou.
- **Stránka:** slug je část adresy stránky. Lze ho nechat prázdný – vytvoří se
  z názvu. Při zadání se automaticky odstraní diakritika a převede na malá
  písmena, například „Kronika Řetůvky“ na `kronika-retuvky`. Adresa musí být
  jedinečná.

Obrázky přijímají JPG, PNG, WebP a GIF; dokumenty úřední desky přijímají PDF.
Limit je 10 MB na soubor.

## Kontrola před zveřejněním

Před změnou stavu na **Zveřejněno** nebo **Naplánováno** zkontrolujte:

- správnost názvu, textu, pravopisu a data;
- u události také čas a místo;
- u úředního dokumentu správný soubor PDF, datum vyvěšení a sejmutí;
- u galerie, že fotografie patří ke správnému albu;
- že text ani přílohy neobsahují neveřejné nebo osobní údaje, které nemají být
  zveřejněny;
- že je zvolen správný stav a případné datum plánovaného zveřejnění.

Po uložení otevřete **Zobrazit veřejný web** a zkontrolujte výsledek také
v anonymním okně prohlížeče. Vyzkoušejte otevření detailu, případného PDF
nebo fotografií a zobrazení na mobilním telefonu. U úředních dokumentů ověřte,
že se po datu sejmutí přestaly zobrazovat.

**Smazání je trvalé.** Pokud chcete záznam jen stáhnout z aktuálního webu,
použijte akci **Archivovat**.