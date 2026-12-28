# bonistech-orca

Privāts Orca v1.4.324 izmēģinājums Railway ar Claude Code un Codex CLI. Šis serviss pats nesāk izstrādi un nepieslēdzas hscode. Pārlūka piekļuve pēc noklusējuma ir izslēgta. Komandas izpilda Railway konteinerā. Datoram nav jāpaliek ieslēgtam.

## Orca Mobile

Railway SSH terminālī izpildi `pilot mobile` un telefonā izvēlies **Scan code**. Izmanto jauno QR kodu. Pārlūkam joprojām izmanto `pilot pair` un HTTP Basic paroli. Parastā WebSocket adrese neder mobilajam klientam.

Mobilais WebSocket izmanto atsevišķu adresi ar nejaušu piekļuves atslēgu, pēc tam Orca pārbauda ierīces akreditācijas datus. Atslēga nedod piekļuvi tīmekļa lapai. Saglabā QR kodu, pilno adresi un starpniekserveru žurnālus privātus. Vārteja nepārsūta šo atslēgu uz Orca. Lai atsauktu ierīci, noņem to Orca iestatījumos. Ja noplūdusi vārtejas atslēga, pārvieto profila failu `gateway-mobile.key` ārpus profila, restartē servisu un atkārtoti savieno telefonus. Vārtejas atslēgas maiņa pati par sevi neatsauc Orca ierīces.

Integrācijas pārbaude izolētā vidē ar Node 24 un brīviem portiem 6768 un 6769 izmanto `node --test test-gateway.cjs`.

## Izvietošana

1. Railway panelī izvēlies New Project → Deploy from GitHub Repo → JurgisGA/bonistech-orca. Ja repozitorija nav sarakstā, piešķir Railway GitHub lietotnei piekļuvi tikai šim repozitorijam.
2. Projektā pievieno Volume (Ctrl/Cmd + K → Volume), izvēlies Orca servisu un norādi precīzu ceļu `/data`. Pirmā palaišana bez diska apzināti apstāsies. Pēc diska pievienošanas piemēro izmaiņas un izvieto atkārtoti.
3. Atstāj vienu repliku. Izslēdz Serverless miega režīmu. Ja pieejami resursu limiti, sāc ar 2 vCPU un 4 GB RAM. Domēnam factory.bonistech.com iestati portu 6768. Railway Variables pievieno ORCA_WEB_PASSWORD (ieteicamas 32 nejaušas ASCII rakstzīmes bez atstarpēm). Lietotājvārds ir admin. Lieto tikai HTTPS. Kad Orca prasa ierīces pievienošanu, Railway konsolē palaid `pilot pair` un privāti ievadi iegūto saiti klientā. Nav nepieciešams PORT, publisks healthcheck, Start Command vai API atslēgas. Nemaini kopējo workspace tēriņu limitu.
4. Deploy Logs meklē `Orca runtime reachable on port 6769`. Attēls izmanto pastāvīgu profilu `/data/home/.config/orca-pilot-v2`. Pārlūks jāsavieno no jauna. Vecais profils paliek diskā. Izvēloties `PILOT_PROFILE=orca`, var atgriezties pie vecā profila, ja tas vairs nav bloķēts. Kods 3 nozīmē, ka profils ir aizņemts vai Orca nevar pārliecināties, ka iepriekšējais process ir beidzies. Slēdzeni automātiski nedzēšam.
5. Lieto Railway CLI, lai atvērtu SSH sesiju. Izpildi `railway login`, tad `railway link` tukšā mapē, izvēlies šo projektu un servisu, tad `railway ssh`. Lokāls serveris nav vajadzīgs.
6. Konteinerā izpildi `pilot check`. Kļūdas gadījumā atver `pilot shell` un privāti apskati `tail -n 40 ~/last-server-log`. Šajā žurnālā var būt slepena savienošanas saite. Nesūti to čatā un nekopē GitHub.
7. Ja abas pārbaudes veiksmīgas, izpildi `pilot shell` un tālāk pa vienai komandai kā lietotājs node.

```bash
orca-ide skills install --skill orca-cli --skill orchestration
orca-ide account add --agent claude
orca-ide account add --agent codex
orca-ide account list
```

Pieslēdz kontus tikai pakalpojumu sniedzēju autentifikācijas lapās. Ja piedāvā vienīgi maksas API vai lokālu callback, ko nevari pabeigt, apstājies. Kontu reģistrācija vēl neapstiprina abonementa norēķinus. SSH piekļuve šim servisam dod piekļuvi arī kontu datiem.

## Pārbaudes pēc palaišanas

- No `pilot shell` izpildi `date -u > ~/restart-test`. Pārstartē servisu, pieslēdzies vēlreiz un no `pilot shell` pārbaudi `cat ~/restart-test` un `orca-ide account list`.
- Atsevišķā izmēģinājuma repozitorijā pārbaudi divus secīgus uzdevumus, darbinieka avāriju, atkārtotu piešķiršanu un dublikātu novēršanu. Šī konfigurācija vēl neievieš automātisku darbu atlasi no GitHub un nepārbauda produkciju.
- Ja izmēģinājumu pārtrauc, atsauc piešķirtās kontu piekļuves un izdzēs tikai izmēģinājuma servisu un tā disku.

## Tehniskās robežas

Orca klausās tikai 127.0.0.1:6769. Ārējais ports 6768 apkalpo tīmekļa klientu un autentificētus WebSocket savienojumus. Žurnāls ir privāts un īslaicīgs. Railway atkārto neveiksmīgu palaišanu līdz trim reizēm. Orca arhīva kontrolsummu salīdzina ar tās pašas versijas publicēto sarakstu. Claude un Codex CLI versijas nosaka npm būvēšanas laikā. Mainot versijas, atkārto pārbaudes.

[Orca serveris](https://orca.dev/docs/remote-servers) · [Orķestrēšana](https://orca.dev/docs/cli/orchestration) · [Railway SSH](https://docs.railway.com/cli/ssh) · [Railway diski](https://docs.railway.com/guides/volumes)

## Divi Claude konti vienā Orca serverī

Linux x64 versijā 1.4.324 būvēšanas laikā pielāgojam Orca čatu palaišanu. Pārbaudām oriģinālos failus, pēc izmaiņām pārrēķinām palaidēja kontrolsummas un Orca artefakta versiju. Mainot Orca versiju, jāpārskata palaišanas kods un testi.

- Pirmoreiz palaižot BT1 vai BT2 Home Chat, vajag tieši divus atšķirīgus, autorizētus Claude abonementa kontus. BT1 saņem agrāk pievienoto, BT2 vēlāk pievienoto. Botu nosaukumiem jāatbilst mapēm bt1 un bt2.
- Saistījums glabājas profila failā `pilot-claude-bindings.json` tikai kā kontu ID. Ja kāds konts vairs nav pieejams, palaišana tiek bloķēta. Kopējā aktīvā konta maiņa saistījumu nemaina.
- Sāc jaunu čatu katram botam. Iepriekšējā konta vēsturi nepārnes. Railway konsolē `pilot accounts` rāda saglabātos saistījumus un kontu sarakstu. Katrā čatā pārbaudi `claude auth status`, pieprasot tikai e-pasta adresi.
- BT1 un BT2 Claude čati un Orca pārvaldītie Claude darbinieki izmanto sava bota kontu. Darbinieka sesijas saite ar botu glabājas pilot-worker-owners mapē. Kopīga darba mape nemaina konta izvēli. Esoša termināļa pārņemšana un atkāpšanās uz termināli šiem darbiniekiem ir bloķēta. Manuāli palaistas komandas un grupu čati var izmantot kopējo kontu. Vecai sesijai ar cita konta vēsturi sāc jaunu darbinieku. Abiem botiem ir viens OS lietotājs, tāpēc failu piekļuve nav izolēta.
