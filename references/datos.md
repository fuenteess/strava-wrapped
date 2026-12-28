# datos.json

Lo escribe `wrapped.mjs`. Solo `data` llega al HTML. El resto es para quien revisa:

| Clave | Contenido |
|---|---|
| `titleOptions` | Títulos propios del usuario, para elegir `data.titles.examples` |
| `raceOptions` | Todas las competiciones detectadas |
| `scores` | Puntos de cada personalidad |
| `warnings`, `zone` | Avisos y zona horaria usada |

## Campos de `data` que se pueden editar

| Campo | Forma | Notas |
|---|---|---|
| `user`, `name` | texto | `user` se muestra en mayúsculas |
| `titles.examples` | hasta 3 textos | De 4 a 32 caracteres. El cuarto cartel, «...», sale solo si `titles.named` es mayor |
| `raceCount`, `races` | número y hasta 3 `{ date, name, kind, time }` | `raceCount` cuenta todas; `races`, las que se enseñan |
| `records.run`, `.power`, `.long` | filas `[prueba, marca, diferencia, puesto, esRécord]` | El titular cuenta las filas con `esRécord` |
| `best` | 2 pares `[etiqueta, marca]` | Las marcas de la carta final. Si quitas un récord, revísalas |
| `personality`, `traits` | letra y hasta 3 letras | Solo letras presentes en `pers` |
| `theme` | nombre del tema | Color inicial de la carta final |
| `top` | `{ pct, text, official }` | Mejor con `--top`, que lo marca como oficial |

Personalidades: `a` Ironman de Hacendado, `b` Dory, `c` Cabra Montesa, `d` «Hoy no como en casa», `e` «La constancia es la clave», `f` Dominguero, `g` Coleccionista de Dorsales, `h` «Me estás bajando la media», `i` Google Maps con piernas, `j` Usain Bolt, `k` El del reloj olvidado, `l` Hámster de rodillo.

## Pantallas que se omiten

Desaparecen si su campo es `null` (o cero, en `raceCount`): `routes`, `climb`, `pool`, `records`, `raceCount`, `titles`, `kudos`, `vs`, `top`. Las demás salen siempre.

## Campos que no conviene tocar

`totals`, `calendar`, `weeks`, `streak`, `quiz`, `sports` y `vs` están relacionados entre sí. Cambiar uno a mano descuadra los demás.
