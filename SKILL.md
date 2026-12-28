---
name: strava-wrapped
description: Use when the user wants a Strava Wrapped, a year in sport, "mi wrapped de Strava", "resumen deportivo del año", or has a Strava account export (zip or folder with activities.csv) and wants it turned into an animated, shareable recap for themselves or a friend.
---

# Strava Wrapped

Convierte el export de Strava en un wrapped animado: un único HTML con música, quiz, cromo de personalidad y cualquier pantalla exportable a PNG. Todo se calcula en local, sin API, sin red y sin instalar nada (Node 22 o posterior).

El diseño está cerrado y aprobado. **No rediseñes, no reescribas la plantilla y no calcules cifras a mano:** los scripts lo hacen todo. Tu trabajo es ejecutarlos, resolver las dudas que marcan y comprobar el resultado. `assets/referencia/` enseña cómo debe quedar.

## Es una sorpresa

El usuario quiere descubrir sus datos al abrir el wrapped. En el chat **no digas ninguna cifra, récord, personalidad ni título**, ni siquiera en el resumen final. Si tienes que preguntarle por algo, cuenta solo lo imprescindible.

## Pasos

1. **Localiza el export.** Vale el `.zip` o la carpeta descomprimida que contiene `activities.csv`. Si no lo tiene: Strava > Ajustes > Mi cuenta > «Descarga o elimina tu cuenta» > solicitar el archivo. Llega por correo, a veces horas después. Avísale de que no pulse el botón de eliminar la cuenta, que está en esa misma página.

2. **Pide el nombre de usuario de Strava**, si no lo ha dicho. El export no lo trae y sale en grande en la cinta, el tique y la carta final. Es lo único que hay que preguntar siempre.

   En la misma pregunta, ofrécele dar su **puesto oficial**, si tiene suscripción: app de Strava > Tú > Year in Sport > tarjeta de **horas** activas («top X %»). Tiene que ser el de horas y del mismo año: no valen el de días, el de distancia ni el de otros años. Si no lo tiene, no insistas: se estima.

3. **Genera el wrapped** (`SKILL` es la carpeta de este archivo):

   ```bash
   node SKILL/scripts/wrapped.mjs <export> --user <usuario> --out <carpeta>
   ```

   | Opción | Para qué |
   |---|---|
   | `--year 2026` | Otro año. Por defecto, el último con datos (en enero, el que acaba de terminar) |
   | `--name Alex` | Cambiar el nombre del perfil |
   | `--tz Europe/Madrid` | Solo si avisa de que no hay GPS para saber la zona horaria |
   | `--top 6` | Puesto oficial por horas. Sustituye a la estimación; también vale después, con `--data` |
   | `--theme sol` | Color inicial de la carta final: `atardecer`, `sol`, `papel`, `piscina`, `violeta`, `tinta` o `cromo` |

   Tarda unos segundos, incluso con varios años de recorridos. Deja `wrapped-<año>.html` y `datos.json`.

4. **Lee los avisos** que imprime y actúa:
   - *«marca mucho mejor que todas las demás»*: pregunta al usuario si ese día hizo esa marca, sin darle el resto. Si no es real, quita la fila en `datos.json`.
   - *«el año está a medias»*: díselo, y ofrécele pedir el export otra vez cuando acabe el año.
   - *«recorridos no se han podido leer»*: unos pocos son normales. Si son muchos, el zip está incompleto.
   - *Pantallas omitidas*: es lo correcto cuando faltan datos. No las inventes.

5. **Repasa lo que pide criterio** en `datos.json` (formato en `references/datos.md`):
   - `titles.examples`: elige de `titleOptions` los tres títulos más graciosos o con más personalidad. Fuera los que nombren a otras personas, hablen de salud o puedan dar vergüenza al compartirlos.
   - `raceOptions`: mira que sean competiciones de verdad. Si se cuela un entrenamiento, quítalo de `races` y baja `raceCount`.

   Si cambias algo, vuelve a montar: `node SKILL/scripts/wrapped.mjs --data <carpeta>/datos.json`

6. **Comprueba el resultado:**

   ```bash
   node SKILL/scripts/check.mjs <carpeta>/wrapped-<año>.html <carpeta temporal>
   ```

   Debe terminar en «Sin errores». Mira además las capturas y compáralas con `assets/referencia/pantallas.jpg`: textos que se pisan, huecos raros o datos absurdos. Borra las capturas al acabar.

7. **Entrega** la ruta del HTML, sin destripar nada. Explica: se abre con doble clic; espacio pausa, flechas cambian de pantalla, M quita el sonido, S comparte. En el móvil se toca a los lados y se mantiene pulsado para pausar.

## Privacidad

- El export contiene correo, contactos, mensajes, zonas privadas e inicios de sesión. Los scripts solo leen `activities.csv`, `activities/`, `reactions.csv`, `profile.csv` y la foto. No abras nada más.
- El HTML no lleva coordenadas, solo siluetas sin escala ni posición. Pero **la silueta de una ruta puede reconocerse**, y salen el nombre, la foto y los títulos: si el usuario va a publicarlo, díselo.
- No subas a git ni a ningún servicio el export, `datos.json` ni el HTML.

## Errores frecuentes

| Tentación | Realidad |
|---|---|
| «Le adelanto que ha hecho 200 horas» | Le has reventado el quiz. Ninguna cifra en el chat |
| «Falta la pantalla de piscina, la añado» | No nada, o el export no trae el largo de la piscina. Es correcto |
| «El top % parece raro, lo ajusto» | Es una estimación y lo dice en pantalla. Solo se cambia por el puesto oficial, con `--top` |
| «Uso la API de Strava para los kudos recibidos» | Descartada: exige suscripción y una app por persona |
| «Retoco colores o frases para mejorarlo» | Solo si lo pide el usuario |

## Si algo falla

`DEBUG=1` delante del comando enseña el error completo. Para probar cambios en los scripts sin datos reales: `node SKILL/tools/test.mjs <carpeta temporal>`, que fabrica cinco exports ficticios y comprueba las cifras.
