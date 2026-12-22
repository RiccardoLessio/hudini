# Hudini

**Il piccolo mago nel tuo terminale di Claude Code.**

[English](../README.md) · [Français](README.fr.md) · [Español](README.es.md) · **Italiano**

Una barra di stato per [Claude Code](https://code.claude.com/docs) che mostra a colpo d'occhio contesto, uso settimanale e attività, con una piccola mascotte animata che mima quello che Claude sta facendo. Nessuna dipendenza, nessun accesso alla rete, quattro lingue.

![Hudini](img/panel-it.png)

> Progetto non ufficiale della community, non affiliato ad Anthropic né approvato da Anthropic. Claude è un marchio di Anthropic.

## La mascotte

La mascotte cambia posa da sola, secondo lo strumento che Claude sta usando in quel momento.

| | | | |
| :---: | :---: | :---: | :---: |
| <img src="img/pose-idle.gif" width="96" alt="idle"><br>**Libera.** Aspetta il tuo prossimo messaggio e segue il mouse con gli occhi | <img src="img/pose-think.gif" width="96" alt="think"><br>**Pensa.** Claude ragiona, nessuno strumento in corso | <img src="img/pose-write.gif" width="96" alt="write"><br>**Scrive** un file | <img src="img/pose-read.gif" width="96" alt="read"><br>**Legge** file, cerca nel codice, carica una skill |
| <img src="img/pose-command.gif" width="96" alt="command"><br>**Esegue un comando** nella shell | <img src="img/pose-search.gif" width="96" alt="search"><br>**Cerca sul web** o scarica una pagina | <img src="img/pose-browser.gif" width="96" alt="browser"><br>**Usa un browser** (Playwright, Chrome, Puppeteer...) | <img src="img/pose-server.gif" width="96" alt="server"><br>**Lavora su un server** (ssh, scp, rsync) |
| <img src="img/pose-test.gif" width="96" alt="test"><br>**Fa prove** (pytest, npm test, tsc...) | <img src="img/pose-github.gif" width="96" alt="github"><br>**Git e GitHub** (commit, push, pull, gh) | <img src="img/pose-mail.gif" width="96" alt="mail"><br>**Mail e messaggi** (Gmail, Slack, Telegram...) | <img src="img/pose-data.gif" width="96" alt="data"><br>**Interroga un database** |
| <img src="img/pose-calendar.gif" width="96" alt="calendar"><br>**Calendario** | <img src="img/pose-agents.gif" width="96" alt="agents"><br>**Dirige gli agenti** | <img src="img/pose-background.gif" width="96" alt="background"><br>**Lavori in background** intorno alla testa: ingranaggio = script, piccolo clone = agente, mappamondo = web | <img src="img/pose-background-done.gif" width="96" alt="background-done"><br>**Finisce un lavoro in background:** la sua icona scoppia |
| <img src="img/pose-waiting.gif" width="96" alt="waiting"><br>**Tocca a te:** Claude ti ha fatto una domanda | <img src="img/pose-error.gif" width="96" alt="error"><br>**Problemi:** tre errori di fila | <img src="img/pose-slow.gif" width="96" alt="slow"><br>**Azione lunga:** in corso da più di 60 secondi | <img src="img/pose-done.gif" width="96" alt="done"><br>**Finito:** Claude ha appena terminato |
| <img src="img/pose-sleep.gif" width="96" alt="sleep"><br>**Dorme:** ferma da più di 4 minuti | <img src="img/pose-context-60.gif" width="96" alt="context-60"><br>**Contesto dal 50%:** alone giallo | <img src="img/pose-context-78.gif" width="96" alt="context-78"><br>**Contesto dal 70%:** alone arancione, preoccupata | <img src="img/pose-context-95.gif" width="96" alt="context-95"><br>**Contesto dall'85%:** alone rosso, stordita. È il momento di `/compact` o di una chat nuova |

L'alone indica sempre quanto è pieno il contesto: verde, giallo, arancione, rosso. Diventa rosso anche dopo tre errori di fila, e lampeggia in bianco quando Claude aspetta te.

Dove la mascotte animata non è disponibile, al suo posto c'è una faccina di testo che cambia espressione con il contesto: `(^_^)` sotto il 25%, `(•_•)` sotto il 70%, `(°o°)` sotto l'85%, `(×_×)` oltre.

## Il pannello

| Zona | Cosa mostra |
| --- | --- |
| **Bordo superiore** | Modello, livello di effort, modalità veloce; a destra, da quanto è aperta la chat |
| **CONTESTO** | Token usati sulla finestra vera. La tacca sulla barra è il punto in cui Claude Code compatta da solo. Sotto: token liberi (o il punto di compattazione) e quanto dura ancora la cache |
| **SETTIMANA** | Uso settimanale del piano e ora del reset. Rosa = questa chat, ciano = le altre chat di questo computer, il resto = altri dispositivi. La tacca è la stima a fine settimana al ritmo attuale |
| **Attività** | Cartella e branch git, stima a fine settimana, altre chat aperte, strumenti e agenti usati, righe aggiunte e tolte, skill usate |
| **Bordo inferiore** | Un avviso quando un limite è vicino, la finestra di 5 ore (se il tuo piano ce l'ha), il tuo piano |

Sotto le 88 colonne o le 28 righe il pannello diventa poche righe semplici.

Le quote "chat" e "mio PC" sono **stime**. Claude Code fornisce solo la percentuale totale; la HUD la divide pesando i token dei registri locali. I pesi iniziali vengono da una misura non ufficiale di [Atlas ADE](https://atlas-ade.dev/docs/plan-usage-burn-data/) (MIT), poi la HUD si tara sul tuo contatore. Finché non ha osservato 5 punti di salita, i valori sui piani diversi da Ultra sono dei massimi.

## Installazione

Servono Claude Code con un abbonamento (senza, la parte settimanale resta vuota) e [Node.js](https://nodejs.org) 20 o successivo.

```
git clone <indirizzo del repository> hudini
cd hudini
node install.mjs --lang it
```

Poi apri una nuova chat di Claude Code. L'installer copia i file in `~/.claude/hud`, compila la mascotte dai sorgenti con il compilatore già incluso in Windows, fa una copia di `settings.json` e aggiunge la barra di stato. Se ne hai già una si ferma senza cambiare nulla, a meno di aggiungere `--force`.

| Opzione | Effetto |
| --- | --- |
| `--lang en\|fr\|es\|it` | Lingua. Se manca, quella del sistema |
| `--show-name` | Mostra il tuo nome accanto al piano (spento di base, così gli screenshot restano anonimi) |
| `--no-mascot` | Solo la faccina di testo |
| `--force` | Sostituisce una barra di stato esistente |

Per cambiare lingua o nascondere il nome in seguito, modifica `lang` e `showName` in `~/.claude/hud/config.json`. Per disinstallare, togli `statusLine` da `~/.claude/settings.json` e cancella `~/.claude/hud`.

## Compatibilità

| Sistema | Pannello | Mascotte |
| --- | --- | --- |
| Windows, console classica (conhost) | sì | animata |
| Windows Terminal, VS Code | sì | faccina di testo |
| macOS, Linux | dovrebbe funzionare, non ancora provato | faccina di testo |

La mascotte è una finestra trasparente appoggiata sulla console classica, che i terminali più recenti non espongono. Per vederla apri la console classica con `conhost.exe powershell` e avvia `claude` da lì.

## Privacy

- Niente esce dal tuo computer: il codice non fa richieste di rete.
- Legge file locali di Claude Code: registri delle chat, sessioni aperte e `.claude.json`, da cui prende solo il nome del piano (e il tuo nome, se lo chiedi). Non apre mai il file delle credenziali.
- La mascotte legge il bordo sinistro del testo della console per trovare il suo posto, e la posizione del mouse per seguirlo con gli occhi. Non conserva né l'uno né l'altra.
- Scrive solo piccoli contatori nella cartella `hudini` della cartella temporanea: id delle chat, numero di token, nomi delle skill, nome del piano e, solo con `--show-name`, il tuo nome. Mai il testo dei messaggi né i nomi dei progetti.
- Il pannello mostra il nome della cartella e il branch git: controllali prima di condividere uno screenshot.

## Come funziona

| File | Ruolo |
| --- | --- |
| `src/hudini.mjs` | Disegna il pannello; Claude Code lo lancia a ogni aggiornamento |
| `src/hudini-week.mjs` | Calcola le quote settimanali in background, al massimo una volta al minuto |
| `src/i18n.mjs` | Tutti i testi. Per aggiungere una lingua copia un blocco e traducilo |
| `src/mascot/` | La mascotte in C#: disegno, riconoscimento dell'attività, finestra trasparente |
| `tools/` | Demo con dati inventati e generatore delle immagini di questa pagina |

La HUD si appoggia a file interni di Claude Code che non sono un'interfaccia pubblica: un aggiornamento può romperne qualche parte. Provata con Claude Code 2.1.355 su Windows 10.

Per provarla senza installarla ed eseguire i test:

```
node tools/demo.mjs it
node --test test/hud.test.mjs
test\mascot-test.cmd
```

## Licenza

[MIT](../LICENSE). Contributi e nuove lingue sono benvenuti.
