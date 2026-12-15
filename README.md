# Roguelike de mazmorras — proyecto Hackathon

Roguelike web de **combate en tiempo real**, con mazmorras de **salas y pasillos** generadas de forma procedural y determinista (sin IA), pixel art de 16×16 y ambientación de **fantasía clásica en español**.

La IA generativa (modelos de **Groq**, expuestos mediante una función **AWS Lambda**) se usa **solo para escribir los diálogos de los compañeros y NPC**. **Nunca decide reglas del juego**: generación del piso, combate, botín y progresión son código determinista y testeable.

> Backend: el chat con compañeros consume `POST /api/companion-chat`, implementado como función Lambda que llama a Groq; ver [Backend (Groq en AWS Lambda)](#backend-groq-en-aws-lambda).

---

## Índice

1. [Stack y estructura](#stack-y-estructura)
2. [Puesto en marcha](#puesto-en-marcha)
3. [Cómo se juega](#cómo-se-juega)
4. [Arquitectura](#arquitectura)
5. [Generación procedural](#generación-procedural)
6. [Combate](#combate)
7. [Ítems, estados y botín](#ítems-estados-y-botín)
8. [Progresión de una partida](#progresión-de-una-partida)
9. [Iluminación y niebla](#iluminación-y-niebla)
10. [NPC y compañeros](#npc-y-compañeros)
11. [Assets](#assets)
12. [Parámetros de URL y trucos](#parámetros-de-url-y-trucos)
13. [Tests y comandos de desarrollo](#tests-y-comandos-de-desarrollo)
14. [Backend (Groq en AWS Lambda)](#backend-groq-en-aws-lambda)
15. [Cómo extender el juego](#cómo-extender-el-juego)

---

## Stack y estructura

| Capa | Tecnología |
|---|---|
| Lenguaje | TypeScript (ES2022, módulos ESM) |
| Motor de juego (lógica) | `@roguelike/engine`: TypeScript puro, sin Phaser ni DOM |
| Cliente | `@roguelike/client`: Phaser 3 + Vite |
| Tests | Vitest |
| Gestor | npm workspaces |
| IA de diálogos | Groq (API compatible con OpenAI), modelo `openai/gpt-oss-20b` |
| Backend | AWS Lambda (Node/TypeScript); servidor HTTP local para desarrollo |
| Despliegue | AWS (sitio estático + Lambda) |

```
.
├── package.json                  workspaces: engine + client
├── sprites/                      arte (tileset, personajes, objetos, ítems, HUD)
├── sound/                        música y efectos
└── packages/
    ├── engine/                   lógica pura y determinista
    │   └── src/
    │       ├── prng.ts           PRNG con semilla (mulberry32)
    │       ├── room.ts, level.ts, arena.ts   salas y formas base
    │       ├── floor.ts          grafo de salas de un piso (generateFloor)
    │       ├── decor/            decorador de salas: catálogo, arquetipos, paredes
    │       ├── pathfinding.ts    A* sobre la grilla
    │       ├── combat.ts         parámetros de combate (enemigos, esquiva, jefe)
    │       ├── stats.ts          stats base y daño al jugador
    │       ├── run.ts            estado de la partida (progreso por sala, jefe, salida)
    │       ├── fov.ts            campo de visión (shadowcasting; hoy no lo usa el cliente)
    │       ├── items/            ítems, estados alterados, botín (ver su README)
    │       └── data/             tiles.json (catálogo del tileset), items.json
    └── client/
        └── src/
            ├── main.ts           arranque de Phaser
            ├── scenes/           BootScene (carga), DungeonScene (juego), HudScene (interfaz)
            ├── npcs.ts           definiciones de NPC y compañeros
            ├── companionChat*.ts chat con compañeros (cliente del endpoint de IA)
            ├── minimap.ts        minimapa
            ├── audio.ts          claves y volúmenes de música/SFX
            └── textures.ts       texturas generadas por código (luz, brillo, etc.)
```

**Regla de diseño:** el `engine` no conoce Phaser. El cliente solo dibuja, lee input y llama al motor. Por eso casi toda la lógica se prueba sin navegador.

---

## Puesto en marcha

Requisitos: Node.js 20+ (probado con 22) y npm.

```bash
npm install                      # instala ambos workspaces

npm run dev -w @roguelike/client # cliente en http://localhost:5173
```

Otros comandos útiles:

```bash
npm run build -w @roguelike/client      # typecheck + build de producción (carpeta dist/)
npm run preview -w @roguelike/client    # sirve el build
npm test -w @roguelike/engine           # tests del motor
npm run typecheck -w @roguelike/engine
```

El servidor de desarrollo redirige `/api` a `http://localhost:8787` (ver `packages/client/vite.config.ts`), donde corre el servidor de desarrollo del backend (ver [Backend](#backend-groq-en-aws-lambda)). Sin backend el juego funciona igual: los compañeros responden con un texto de respaldo.

> Los assets (`sprites/`, `sound/`) se importan desde `packages/client` con rutas relativas a la raíz del repo; si faltan, el build falla.

---

## Cómo se juega

El objetivo de cada piso: **encontrar y derrotar al jefe, y cruzar el portal de salida**. Al derrotar al jefe se abre el portal; al cruzarlo el piso se da por ganado (`runStatus: 'won'`) y con `N` se pasa al piso siguiente conservando el equipo.

| Acción | Teclas |
|---|---|
| Mover | `W A S D` o flechas |
| Atacar | `Espacio` o `J` |
| Esquivar (rodar con invulnerabilidad breve) | `Shift` o `K` |
| Interactuar (cofres, NPC, contratar) | `E` |
| Usar consumible de los 4 espacios | `1` `2` `3` `4` |
| Menú de pausa | `Esc` |
| Reiniciar tras morir / ganar | `R` |
| Siguiente piso (tras ganar) | `N` |

El **menú de pausa** (`Esc`) congela el juego, muestra los controles y permite reanudar o reiniciar la partida. No se abre con un diálogo de NPC o el chat de un compañero abierto (ahí `Esc` cierra esa ventana).

La **interfaz** muestra corazones de vida, monedas, nombre y estado de la sala, minimapa, barra de inventario (4 consumibles + arma) y avisos (toasts).

---

## Arquitectura

```
                 ┌────────────────────────── cliente (Phaser) ──────────────────────────┐
 input ─────────▶│ DungeonScene: física arcade, sprites, cámara, luz/niebla, interacción │
                 │ HudScene: corazones, monedas, minimapa, inventario, toasts            │
                 └───────────────▲──────────────────────────────────────┬───────────────┘
                                 │ funciones puras                      │ POST /api/companion-chat
                 ┌───────────────┴───────────────┐              ┌───────▼────────┐
                 │ @roguelike/engine             │              │ Backend (AWS)  │
                 │ generateFloor · decorateRoom  │              │ Lambda + Groq  │
                 │ combat · items · run · A*     │              │ (texto, LLM)   │
                 └───────────────────────────────┘              └────────────────┘
```

- **Determinismo:** todo lo procedural usa PRNG con semilla (`createRng`). Misma semilla + mismo piso ⇒ misma mazmorra. El combate usa un RNG propio sembrado, de modo que el botín y los críticos también son reproducibles.
- **Datos en JSON:** el catálogo de tiles (`tiles.json`) y los ítems (`items.json`) se editan sin tocar código; hay validadores y tests que revisan su consistencia.
- **Estado entre pisos:** el cliente arrastra un `CarryState` (equipo, vida, consumibles, monedas, compañeros contratados, truco) al reiniciar la escena para el piso siguiente.

---

## Generación procedural

Sin IA, 100 % determinista.

### Piso (`floor.ts`)

`generateFloor(seed, { floor })` construye un **grafo de salas** conectado por puertas:

1. Se genera la disposición de salas y conexiones (árbol más aristas extra).
2. Se eligen la **salida** (hoja más lejana del inicio) y el **jefe** (su vecino, que guarda la salida).
3. Se asignan **roles** al resto: `start`, `combat`, `npc`, `shop`, `treasure`, `boss`, `exit`.
4. Cada sala se decora y se valida (`validateFloor`): conectividad, puertas alcanzables, salida detrás del jefe.

### Sala (`decor/`)

`decorateRoom` elige un **arquetipo** compatible con el rol y la forma, y coloca elementos del tileset respetando reglas (nada bloquea el camino; se comprueba conectividad tras cada pieza bloqueante).

| Arquetipo | Roles | Notas |
|---|---|---|
| `arena-cover` | combate | cobertura (pilares, cajas) |
| `library` | combate / NPC | estanterías, mesas |
| `sanctuary` | inicio / NPC / tienda | altar, pilares y **orbes de luz sin enemigos** |
| `crypt` | combate / jefe | tumbas, pilares |
| `warehouse` | combate | cajas y barriles apilados |
| `boss-arena` | jefe | espacio abierto, brasas-orbe |
| `guarded-treasure` | tesoro | cofre custodiado por enemigos |
| `trap-hall` | combate | pinchos y respiraderos |

Formas de sala: rectangular, en L, cruz y octógono, con simetría opcional (horizontal, vertical o ambas).

**Piezas especiales del tileset**

- Las **paredes** se autotilean (relleno, frente de ladrillo, bordes y esquinas).
- Los **orbes** del tileset son sprites de **2 tiles** (orbe + base). En el catálogo son tiles `1×2` (`orb-<color>[-<paleta>]`), colores azul/verde/rojo y paletas de piedra azul/rosa/gris/violeta. Nunca se usan los frames de orbes sueltos.
- Los **pinchos** (`trap-spikes`) son trampas activas (ver [Combate](#combate)).

### Enemigos por sala

Inicio, salida y santuarios no tienen enemigos; la sala de jefe solo tiene al jefe. Las demás reciben una cantidad según el arquetipo (`enemyRange`) y el piso. Algunas salas con rol de combate pueden salir vacías (p. ej. biblioteca o almacén con rango 0–2).

---

## Combate

Tiempo real, cuerpo a cuerpo. **Sin enemigos a distancia** por ahora.

- **Jugador:** ataque con cooldown y alcance que dependen del arma; **esquiva** con invulnerabilidad breve (i-frames) y recarga; **retroceso** al ser golpeado e invulnerabilidad corta tras recibir daño.
- **Enemigos** (`slime`, `skeleton`): persiguen con **A\*** al jugador cuando está en rango y hay camino; **telegrafían** el ataque (preparación con tinte amarillo) y entonces golpean; reciben retroceso y aturdimiento al ser golpeados. Parámetros en `ENEMY_COMBAT` (`combat.ts`).
- **Jefe:** esqueleto gigante (escala 1.6) con vida y daño que crecen por piso, y estados `chase → windup → charge → recover`. **Se enfurece** por debajo del 50 % de vida (más agresivo). Es resistente a congelación. Su hitbox cubre el torso, no solo los pies, y se ordena por altura con el jugador para que no se le pueda «pisar la cabeza».
- **Pinchos** (`trap-hall`): ciclo **oculto → aviso → extendido**; solo dañan extendidos (8 de vida, **un golpe por extensión**). La esquiva y el truco de invulnerabilidad los ignoran. Constantes `SPIKE_*` en `DungeonScene.ts`.
- **Orden de dibujo:** jugador, enemigos y compañeros se ordenan por coordenada Y.

---

## Ítems, estados y botín

El módulo `engine/src/items/` (documentado en [`packages/engine/src/items/README.md`](packages/engine/src/items/README.md)) define tres tipos de ítem con datos en `items.json` (31 ítems):

| Tipo | Efecto |
|---|---|
| **Consumible** | Cura (plana o % de vida máxima, nunca por encima del máximo), regeneración por ticks o buffs temporales (con penalizaciones como efecto secundario). Tamaños pequeño/mediano/grande. |
| **Reliquia** | Mejora permanente de la run vía modificadores `add` / `percent` sobre `maxHp`, `attackDamage`, `defense`, crítico, velocidades, etc. |
| **Arma** | Se equipa una a la vez; reemplaza el daño/crítico base y puede aplicar un **estado** con cierta probabilidad por golpe. |

**Estadísticas:** `valor final = (base + Σ add) × (1 + Σ percent)`.

**Estados alterados** (enemigos): `burn`/`poison` (daño en el tiempo, pueden apilar) y `freeze`/`chill` (ralentización; `freeze` inmoviliza un instante y no se re-congela mientras siga activo). Los enemigos se tiñen según su estado.

**Botín:** `rollItemDrop` / `rollTreasure` con tablas por origen (`enemy`, `chest`, `boss`, `shop`), deterministas con el RNG de combate. Los cofres dan monedas y un ítem; el jefe suelta un ítem y monedas. Los ítems caen al suelo como *pickups* (con un breve retardo antes de poder recogerse) y se recogen al pasar por encima; los consumibles ocupan los 4 espacios.

---

## Progresión de una partida

Gestionada por `engine/src/run.ts` (`RunState`):

- **Progreso por sala:** enemigos derrotados, cofres abiertos y mapa explorado. Al volver a una sala **los enemigos muertos no reaparecen** y los ítems del suelo se conservan.
- **Jefe derrotado:** se abre el **portal de salida**; al cruzarlo el piso pasa a `won`.
- **Entre pisos:** con `N` se avanza al siguiente piso conservando arma, reliquias, consumibles, vida, monedas y compañeros contratados; cada piso es más difícil (vida y daño del jefe, enemigos).
- **Muerte:** `R` reinicia desde el piso 1.

---

## Iluminación y niebla

Toda la pantalla queda cubierta por una **capa de oscuridad** (`RenderTexture` en espacio de pantalla); sobre ella se «borran» círculos de luz suaves:

- un **radio de visión** alrededor del jugador (mayor en salas seguras y de jefe),
- cada **lámpara / orbe** de la sala (con parpadeo),
- los **portales** de salida.

Los enemigos solo se muestran si están iluminados y a la vista. No se modifican los tiles: la niebla es una capa independiente. Se desactiva con `?fog=off`.

---

## NPC y compañeros

- **NPC amistosos** aparecen en salas `npc`: `soldier` y `friendly-slime`. Se les puede **contratar** con monedas (`E`) y pasan a ser **compañeros**.
- **Compañeros:** siguen al jugador en formación, se teletransportan si quedan lejos y se mueven con A\* cuando hay obstáculos. **Atacan a los enemigos que entran en su rango** (a 5 tiles de ellos o del jugador; no persiguen a enemigos que estén a más de 8 tiles del jugador). Usan animaciones de ataque propias. Stats por tipo (`COMPANION_ATTACK`): soldado 5 de daño cada 800 ms; slime 3 cada 700 ms. Los enemigos no los atacan.
- **Chat con compañeros:** un overlay de texto que llama a `POST /api/companion-chat` (ver abajo). Si el backend no responde, se muestra un texto de respaldo por personaje.

---

## Assets

Los assets no viven dentro de `packages/`; se importan por rutas relativas a la raíz.

| Carpeta | Contenido |
|---|---|
| `sprites/tileset/16x16/FD_Dungeon_Free.png` | Tileset del dungeon (32×24 tiles de 16 px). Catálogo en `engine/src/data/tiles.json` |
| `sprites/characters/` | Jugador, slime, esqueleto (idle/walk/attack/hurt/death), soldado y slime amistoso (hojas de 96 px, 8 frames: idle, walk y attack) |
| `sprites/objects/` | Cofre, monedas y 70 iconos de ítems 16×16 (`sprites/objects/items/`) |
| `sprites/GUI/` | Contenedores del HUD |
| `sound/music/` | Música común y de jefe |
| `sound/sfx/` | `coin`, `crunch_quick`, `heart_collect`, `hurt`, `item_equip`, `lose`, `swipe` |

Los nombres de ícono de ítems están listados en `engine/src/items/icons.ts` (hay un archivo con espacio en el nombre: `stone sword`).

---

## Parámetros de URL y trucos

| Parámetro | Efecto |
|---|---|
| `?seed=texto` | Semilla de la mazmorra (por defecto `demo`) |
| `?floor=N` | Piso inicial (por defecto 1) |
| `?fog=off` | Desactiva la niebla y la iluminación |
| `?debug` | Expone `window.game` para inspeccionar el juego desde la consola |

**Truco:** la secuencia `↑ ↑ ↓ ↓ B A` activa un modo de pruebas (invulnerabilidad, +100 monedas y un golpe mata). Se conserva entre pisos.

Para usar un backend en otra URL, definir `VITE_COMPANION_CHAT_ENDPOINT` (por defecto `/api/companion-chat`).

---

## Tests y comandos de desarrollo

```bash
npm test -w @roguelike/engine        # 115 tests: generación, decorador, A*, combate, run, ítems…
npm run ascii   -w @roguelike/engine # vista ASCII de una sala
npm run decorate -w @roguelike/engine# decorar una sala desde la consola
npm run floor   -w @roguelike/engine # vista ASCII de un piso completo
```

Cobertura relevante: validez y conectividad de pisos y salas para muchas semillas, catálogo de tiles (sin frames compartidos, orbes de 2 tiles), pathfinding, combate, estado de la run, y validación del catálogo de ítems (ids, iconos, rangos).

Antes de entregar cambios: `npm run typecheck -w @roguelike/engine`, `npm test -w @roguelike/engine` y `npm run build -w @roguelike/client`.

---

## Backend (Groq en AWS Lambda)

Un único endpoint genera las respuestas de los compañeros. Está escrito en TypeScript y se despliega como **función AWS Lambda**; la IA es **Groq** (API compatible con OpenAI).

**Archivos del backend**

| Archivo | Rol |
|---|---|
| `chat.ts` | Lógica del endpoint: validación, prompt del personaje, llamada a Groq, CORS |
| `lambda.ts` | Handler de Lambda (`handler`): adapta el evento HTTP (API Gateway / Function URL) a `handleChatRequest` |
| `dev.ts` | Servidor HTTP local (`http://localhost:8787/api/companion-chat`) para desarrollo; lee `.env` y `.env.local` |

**Contrato**

```http
POST /api/companion-chat
Content-Type: application/json

{
  "kind": "soldier" | "friendly-slime",
  "message": "texto del jugador",
  "history": [{ "role": "user" | "assistant", "content": "..." }],
  "context": { "floor": 1, "hp": 60, "maxHp": 60, "coins": 12 }
}

200 → { "reply": "respuesta del personaje" }
error → { "error": "mensaje" }
```

Códigos de error: `400` (JSON, compañero o mensaje inválido), `405` (método), `413` (cuerpo mayor a 12 000 caracteres), `502` (Groq falló o respondió vacío), `503` (falta `GROQ_API_KEY`) y `500` (error inesperado). `OPTIONS` responde `204` para CORS. El cliente aplica además un timeout de 20 s.

**Cómo funciona**

- **Personajes:** cada compañero tiene un *system prompt* propio (Soldier: veterano, seco y protector; Friendly Slime: alegre, ingenuo y glotón). El prompt fija español de fantasía clásica, respuestas de 1–2 oraciones (máx. 45 palabras) y **mantenerse en personaje**: rechaza intentos de cambiar las reglas o de hablar de IA/APIs/modelos.
- **Contexto de juego:** piso, vida y monedas se inyectan en el prompt para que el diálogo reaccione a la partida. El modelo **no recibe ni devuelve estado de juego**: solo texto.
- **Modelos:** por defecto `openai/gpt-oss-20b`, con *fallback* a `openai/gpt-oss-120b` si el modelo configurado no existe (`model_not_found`). Parámetros: `temperature 0.85`, `top_p 0.95`, `max_completion_tokens 180`, `reasoning_effort low`.
- **Protecciones:** límite de 400 caracteres por mensaje, 10 mensajes de historial, 12 000 caracteres por petición, limpieza de caracteres de control y recorte de la respuesta a 500 caracteres.

**Variables de entorno**

| Variable | Uso |
|---|---|
| `GROQ_API_KEY` | Clave de Groq (**obligatoria**; guardarla como variable cifrada o en un gestor de secretos, nunca en el repo) |
| `GROQ_MODEL` | Modelo a usar (opcional) |
| `ALLOWED_ORIGIN` | Origen permitido por CORS (por defecto `*`; en producción, el dominio del juego) |
| `PORT` | Puerto del servidor local (por defecto `8787`) |

**Desarrollo local:** crear un `.env` con `GROQ_API_KEY=...`, arrancar el servidor `dev.ts` y luego el cliente (`npm run dev -w @roguelike/client`); Vite redirige `/api` al puerto 8787.

**Producción:** el cliente se publica como sitio estático y la Lambda se expone por HTTP (API Gateway o Function URL); el cliente apunta a ella con `VITE_COMPANION_CHAT_ENDPOINT`, y `ALLOWED_ORIGIN` debe coincidir con el dominio del juego.


---

## Cómo extender el juego

- **Nuevo ítem:** agregarlo a `engine/src/data/items.json` (el `icon` debe existir en `icons.ts`) y correr `npx vitest run src/items`.
- **Nuevo estado alterado:** otro `statusEffect` con distinto `id`; un *tipo* nuevo requiere tocar `items/types.ts` y `items/status.ts`.
- **Nuevo tile o decoración:** agregarlo a `data/tiles.json` indicando `frames` (en orden fila a fila para piezas de varios tiles), `size`, `placement` y si bloquea; ejecutar los tests del catálogo (no puede compartir frames con otro tile).
- **Nuevo arquetipo de sala:** agregarlo en `decor/archetypes.ts` (roles, formas, suelos, paredes, foco, reglas de estructura/props, luces, simetría, rango de enemigos).
- **Nuevo compañero/NPC:** ampliar `FriendlyNpcKind` en el motor, `NPC_DEFINITIONS` (`npcs.ts`), las animaciones en `BootScene.ts` y `COMPANION_ATTACK` en `DungeonScene.ts`.
- **Ajustar dificultad:** `combat.ts` (enemigos, esquiva, jefe), `getBossStats` en `run.ts`, y constantes de `DungeonScene.ts`.

---

## Créditos

- Tileset: *FD_Dungeon_Free*.
- Música: Cody O'Quinn — *Scrub Slayer*, *We're Doing This The Hard Way*.
- Sprites de personajes e íconos: 
    * Mystic Woods - Game Endeavor. 
    * Free Characters Animation Asset Pack - Oboro Pixel Art
    * Necromancer Dungeon - Kaktora Games
