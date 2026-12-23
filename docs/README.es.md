# Hudini

**El pequeño mago de tu terminal de Claude Code.**

[English](../README.md) · [Français](README.fr.md) · **Español** · [Italiano](README.it.md)

Una barra de estado para [Claude Code](https://code.claude.com/docs) que muestra de un vistazo el contexto, el uso semanal y la actividad, con una pequeña mascota animada que representa lo que hace Claude. Sin dependencias, sin acceso a la red, en cuatro idiomas.

![Hudini](img/panel-es.png)

> Proyecto comunitario no oficial, sin relación con Anthropic ni respaldo suyo. Claude es una marca de Anthropic.

## La mascota

La mascota cambia de pose sola, según la herramienta que Claude usa en ese momento.

| | | | |
| :---: | :---: | :---: | :---: |
| <img src="img/pose-idle.gif" width="96" alt="idle"><br>**Libre.** Espera tu próximo mensaje y sigue el ratón con la mirada | <img src="img/pose-think.gif" width="96" alt="think"><br>**Piensa.** Claude razona, no hay ninguna herramienta en marcha | <img src="img/pose-write.gif" width="96" alt="write"><br>**Escribe** un archivo | <img src="img/pose-read.gif" width="96" alt="read"><br>**Lee** archivos, busca en el código, carga una skill |
| <img src="img/pose-command.gif" width="96" alt="command"><br>**Ejecuta un comando** en la shell | <img src="img/pose-search.gif" width="96" alt="search"><br>**Busca en la web** o descarga una página | <img src="img/pose-browser.gif" width="96" alt="browser"><br>**Usa un navegador** (Playwright, Chrome, Puppeteer...) | <img src="img/pose-server.gif" width="96" alt="server"><br>**Trabaja en un servidor** (ssh, scp, rsync) |
| <img src="img/pose-test.gif" width="96" alt="test"><br>**Hace pruebas** (pytest, npm test, tsc...) | <img src="img/pose-github.gif" width="96" alt="github"><br>**Git y GitHub** (commit, push, pull, gh) | <img src="img/pose-mail.gif" width="96" alt="mail"><br>**Correo y mensajes** (Gmail, Slack, Telegram...) | <img src="img/pose-data.gif" width="96" alt="data"><br>**Consulta una base de datos** |
| <img src="img/pose-calendar.gif" width="96" alt="calendar"><br>**Calendario** | <img src="img/pose-agents.gif" width="96" alt="agents"><br>**Dirige agentes** | <img src="img/pose-background.gif" width="96" alt="background"><br>**Tareas en segundo plano** alrededor de su cabeza: engranaje = script, clon pequeño = agente, globo = web | <img src="img/pose-background-done.gif" width="96" alt="background-done"><br>**Termina una tarea en segundo plano:** su icono estalla |
| <img src="img/pose-waiting.gif" width="96" alt="waiting"><br>**Te toca a ti:** Claude te ha hecho una pregunta | <img src="img/pose-error.gif" width="96" alt="error"><br>**Problemas:** tres errores seguidos | <img src="img/pose-slow.gif" width="96" alt="slow"><br>**Acción lenta:** lleva más de 60 segundos | <img src="img/pose-done.gif" width="96" alt="done"><br>**Terminado:** Claude acaba de terminar |
| <img src="img/pose-sleep.gif" width="96" alt="sleep"><br>**Duerme:** inactiva desde hace más de 4 minutos | <img src="img/pose-context-60.gif" width="96" alt="context-60"><br>**Contexto desde el 50 %:** halo amarillo | <img src="img/pose-context-78.gif" width="96" alt="context-78"><br>**Contexto desde el 70 %:** halo naranja, preocupada | <img src="img/pose-context-95.gif" width="96" alt="context-95"><br>**Contexto desde el 85 %:** halo rojo, mareada. Es hora de `/compact` o de un chat nuevo |

El halo indica siempre lo lleno que está el contexto: verde, amarillo, naranja, rojo. También se vuelve rojo tras tres errores seguidos, y parpadea en blanco cuando Claude te espera.

Donde la mascota animada no está disponible, la sustituye una cara de texto que cambia de expresión con el contexto: `(^_^)` por debajo del 25 %, `(•_•)` por debajo del 70 %, `(°o°)` por debajo del 85 %, `(×_×)` a partir de ahí.

## El panel

| Zona | Qué muestra |
| --- | --- |
| **Borde superior** | Modelo, nivel de esfuerzo, modo rápido; a la derecha, la duración del chat |
| **CONTEXTO** | Tokens usados sobre la ventana real. La marca de la barra es el punto en que Claude Code compacta por su cuenta. Debajo: tokens libres (o el punto de compactación) y cuánto dura la caché |
| **SEMANA** | Uso semanal del plan y hora de reinicio. Rosa = este chat, cian = los otros chats de este ordenador, el resto = otros dispositivos. La marca es la estimación para el final de la semana al ritmo actual |
| **Actividad** | Carpeta y rama git, estimación semanal, herramientas y agentes usados, skills usadas, líneas añadidas y eliminadas (si falta espacio, desaparecen las últimas) |
| **CPU y RAM** | La barra entera es el ordenador; su extremo rojo es este chat, con todos los programas que ha iniciado. Mide la mascota: sin ella solo aparecen los totales (nada en macOS) |
| **Bajo la mascota** | Otros chats abiertos: ☼ trabajando, ■ inactivos |
| **Borde inferior** | Un aviso cuando un límite está cerca, la ventana de 5 horas (si tu plan la tiene), tu plan |

Por debajo de 88 columnas o 28 filas, el panel se convierte en unas pocas líneas sencillas.

Las partes «chat» y «este PC» son **estimaciones**. Claude Code solo da el porcentaje total; el HUD lo reparte ponderando los tokens de tus transcripciones locales. Los pesos iniciales vienen de una medición no oficial de [Atlas ADE](https://atlas-ade.dev/docs/plan-usage-burn-data/) (MIT) y después el HUD se calibra con tu propio contador. Hasta que observa 5 puntos de subida, las cifras de los planes distintos de Ultra son máximos.

## Traspaso

Cuando el plan está a punto de agotarse, Hudini puede empaquetar el proyecto para que otra sesión de Claude Code, en otro ordenador o con otra persona, pueda continuar.

Al **97 % de la semana** o al **90 % de las 5 horas** se abre una ventana que pregunta. **No se guarda nada si no dices que sí**, y pregunta una sola vez por chat y por periodo.

| Opción | Qué ocurre | Tokens |
| --- | --- | --- |
| **Solo guardar** | Un script lo guarda todo | ninguno, así que funciona también al 100 % |
| **Guardar con resumen** | Lo mismo, y después un breve resumen escrito por Haiku, con los archivos ya a salvo | unos pocos miles |
| **Ahora no** | Nada. Siempre puedes escribir `/handoff` | ninguno |

`/handoff` hace lo mismo en cualquier momento: el script guarda y después Claude añade el resumen, en un solo paso. Claude no puede iniciarlo por su cuenta.

El paquete va a `Documentos/Claude-Handoff/<fecha>_<proyecto>_<chat>/`:

| Archivo | Contenido |
| --- | --- |
| `HANDOFF.md` | Empieza aquí: cómo continuar, peticiones, últimas respuestas, lista de archivos, estado de Git, skills y servidores MCP necesarios |
| `SUMMARY.md` | Objetivo, hecho, pendiente, siguiente paso (si lo has pedido) |
| `CONVERSATION.md` | Toda la conversación, sin la salida de las herramientas |
| `files/`, `other-files/` | Archivos modificados o consultados, dentro y fuera de la carpeta del proyecto. El proyecto entero si no tiene un repositorio Git remoto o tiene commits sin enviar |
| `changes.patch` | Cambios de Git sin confirmar |

Al otro lado no hace falta Hudini: abre Claude Code en esa carpeta y escribe "Lee HANDOFF.md y continúa".

Límites: 20 MB por archivo, 200 MB y 500 archivos en total. Los archivos que parecen contraseñas o claves se quedan fuera y las claves reconocidas se eliminan de los textos, pero **el control no es infalible: revisa el paquete antes de compartirlo**. Si tu carpeta Documentos está sincronizada (OneDrive, iCloud), el paquete también lo estará.

Para cambiar los umbrales, ajusta `handoffWeek` y `handoffFive` en `~/.claude/hud/config.json`; `"handoff": false` desactiva la pregunta. La ventana usa PowerShell en Windows, `osascript` en macOS y `zenity` en Linux (macOS y Linux aún sin probar).

## Instalación

Necesitas Claude Code con una suscripción (sin ella la parte semanal queda vacía) y [Node.js](https://nodejs.org) 20 o posterior.

```
git clone <dirección del repositorio> hudini
cd hudini
node install.mjs --lang es
```

Después abre un chat nuevo de Claude Code. El instalador copia los archivos en `~/.claude/hud`, compila la mascota desde el código fuente con el compilador incluido en Windows, hace una copia de `settings.json` y añade la barra de estado. Si ya tienes una, se detiene sin cambiar nada, salvo que añadas `--force`.

| Opción | Efecto |
| --- | --- |
| `--lang en\|fr\|es\|it` | Idioma. Por defecto, el del sistema |
| `--show-name` | Muestra tu nombre junto al plan (desactivado por defecto, para capturas anónimas) |
| `--no-mascot` | Solo la cara de texto |
| `--no-handoff` | Sin pregunta en los límites y sin la skill `/handoff`; `--handoff` los reactiva |
| `--force` | Sustituye una barra de estado existente |

Para cambiar el idioma u ocultar tu nombre más tarde, edita `lang` y `showName` en `~/.claude/hud/config.json`. Para desinstalar, quita `statusLine` de `~/.claude/settings.json` y borra `~/.claude/hud` y `~/.claude/skills/handoff`.

## Compatibilidad

| Sistema | Panel | Mascota |
| --- | --- | --- |
| Windows, consola clásica (conhost) | sí | animada |
| Windows Terminal, VS Code | sí | cara de texto |
| macOS, Linux | debería funcionar, aún sin probar | cara de texto |

La mascota es una ventana transparente colocada sobre la consola clásica, que los terminales más nuevos no exponen. Para verla, abre la consola clásica con `conhost.exe powershell` e inicia `claude` allí.

## Privacidad

- Nada sale de tu ordenador: el código no hace peticiones de red.
- Lee archivos locales de Claude Code: transcripciones, sesiones abiertas y `.claude.json`, del que solo toma el nombre del plan (y tu nombre, si lo pides). Nunca abre el archivo de credenciales.
- La mascota lee el borde izquierdo del texto de la consola para encontrar su sitio, y la posición del ratón para seguirlo con la mirada. No guarda ninguna de las dos cosas.
- Solo escribe pequeños contadores en la carpeta `hudini` de la carpeta temporal: identificadores de chat, número de tokens, nombres de skills, nombre del plan y, solo con `--show-name`, tu nombre. Nunca el texto de los mensajes ni los nombres de proyectos.
- Solo si aceptas el traspaso, o escribes `/handoff`, escribe la conversación y los archivos del proyecto en tu carpeta Documentos. El resumen opcional pasa por el propio Claude Code, como cualquier otro mensaje.
- El panel muestra el nombre de la carpeta y la rama git: compruébalos antes de compartir una captura.

## Cómo funciona

| Archivo | Función |
| --- | --- |
| `src/hudini.mjs` | Dibuja el panel; Claude Code lo ejecuta en cada actualización |
| `src/hudini-week.mjs` | Calcula las partes semanales en segundo plano, como mucho una vez por minuto |
| `src/i18n.mjs` | Todos los textos. Para añadir un idioma, copia un bloque y tradúcelo |
| `src/hudini-handoff.mjs`, `src/ask.ps1`, `src/skill/` | El traspaso: script, ventana de pregunta, skill `/handoff` |
| `src/mascot/` | La mascota en C#: dibujo, detección de la actividad, ventana transparente |
| `tools/` | Demo con datos inventados y generador de las imágenes de esta página |

El HUD se apoya en archivos internos de Claude Code que no son una interfaz pública, así que una actualización puede romper alguna parte. Probado con Claude Code 2.1.355 en Windows 10.

Para probarlo sin instalarlo y ejecutar los tests:

```
node tools/demo.mjs es
node --test test/hud.test.mjs test/handoff.test.mjs
test\mascot-test.cmd
```

## Licencia

[MIT](../LICENSE). Se agradecen contribuciones y nuevos idiomas.
