# Hudini

**Le petit magicien de votre terminal Claude Code.**

[English](../README.md) · **Français** · [Español](README.es.md) · [Italiano](README.it.md)

Une barre d'état pour [Claude Code](https://code.claude.com/docs) qui montre d'un coup d'œil le contexte, l'usage hebdomadaire et l'activité, avec une petite mascotte animée qui mime ce que fait Claude. Aucune dépendance, aucun accès au réseau, quatre langues.

![Hudini](img/panel-fr.png)

> Projet communautaire non officiel, sans lien avec Anthropic ni approbation de sa part. Claude est une marque d'Anthropic.

## La mascotte

La mascotte change de pose toute seule, selon l'outil que Claude utilise à cet instant.

| | | | |
| :---: | :---: | :---: | :---: |
| <img src="img/pose-idle.gif" width="96" alt="idle"><br>**Libre.** Attend votre prochain message et suit la souris des yeux | <img src="img/pose-think.gif" width="96" alt="think"><br>**Réfléchit.** Claude raisonne, aucun outil n'est en cours | <img src="img/pose-write.gif" width="96" alt="write"><br>**Écrit** un fichier | <img src="img/pose-read.gif" width="96" alt="read"><br>**Lit** des fichiers, cherche dans le code, charge une skill |
| <img src="img/pose-command.gif" width="96" alt="command"><br>**Exécute une commande** dans le shell | <img src="img/pose-search.gif" width="96" alt="search"><br>**Cherche sur le web** ou télécharge une page | <img src="img/pose-browser.gif" width="96" alt="browser"><br>**Utilise un navigateur** (Playwright, Chrome, Puppeteer...) | <img src="img/pose-server.gif" width="96" alt="server"><br>**Travaille sur un serveur** (ssh, scp, rsync) |
| <img src="img/pose-test.gif" width="96" alt="test"><br>**Teste** (pytest, npm test, tsc...) | <img src="img/pose-github.gif" width="96" alt="github"><br>**Git et GitHub** (commit, push, pull, gh) | <img src="img/pose-mail.gif" width="96" alt="mail"><br>**Mails et messages** (Gmail, Slack, Telegram...) | <img src="img/pose-data.gif" width="96" alt="data"><br>**Interroge une base de données** |
| <img src="img/pose-calendar.gif" width="96" alt="calendar"><br>**Calendrier** | <img src="img/pose-agents.gif" width="96" alt="agents"><br>**Dirige des agents** | <img src="img/pose-background.gif" width="96" alt="background"><br>**Tâches en arrière-plan** autour de sa tête : engrenage = script, petit clone = agent, globe = web | <img src="img/pose-background-done.gif" width="96" alt="background-done"><br>**Une tâche en arrière-plan se termine :** son icône éclate |
| <img src="img/pose-waiting.gif" width="96" alt="waiting"><br>**À vous de jouer :** Claude vous a posé une question | <img src="img/pose-error.gif" width="96" alt="error"><br>**Problème :** trois erreurs de suite | <img src="img/pose-slow.gif" width="96" alt="slow"><br>**Action longue :** en cours depuis plus de 60 secondes | <img src="img/pose-done.gif" width="96" alt="done"><br>**Terminé :** Claude vient de finir |
| <img src="img/pose-sleep.gif" width="96" alt="sleep"><br>**Dort :** inactif depuis plus de 4 minutes | <img src="img/pose-context-60.gif" width="96" alt="context-60"><br>**Contexte dès 50 % :** halo jaune | <img src="img/pose-context-78.gif" width="96" alt="context-78"><br>**Contexte dès 70 % :** halo orange, inquiète | <img src="img/pose-context-95.gif" width="96" alt="context-95"><br>**Contexte dès 85 % :** halo rouge, étourdie. C'est le moment de `/compact` ou d'une nouvelle conversation |

Le halo indique toujours le remplissage du contexte : vert, jaune, orange, rouge. Il devient aussi rouge après trois erreurs de suite, et clignote en blanc quand Claude vous attend.

Là où la mascotte animée n'est pas disponible, un visage en caractères la remplace et change d'expression avec le contexte : `(^_^)` sous 25 %, `(•_•)` sous 70 %, `(°o°)` sous 85 %, `(×_×)` au-delà.

## Le panneau

| Zone | Contenu |
| --- | --- |
| **Bord supérieur** | Modèle, niveau d'effort, mode rapide ; à droite, la durée de la conversation |
| **CONTEXTE** | Tokens utilisés sur la fenêtre réelle. Le repère sur la barre est le point où Claude Code compacte de lui-même. Dessous : tokens libres (ou seuil de compactage) et durée restante du cache |
| **SEMAINE** | Usage hebdomadaire du forfait et heure de remise à zéro. Rose = cette conversation, cyan = les autres conversations de cet ordinateur, le reste = autres appareils. Le repère est l'estimation de fin de semaine au rythme actuel |
| **Activité** | Dossier et branche git, estimation de fin de semaine, outils et agents utilisés, skills utilisées, lignes ajoutées et supprimées (les derniers éléments disparaissent si la place manque) |
| **CPU et RAM** | La barre entière est l'ordinateur ; son extrémité rouge est cette conversation, avec tous les programmes qu'elle a lancés. C'est la mascotte qui mesure : sans elle, seuls les totaux s'affichent (rien sous macOS) |
| **Sous la mascotte** | Autres conversations ouvertes : ☼ au travail, ■ inactives |
| **Bord inférieur** | Un avertissement quand une limite approche, la fenêtre de 5 heures (si votre forfait en a une), votre forfait |

En dessous de 88 colonnes ou 28 lignes, le panneau devient quelques lignes simples.

Les parts « chat » et « ce PC » sont des **estimations**. Claude Code ne fournit que le pourcentage total ; le HUD le répartit en pondérant les tokens de vos transcriptions locales. Les poids de départ viennent d'une mesure non officielle d'[Atlas ADE](https://atlas-ade.dev/docs/plan-usage-burn-data/) (MIT), puis le HUD s'étalonne sur votre propre compteur. Tant qu'il n'a pas observé 5 points de hausse, les chiffres des forfaits autres qu'Ultra sont des maximums.

## Passation

Quand le forfait est presque épuisé, Hudini peut empaqueter le projet pour qu'une autre session de Claude Code, sur un autre ordinateur ou avec une autre personne, puisse continuer.

À **97 % de la semaine** ou **90 % des 5 heures**, une fenêtre s'ouvre et pose la question. **Rien n'est enregistré sans votre accord**, et elle ne demande qu'une fois par conversation et par période.

| Choix | Ce qui se passe | Tokens |
| --- | --- | --- |
| **Enregistrer seulement** | Un script enregistre tout | aucun, donc cela marche aussi à 100 % |
| **Enregistrer avec résumé** | De même, puis un court résumé écrit par Haiku, une fois les fichiers en sécurité | quelques milliers |
| **Pas maintenant** | Rien. Vous pouvez toujours taper `/handoff` | aucun |

`/handoff` fait la même chose à tout moment : le script enregistre, puis Claude ajoute lui-même le résumé, en une seule étape. Claude ne peut pas la lancer de sa propre initiative.

Le paquet va dans `Documents/Claude-Handoff/<date>_<projet>_<conversation>/` :

| Fichier | Contenu |
| --- | --- |
| `HANDOFF.md` | À lire en premier : comment reprendre, demandes, dernières réponses, liste des fichiers, état de Git, skills et serveurs MCP nécessaires |
| `SUMMARY.md` | Objectif, fait, à faire, prochaine étape (si vous l'avez demandé) |
| `CONVERSATION.md` | Toute la conversation, sans la sortie des outils |
| `files/`, `other-files/` | Fichiers modifiés ou consultés, dans et hors du dossier du projet. Tout le projet s'il n'a pas de dépôt Git distant ou s'il a des commits non envoyés |
| `changes.patch` | Modifications Git non validées |

De l'autre côté, Hudini n'est pas nécessaire : ouvrez Claude Code dans ce dossier et écrivez « Lis HANDOFF.md et continue ».

Limites : 20 Mo par fichier, 200 Mo et 500 fichiers en tout. Les fichiers qui ressemblent à des mots de passe ou à des clés sont exclus, et les clés reconnues sont retirées des textes, mais **le contrôle n'est pas infaillible : relisez le paquet avant de le partager**. Si votre dossier Documents est synchronisé (OneDrive, iCloud), le paquet l'est aussi.

Pour changer les seuils, réglez `handoffWeek` et `handoffFive` dans `~/.claude/hud/config.json` ; `"handoff": false` désactive la question. La fenêtre utilise PowerShell sous Windows, `osascript` sous macOS et `zenity` sous Linux (macOS et Linux pas encore testés).

## Installation

Il faut Claude Code connecté avec un abonnement (sinon la partie hebdomadaire reste vide) et [Node.js](https://nodejs.org) 20 ou plus récent.

```
git clone <adresse du dépôt> hudini
cd hudini
node install.mjs --lang fr
```

Ouvrez ensuite une nouvelle conversation Claude Code. L'installateur copie les fichiers dans `~/.claude/hud`, compile la mascotte depuis les sources avec le compilateur inclus dans Windows, sauvegarde `settings.json` et ajoute la barre d'état. Si vous en avez déjà une, il s'arrête sans rien changer, sauf avec `--force`.

| Option | Effet |
| --- | --- |
| `--lang en\|fr\|es\|it` | Langue. Par défaut, celle du système |
| `--show-name` | Affiche votre prénom à côté du forfait (désactivé par défaut, pour des captures anonymes) |
| `--no-mascot` | Visage en caractères uniquement |
| `--no-handoff` | Ni question aux limites, ni skill `/handoff`; `--handoff` les réactive |
| `--force` | Remplace une barre d'état existante |

Pour changer de langue ou masquer votre prénom ensuite, modifiez `lang` et `showName` dans `~/.claude/hud/config.json`. Pour désinstaller, retirez `statusLine` de `~/.claude/settings.json` et supprimez `~/.claude/hud` et `~/.claude/skills/handoff`.

## Compatibilité

| Système | Panneau | Mascotte |
| --- | --- | --- |
| Windows, console classique (conhost) | oui | animée |
| Windows Terminal, VS Code | oui | visage en caractères |
| macOS, Linux | devrait fonctionner, pas encore testé | visage en caractères |

La mascotte est une fenêtre transparente posée sur la console classique, que les terminaux récents n'exposent pas. Pour la voir, ouvrez la console classique avec `conhost.exe powershell` et lancez-y `claude`.

## Confidentialité

- Rien ne sort de votre ordinateur : le code ne fait aucune requête réseau.
- Il lit des fichiers locaux de Claude Code : transcriptions, sessions ouvertes et `.claude.json`, dont il ne retient que le nom du forfait (et votre prénom, si vous le demandez). Il n'ouvre jamais le fichier des identifiants.
- La mascotte lit le bord gauche du texte de la console pour trouver sa place, et la position de la souris pour la suivre des yeux. Elle ne conserve ni l'un ni l'autre.
- Il n'écrit que de petits compteurs dans le dossier `hudini` du dossier temporaire : identifiants de conversation, nombres de tokens, noms de skills, nom du forfait et, uniquement avec `--show-name`, votre prénom. Jamais le texte des messages ni les noms de projets.
- Uniquement si vous acceptez la passation, ou tapez `/handoff`, il écrit la conversation et les fichiers du projet dans votre dossier Documents. Le résumé facultatif passe par Claude Code lui-même, comme tout autre message.
- Le panneau affiche le nom du dossier et la branche git : vérifiez-les avant de partager une capture.

## Fonctionnement

| Fichier | Rôle |
| --- | --- |
| `src/hudini.mjs` | Dessine le panneau ; Claude Code le lance à chaque mise à jour |
| `src/hudini-week.mjs` | Calcule les parts hebdomadaires en arrière-plan, au plus une fois par minute |
| `src/i18n.mjs` | Tous les textes. Pour ajouter une langue, copiez un bloc et traduisez-le |
| `src/hudini-handoff.mjs`, `src/ask.ps1`, `src/skill/` | La passation : script, fenêtre de question, skill `/handoff` |
| `src/mascot/` | La mascotte en C# : dessin, détection de l'activité, fenêtre transparente |
| `tools/` | Démo avec des données inventées et générateur des images de cette page |

Le HUD s'appuie sur des fichiers internes de Claude Code qui ne sont pas une interface publique : une mise à jour peut en casser une partie. Testé avec Claude Code 2.1.355 sous Windows 10.

Pour l'essayer sans l'installer, et lancer les tests :

```
node tools/demo.mjs fr
node --test test/hud.test.mjs test/handoff.test.mjs
test\mascot-test.cmd
```

## Licence

[MIT](../LICENSE). Contributions et nouvelles langues bienvenues.
