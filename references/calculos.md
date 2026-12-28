# Cómo se calcula cada cosa

**Tiempo:** siempre en movimiento, salvo en las competiciones, que usan el transcurrido. Las fechas del CSV van en UTC y se pasan a la hora local del sitio donde se entrenó, según el GPS.

**Semanas:** de lunes a domingo. Cada una pertenece al año en que cae su jueves. La semana en curso no cuenta si aún no se ha entrenado.

**Rutas:** carrera y bici con GPS, sin piscina ni rodillo. Una ruta es nueva si al menos la mitad de sus casillas de 250 m no se habían pisado nunca. Los municipios salen de la localidad más cercana, a menos de 2,5 km: es una aproximación.

**Récords:** el mejor tramo de 1, 2 y 5 km corriendo y la mejor media de 5, 10 y 20 minutos en bici, buscados dentro de cada archivo y comparados con todo el historial anterior. Sin potenciómetro salen 10 km y media maratón. Se cortan los saltos del GPS y se descartan ritmos por debajo del récord del mundo. Si una marca del año es mucho mejor que las demás, se avisa.

**Competiciones:** etiqueta «Carrera» de Strava, o título reconocible (Cto., triatlón, media maratón...) con un ritmo igual o mejor que el habitual. Varias actividades del mismo día cuentan como un dorsal.

**Títulos automáticos:** los que pone Strava («Carrera de mañana», «Morning Run») y los de Zwift y similares.

**Kudos:** solo los dados. El export no trae los recibidos.

**Comparación de años:** si este año supera en horas al mejor de los anteriores, se compara con ese. Si no, con el año pasado.

**Personalidad:** cada una puntúa según sus datos (desnivel por km, horas en el agua, salidas de más de 3 horas, semanas activas...). Gana la más alta y las tres siguientes son los rasgos.

**Equivalencias:** una pizza son 920 kcal. El Estrecho, 14,4 km. El Camino, 780 km. La ciudad es la más lejana de una lista a la que llegan esos kilómetros, con un 25 % añadido a la línea recta. Un Ironman son 3,8 + 180 + 42,195 km.

## El top %

Lo exacto es el puesto oficial: Strava lo enseña a los suscriptores en la tarjeta de horas de su Year in Sport, y se pone con `--top`. No viene en el export.

Sin él, se estima. Strava no publica cómo se reparten las horas entre sus usuarios, así que la curva es una log-normal ajustada a 12 puestos oficiales que varias personas publicaron en internet (joshbeckman.org y capturas en Bluesky):

| Año | Horas y top oficial |
|---|---|
| 2024 | 168 h, 11 % · 171 h, 11 % · 188 h, 10 % · 209 h, 8 % · 265 h, 6 % · 362 h, 3 % · 365 h, 3 % · 380 h, 3 % · 606 h, 1 % |
| 2025 | 230 h, 6 % · 340 h, 3 % · 411 h, 2 % |

Acierta 9 de los 12 y en los otros 3 falla por un punto. Con otros dos puestos que no se usaron para ajustarla, acierta uno y falla el otro por un punto.

| Horas al año | Top estimado |
|---|---|
| 50 | 43 % |
| 100 | 22 % |
| 150 | 13 % |
| 200 | 8 % |
| 300 | 4 % |
| 400 | 2 % |

**Límites:**

- Por debajo de 168 horas no hay ningún puesto con el que contrastar: ahí es una extrapolación.
- De 2026 solo hay uno por horas (756 h, 1 %), que encaja pero apenas informa. Por días activos, los puestos de 2026 son mejores que los de años anteriores con días parecidos (255 días ya es top 2 %; en 2025, 286 días eran top 4 %). Si con las horas pasa lo mismo, el puesto real de 2026 será algo mejor que el estimado.

Solo lleva decimales por debajo del 1 % (0,4 %); el resto se redondea, también el puesto oficial. Si la estimación pasa del 50 %, la pantalla no sale. Para recalibrarla, cambia las dos constantes de `share` en `scripts/analyze.mjs`.

## Datos de terceros

Localidades: GeoNames, CC BY 4.0. Tipografías: Big Shoulders Display, Inter y DM Mono, con licencia SIL OFL 1.1. Dibujos y música, propios.
