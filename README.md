<img src="docs/cabecera.png" alt="Strava Wrapped: el año deportivo, en un wrapped animado">

**Español** | [English](README.en.md)

Convierte el archivo de datos de Strava en un wrapped animado, con música, quiz y un cromo según la forma de entrenar. Se crea con un agente de IA o un chatbot compatible con skills y se abre en el móvil o en el ordenador. Este proyecto no está asociado con ninguna de las marcas que puedan mencionarse.

<p align="center">
  <img src="docs/anim-1.webp" width="32%" alt="Portada y tique con los totales del año">
  <img src="docs/anim-2.webp" width="32%" alt="Largos en la piscina y desnivel en Everests">
  <img src="docs/anim-3.webp" width="32%" alt="Top % de Strava y cromo de personalidad">
</p>

<details>
<summary><b>Ver las 18 pantallas</b></summary>
<br>
<img src="assets/referencia/pantallas.jpg" alt="Las 18 pantallas del wrapped">
</details>

<sub>Las imágenes son de un atleta inventado.</sub>

## Uso

**1. Pedir el archivo a Strava.** En la web: Ajustes > Mi cuenta > «Descarga o elimina tu cuenta» > solicitar el archivo. Llega un `.zip` por correo.

**2. Instalar la skill:**

- **En un chatbot** (Claude, ChatGPT, Gemini, otros...): descargar [strava-wrapped.zip](https://github.com/fuenteess/strava-wrapped/releases/latest/download/strava-wrapped.zip) y subirlo sin descomprimir.
  - Claude: Plugins > Add > Upload plugin. Hay que tener activada la ejecución de código en los ajustes.
  - ChatGPT: Plugins > Skills > Add > Upload from your computer. No está disponible en todos los planes.
- **En un agente** (Claude Code u otros): clonar el repositorio en su carpeta de skills. Requiere [Node](https://nodejs.org) 22 o posterior.

  ```bash
  git clone https://github.com/fuenteess/strava-wrapped ~/.claude/skills/strava-wrapped
  ```
    **SI NO TIENES UN AGENTE DE IA DE PAGO:** También funciona en agentes gratis como [Opencode](https://opencode.ai/). El procedimiento para usar la skill es el mismo.

**3. Pedirlo**, adjuntando el archivo de Strava en el chat o indicando su ruta al agente:

> Haz un wrapped de Strava con este archivo. El usuario es _tu usuario_.

El resultado es un archivo HTML que se abre en el navegador.
### Controles

| | Ordenador | Móvil |
|---|---|---|
| Cambiar de pantalla | `←` `→` | Tocar a los lados |
| Pausar | `Espacio` | Mantener pulsado |
| Quitar el sonido | `M` | Botón de sonido |
| Guardar la pantalla como imagen | `S` | Botón de compartir |

## Privacidad

El wrapped no lleva coordenadas, pero sí el nombre, la foto, títulos de actividades y la silueta de las rutas.

Al usar un chatbot, el archivo de Strava se sube a sus servidores. Contiene más datos de los que usa el wrapped, como el correo o los mensajes.

## Hecho con IA

El código, los dibujos, la música y los textos se han creado con un agente de IA, con las decisiones de diseño y coordinación pertinentes.

## Licencia

[MIT](LICENSE), salvo los materiales de terceros: localidades de [GeoNames](https://www.geonames.org) (CC BY 4.0) y tipografías Big Shoulders Display, Inter y DM Mono (SIL OFL 1.1).

PROYECTO INDEPENDIENTE. No está hecho, patrocinado ni aprobado por Strava. Como se ha mencionado anteriormente, Strava y las demás marcas mencionadas pertenecen a sus propietarios.
