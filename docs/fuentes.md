# Fuentes del contenido de A-49

Inventario de todo el contenido que existe hoy, con su fuente, para crear las semillas de datos y verificarlas después.
Mantenido por el verificador de contenido. Fecha del inventario: 2026-12-08.

## Cómo leer este documento

**Regla:** nada se publica sin fuente. Lo que pone "sin fuente" no se puede mostrar hasta que el usuario lo dé (ver §8).

Abreviaturas de fuentes:

| Clave | Fuente | Detalle |
|---|---|---|
| `WEB:n` | `git show main:index.html`, línea `n` | Commit `d8abd88`. Es idéntico a producción: se comprobó el 2026-12-08 descargando https://a49epk.vercel.app/ y comparando sin los CR. También coinciden `robots.txt`, `sitemap.xml`, los dos carteles, `retrato-nico-800.webp`, `og-image.jpg` y `img/logo.jpg` (mismo SHA-256). |
| `DOS` | Dossier de Canva original "A49_Dossier" (`DAHYuPPY8xk`), 10 páginas | Fuente primaria de los textos. Se leyeron el texto y las miniaturas el 2026-12-08. |
| `DOS-W` | Copia de Canva "A49_Dossier (actualizado web)" (`DAHdDwSpCZA`) | Copia ajustada a la web el 2026-12-07; será el PDF descargable. Se leyó el texto el 2026-12-08. |
| `CF` | Cartel `img/cartel-funclub-1000.webp` (1000×1414) | Leído a ojo. |
| `CM` | Cartel `img/cartel-malandar-1000.webp` (1000×1414) | Leído a ojo. |
| `GIT <hash>` | Historial de `main` | `git log -p main`. |
| `README:n` | `README.md` de `main`, línea `n` | |
| `BOLOSUR` | https://bolosur.substack.com/p/a-49-la-union-ante-el-caos | Consultada el 2026-12-08 solo para los metadatos. |
| `LT` | https://linktr.ee/what.the.a49 | Consultada el 2026-12-08. |
| `WEB-FUN` | https://funclubsevilla.com/evento/mar-plata-a49/ (ficha del concierto en la web de la sala) | Consultada el 2026-12-10. Enlace dado por el usuario. |
| `WEB-MAL` | https://salamalandar.com/event/a49-sierpes-anthill-eighteen-weeks/ (ficha del concierto en la web de la sala) y https://salamalandar.com/contacto/ | Consultadas el 2026-12-10. Enlace dado por el usuario. |
| `USR` | Indicación del usuario | Registrada en sesiones anteriores; se cita la fecha. |

---

## 1. Banda

| Dato | Valor (literal) | Fuente | Notas |
|---|---|---|---|
| Nombre | `A-49` | WEB:30 (JSON-LD `name`); DOS (todas las páginas); logo `img/logo.jpg` | En los carteles aparece como `A49` (CF, CM). |
| Nombres alternativos | `["A49", "what.the.a49"]` | WEB:31 | Decidido en `GIT d8abd88`, que sustituye a `["A49", "A 49"]` (`GIT 39d0f90`). `A49` está escrito así en CF y CM. `what.the.a49` es el usuario de las redes. **Prohibido:** "A-49 Sevilla", que es la autovía (USR 2026-12-08). |
| Descripción corta (meta, OG, JSON-LD) | `A-49 es una banda de Sevilla formada por seis músicos. Rock alternativo, flamenco y funk.` | WEB:7, WEB:14, WEB:35; géneros, USR 2026-12-26 (antes "funk y punk") | Está en la web desde la primera versión (`GIT 5a34449`). **No está literal en el dossier**: es un resumen del texto de "La banda" (ver duda 1). La bio de LT repite esta misma frase. |
| Descripción de desambiguación | `Banda española de rock alternativo, flamenco y funk de Sevilla, formada por seis músicos (Marina, Javi, Carlos, Jesús, Guille y Nico). En redes: @what.the.a49.` | WEB:36; géneros, USR 2026-12-26 (antes "funk y punk") | Añadida en `GIT d8abd88` con la aprobación del usuario (USR 2026-12-08: vale todo lo que diferencie de la otra A-49 sin cambiar el aspecto). No viene del dossier. |
| Título de la página | `A-49 · Rock alternativo, flamenco y funk desde Sevilla` | USR 2026-12-10 (opción 1 de `docs/textos-pendientes.md`, la recomendada); sustituye a `A-49 · Banda de rock de Sevilla` (WEB:6, WEB:12, WEB:352); géneros, USR 2026-12-26 (antes "funk y punk") | También en `og:title` y en el texto `sr-only` del h1. Conserva "Sevilla" para no confundirse con la autovía ni con la otra A-49. |
| Texto alternativo de la imagen OG | `A-49, rock alternativo, flamenco y funk desde Sevilla` | USR 2026-12-10, con el subtítulo nuevo; antes `A-49, banda de rock de Sevilla` (WEB:21, WEB:24); géneros, USR 2026-12-26 (antes "funk y punk") | |
| `og:site_name` | `A-49` | WEB:13 | |
| Géneros | `["Rock alternativo", "Flamenco", "Funk"]` | USR 2026-12-26, como en el dossier nuevo; antes `["Rock alternativo", "Funk", "Punk"]`, de WEB:37 (JSON-LD); DOS pág. 3: "rock alternativo, funk y punk" | En el texto de Sonido (DOS pág. 5) se citan como influencias el rock progresivo, el metal, el jazz fusion y el funk. No son géneros declarados. |
| Ciudad | Sevilla | DOS pág. 3: "A-49 es una banda de Sevilla"; WEB:38-39 | |
| Región y país | `addressRegion: "Andalucía"`, `addressCountry: "ES"`; "Banda española" | WEB:38, WEB:36 | Añadidos por SEO (`GIT 39d0f90` y `GIT d8abd88`). No los dice el dossier: se deducen de Sevilla. |
| Número de miembros | seis | DOS pág. 3 ("formada por seis músicos") | |
| Origen del proyecto | "El proyecto comenzó cuando Javi y Guille buscaban músicos…" | DOS pág. 3; WEB:361 | No hay año de fundación en ninguna fuente. |
| Instagram | `@what.the.a49` → `https://www.instagram.com/what.the.a49/` | WEB:465, WEB:40; DOS pág. 9 | No se ha podido comprobar el perfil (pide sesión). LT enlaza a `https://www.instagram.com/what.the.a49`. |
| TikTok | `@what.the.a49` → `https://www.tiktok.com/@what.the.a49` | WEB:466, WEB:40; en la web desde `GIT 5a34449` | No está en DOS; sí en DOS-W. Perfil no comprobado. En LT aparece "Tik-Tok" sin URL visible. |
| Linktree | `linktr.ee/what.the.a49` → `https://linktr.ee/what.the.a49` | WEB:467, WEB:483 (botón "Síguenos"), WEB:40 | Añadido el 2026-12-06 (USR, `GIT 39d0f90`). Ni en DOS ni en el resto de la web. |
| Correo | **No se escribe aquí.** Lo genera el script en WEB:502 y se muestra con el botón "Ver correo" (WEB:468). | DOS pág. 9 y DOS-W (escrito en texto); USR 2026-12-08 | Regla: la dirección nunca aparece en el HTML ni en el JSON-LD, porque contiene `a49rockband` y la otra banda A-49 usa @a49rockband (README:54). Estuvo escrito en el HTML y en el JSON-LD desde `GIT 5a34449`/`GIT 143a3d0` hasta que lo quitó `GIT d8abd88`; sigue en el historial de git (ver duda 19). |
| Desambiguación | Otra banda homónima con @a49rockband en redes | README:54; USR 2026-12-08 | LT tiene su propia frase de desambiguación en la bio (no está en la web, ver duda 22). |
| Logo | `img/logo.jpg` (1080×1080) y `img/logo-600.webp` / `img/logo-1080.webp` | WEB:33 (JSON-LD `logo`), WEB:352; DOS pág. 1 | Autoría del dibujo: sin fuente. |
| Web y canonical | `https://whatthea49.vercel.app/` | WEB:16-18, `sitemap.xml`, `robots.txt`, README:20 | Actualizado desde `a49epk.vercel.app` (USR 2026-12-15); dominio propio aplazado (USR 2026-12-06). |
| Licencia del contenido | Todos los derechos reservados | `GIT c8b91b2`: se quitó la GPL-3 y los textos y fotos quedaron sin licencia | |
| Fuentes tipográficas | Bebas Neue y Quicksand, SIL OFL | WEB:91-93 | Decidido mantenerlas (USR 2026-12-06). |

---

## 2. Textos por sección

Copia literal de `main:index.html`; donde hay `<br>` se indica `⏎`. En la columna de cotejo, "= DOS" significa idéntico al dossier original salvo los números del título ("01 - ", "02 - ", …), que se quitaron por regla.

### 2.1 Portada (`#inicio`, WEB:351-354)

| Elemento | Texto literal | Fuente | Cotejo |
|---|---|---|---|
| h1, imagen | logo `img/logo-1080.webp`, con `alt=""` | WEB:352 | DOS pág. 1 trae logo + "DOSSIER DE BANDA". El rótulo se quitó por regla. |
| h1, texto accesible | `A-49 · Banda de rock de Sevilla` | WEB:352 | Ver duda 2. |
| Indicador | `Desliza` | WEB:353 | Texto de interfaz aprobado (USR 2026-11-12). |

> **Dossier nuevo (USR 2026-12-26):** los dos primeros párrafos de La banda, Seis formas y Del ensayo al escenario se publican con los textos de `src/core/content/dossierTexts.ts` mientras el panel siga teniendo los de abajo.

### 2.2 La banda (`#banda`, WEB:356-366)

- **Título** (WEB:359): `La banda` (= DOS pág. 3 "01 - La banda").
- **Párrafo 1** (WEB:361, `p.lead`), = DOS pág. 3:
  > A-49 es una banda de Sevilla formada por seis músicos que fueron encontrando su espacio común entre ensayos, amistad y ganas de experimentar. El proyecto comenzó cuando Javi y Guille buscaban músicos con quienes montar una banda y fue creciendo hasta consolidar una formación de seis integrantes.
- **Párrafo 2** (WEB:362, `p.lead`), = DOS pág. 3:
  > Su sonido combina referencias de rock alternativo, funk y punk, con una actitud abierta a mezclar influencias y a buscar una identidad propia.
- **Foto** (WEB:364): `banda-directo`, con alt `A-49 en directo en la sala Malandar`.

### 2.3 Seis formas de entender la música (`#seis`, WEB:368-377)

- **Título** (WEB:370): `Seis formas de⏎entender la música` (= DOS pág. 4 "02 -  Seis formas de entender la música").
- **Párrafo 1** (WEB:372), = DOS pág. 4:
  > A-49 reúne seis sensibilidades distintas: Marina, Javi, Guille, Jesús, Carlos y Nico aportan ideas y puntos de vista que confluyen en lo que es la banda.
- **Párrafo 2** (WEB:373), = DOS pág. 4:
  > El enfoque de la banda se centra en el aprendizaje, la búsqueda de sonidos nuevos y dejar espacio para que distintas ideas musicales convivan. Enriqueciendo lo que hacemos y dando un soplo de aire fresco a la escena musical.
- **Foto** (WEB:375): `directo-escenario`, con alt `A-49 tocando en el escenario de Malandar`.

### 2.4 Un sonido en construcción (`#sonido`, WEB:378-391)

- **Título** (WEB:381): `Un sonido⏎en construcción` (= DOS pág. 5 "03- Un sonido en construcción").
- **Párrafo 1** (WEB:384, `p.lead`), = DOS pág. 5:
  > En A-49, la música parte de influencias muy distintas: el rock progresivo y el metal conviven con el jazz fusion y el funk.
- **Párrafo 2** (WEB:385), = DOS pág. 5:
  > Cada integrante llega con su propio universo musical. Encontrar un sonido común no consiste en seguir una única referencia, sino en explorar qué ocurre cuando esas influencias se encuentran y armonizan en lo que tiene por ahora la banda.
- **Párrafo 3** (WEB:387), = DOS pág. 5:
  > El resultado es un proyecto abierto al contraste y a la experimentación. No se trata de encajar en una sola etiqueta, sino de descubrir qué surge cuando seis maneras distintas de escuchar música empiezan a tocar juntas.
- **Foto** (WEB:389): `grupo-bosque-sentados`, con alt `Los seis integrantes de A-49 sentados en el bosque`. Es la misma foto que en DOS pág. 5.

### 2.5 Del ensayo al escenario (`#escenario`, WEB:393-427)

- **Título** (WEB:397): `Del ensayo⏎al escenario` (= DOS págs. 6 y 7 "04 - Del ensayo al escenario").
- **Párrafo 1** (WEB:398, `p.lead`), = DOS pág. 6:
  > El ensayo es el espacio donde esas ideas se ponen a prueba y las canciones van tomando forma. Puede ocurrir que la intención de alguien con una idea acabe transformándose en una canción con un propósito totalmente distinto.
- **Párrafo 2** (WEB:399), = DOS pág. 6:
  > El directo es el siguiente paso: compartir ese trabajo con el público y seguir aprendiendo como banda. Nuestra propuesta está en evolución, igual que nuestro sonido.
- **Foto** (WEB:401): `directo-banda`, con alt `A-49 en directo sobre el escenario`. Es la misma foto que en DOS pág. 6.
- **Párrafo de instrumentos** (WEB:404, `p.lead.instruments`), = DOS pág. 7:
  > Las dos guitarras de Javi y Carlos, el ritmo del bajo de Jesús y la batería de Guille, el teclado de Nico y la voz de Marina: seis instrumentos que comparten un mismo espacio sonoro y construyen juntos el sonido de A-49.
- **Retratos**: WEB:406-411 (ver §3).

### 2.6 El primer paso (dentro de `#escenario`, WEB:414-424)

- **Título** (WEB:417): `El primer paso` (= DOS pág. 8 "04 - El primer paso").
- **Fecha y lugar** (WEB:418): `1 de mayo de 2026 · Sala Malandar, Sevilla`, con `datetime="2026-05-01"` (= DOS pág. 8).
- **Párrafo** (WEB:419), = DOS pág. 8:
  > A-49 subió por primera vez a un escenario, en la sala Malandar de Sevilla. Fue el paso de los ensayos y los meses de preparación a compartir el proyecto con el público.
- **Cita** (WEB:420), = DOS pág. 8. Se comprobó el 2026-12-08 que coincide palabra por palabra con una frase de BOLOSUR:
  > “Por el gran apoyo que habían recibido, pero también por el proceso, el aprendizaje y la confirmación de que A-49 ya no era solo una idea que nació entre ensayos y búsquedas improvisadas, sino una banda real que acababa de dar su primer paso sobre un escenario.”
- **Atribución** (WEB:421): `Bolosur, A-49, la unión ante el caos` → `https://bolosur.substack.com/p/a-49-la-union-ante-el-caos`. En DOS la URL lleva `?r=6syd7a&triedRedirect=true`; esos parámetros de seguimiento se quitaron en `GIT 03d2199`.
- **Foto** (WEB:415): `primer-paso-malandar`, con alt `Primer concierto de A-49, en la sala Malandar`. Es la misma foto que en DOS pág. 8.

### 2.7 Conciertos (`#conciertos`, WEB:433-457)

No está en DOS; sí en DOS-W, que se actualizó a partir de la web. Lo pidió el usuario (`GIT 143a3d0` y `GIT 39d0f90`).

| Elemento | Texto | Fuente |
|---|---|---|
| Título | `Conciertos` | WEB:436 |
| Rótulo de próximos | `Próximos conciertos` (el bloque se oculta si no hay ninguno) | WEB:438 |
| Rótulo de anteriores | `Anteriores` | WEB:442 |
| Formato de fecha en la ficha | `4 dic 2026`, `1 may 2026` | WEB:446, WEB:451 |
| Botón | `Entradas` (solo en conciertos futuros) | README:31; WEB:482 |

Los datos de cada concierto están en §4.

### 2.8 Contacto y contratación (`#contacto`, WEB:459-473)

- **Título** (WEB:462): `Contacto y⏎contratación` (= DOS pág. 9 "05 - Contacto y contratación").
- **Párrafo** (WEB:463), = DOS pág. 9:
  > Si quieres conocer nuestra música, organizar una actuación o ponerte en contacto con la banda, puedes encontrarnos aquí.
- **Tarjetas** (WEB:465-468):
  - `Instagram` → `@what.the.a49`
  - `TikTok` → `@what.the.a49`
  - `Linktree` → `linktr.ee/what.the.a49`
  - `Correo electrónico` → botón `Ver correo`

  DOS pág. 9 solo trae Instagram y el correo; TikTok y Linktree son de USR.
- **Foto** (WEB:471): `grupo-bosque-bn`, con alt `A-49 en el bosque, en blanco y negro`. Es la misma foto que en DOS pág. 9.

### 2.9 Cierre (`#cierre`, WEB:475-487)

- **Título** (WEB:479): `Nos vemos en directo`. DOS pág. 10 dice "Gracias"; la pantalla "Gracias" está prohibida por regla. "Nos vemos en directo" es la única excepción aprobada (USR, regla fijada) y está también en DOS-W.
- **Línea del próximo concierto** (WEB:480 + script WEB:546): `D de <mes> de AAAA · <sala> · <ciudad>`. Hoy está oculta porque no hay conciertos futuros.
- **Botones** (WEB:482-483): `Entradas` (oculto si no hay próximo concierto) y `Síguenos`, que lleva al Linktree. Antes era "Síguenos en Instagram"; se cambió el 2026-12-06 (USR, `GIT 39d0f90`).
- **Foto de fondo** (WEB:476): `grupo-bosque-gracias`, con alt `Los integrantes de A-49 de pie en el bosque`. Es la foto de DOS pág. 10, sin el rótulo "Gracias".

### 2.11 Bio corta del EPK (retirada)

Aprobada el 2026-12-10 (opción A de `docs/textos-pendientes.md`) y retirada ese mismo día a petición del usuario ("me parece innecesario"): `/epk` no lleva bios.

### 2.10 Textos de interfaz

| Texto | Uso | Fuente |
|---|---|---|
| `Secciones` | `aria-label` de la navegación lateral | WEB:338 |
| `Inicio`, `La banda`, `Seis formas`, `Sonido`, `Del ensayo al escenario`, `Conciertos`, `Contacto` | Etiquetas de las rayas laterales | WEB:339-345 |
| `Volver al principio` | `aria-label` del botón de volver arriba | WEB:348 |
| `Ver el cartel del concierto en Fun Club` / `… en Sala Malandar` | `aria-label` de cada cartel | WEB:445, WEB:450 |
| `Cartel` / `Cerrar` | Visor de carteles (`dialog`) | WEB:490-491 |
| Meses `enero` … `diciembre` | Línea del cierre | WEB:515 |

---

## 3. Miembros

Nombres: solo el nombre de pila; no hay apellidos en ninguna fuente.

| Orden web | Nombre | Rol, tal como aparece | Foto | Alt actual | Fuentes |
|---|---|---|---|---|---|
| 1 | Marina | `Voz`; en el texto, "la voz de Marina" | `img/retrato-marina-400.webp` / `-800.webp` | `Marina, voz de A-49` | WEB:406; DOS pág. 7 (texto); WEB:42 |
| 2 | Javi | `Guitarra`; en el texto, "Las dos guitarras de Javi y Carlos" | `img/retrato-javi-400.webp` / `-800.webp` | `Javi, guitarra de A-49` | WEB:407; DOS pág. 3 (cofundador: "Javi y Guille buscaban músicos") y pág. 7 |
| 3 | Carlos | `Guitarra` | `img/retrato-carlos-400.webp` / `-800.webp` | `Carlos, guitarra de A-49` | WEB:408; DOS pág. 7 |
| 4 | Jesús | `Bajo`; en el texto, "el ritmo del bajo de Jesús" | `img/retrato-jesus-400.webp` / `-800.webp` | `Jesús, bajo de A-49` | WEB:409; DOS pág. 7 |
| 5 | Guille | `Batería`; en el texto, "la batería de Guille" | `img/retrato-guille-400.webp` / `-800.webp` | `Guille, batería de A-49` | WEB:410; DOS págs. 3 y 7 |
| 6 | Nico | `Teclado` (USR 2026-12-10: "Teclado"); hasta entonces la etiqueta era `Teclados`; en el texto, "el teclado de Nico" | `img/retrato-nico-400.webp` / `-800.webp` | `Nico, teclado de A-49` | WEB:411; DOS pág. 7; foto cambiada en `GIT 91dc838` (USR) |

- **Orden en otras fuentes** (ver duda 10):
  - Texto "Seis formas" (WEB:372, DOS pág. 4): Marina, Javi, Guille, Jesús, Carlos, Nico.
  - JSON-LD `member` (WEB:41-48): Marina, Javi, Carlos, Jesús, Guille, Nico.
  - DOS-W, bajo los retratos: Javi · Guitarra, Carlos · Guitarra, Jesús · Bajo, Guille · Batería, Nico · Teclados, Marina · Voz.
  - DOS pág. 7: los seis retratos sin nombres. El reparto de cada nombre a su foto lo confirmó el usuario (USR 2026-12-06), no el dossier original.
- **Estilo de los retratos:** 4:5 (800×1000). Los archivos están **en color**; el blanco y negro y el color al pasar el ratón los aplica el CSS. Cada `<img>` lleva un ajuste propio `--bn` (brillo y contraste) en WEB:406-411.
- **Instagram de cada miembro** (USR 2026-12-10), sin `@` en los datos; sale bajo el retrato y en el `sameAs` de la persona (AMP-1):

  | Miembro | Instagram |
  |---|---|
  | Marina | `lost.in.entropy` |
  | Javi | `jadver2005` |
  | Carlos | `carlxs.llrn` |
  | Jesús | `usseless_one` |
  | Guille | `okmrwody` |
  | Nico | `nicogespinosa` |

- **Orden de los miembros:** da igual (USR 2026-12-10); se mantiene el de los retratos.
- **Otros roles:** ninguno en la web. El micrófono secundario para casos puntuales va en el rider (USR 2026-12-10).
- **Sin fuente:** bios individuales, apellidos y fecha de incorporación. RF-02 pide "una ficha por miembro": hoy hay nombre, rol, foto e Instagram.

---

## 4. Conciertos

### 4.1 Fun Club, 4 de diciembre de 2026 (anterior)

| Campo | Valor | Fuente | Notas |
|---|---|---|---|
| Fecha | 2026-12-04 | CF ("4 DICIEMBRE", **sin año**); WEB-FUN ("Viernes 4 de diciembre de 2026", "04/12/2026"); WEB:444, WEB:446 (`4 dic 2026`); WEB:61; año en `GIT 143a3d0` | El año lo confirma WEB-FUN. |
| Hora de puertas | 20:30 | CF ("20:30 PUERTAS"); WEB:62 `doorTime` | |
| Hora de inicio | **sin hora** | WEB-FUN: "Inicio: 20:30"; CF: "20:30 PUERTAS" | 20:30 es la hora de puertas (USR 2026-12-10). No hay hora de inicio. |
| Hora de fin | 22:30 (`2026-12-04T22:30+01:00`) | USR 2026-12-10: el segundo concierto duró 2 horas (desde la apertura de puertas) | Sale en el calendario (`.ics`, Google) y en el JSON-LD `endDate`. |
| Sala | `Fun Club` | CF (cabecera "FUN CLUB"); WEB:444, WEB:447, WEB:66 | |
| Dirección | `Alameda de Hércules, 61` (C. P. 41002) | WEB-FUN: "Fun Club Sevilla, Alameda de Hércules, 61, Sevilla"; mapa: "Alameda de Hercules 61, 41002, Casco Antiguo, Sevilla" | Se publica en la ficha, en el JSON-LD (`streetAddress`) y en la ubicación del `.ics`. |
| Enlace al mapa | `https://www.google.com/maps/search/?api=1&query=Fun+Club%2C+Alameda+de+H%C3%A9rcules+61%2C+Sevilla` | Búsqueda de Google Maps con el nombre y la dirección de WEB-FUN | La dirección de la ficha enlaza aquí (RF-04). |
| Ciudad | Sevilla | WEB-FUN; WEB:447 (`data-city`), WEB:66 | No está en CF; la confirma WEB-FUN (duda 6). |
| Bandas | A-49 y Mar de Plata | USR 2026-12-10: "A-49 y Mar de Plata es el orden" | CF y WEB-FUN ponen Mar de Plata primero; manda el usuario (D3). |
| Precio online | 7 € | CF ("7€ ONLINE"); WEB-FUN ("Entradas: 7 €", sin distinguir online y taquilla) | Se muestra en la ficha aunque el concierto haya pasado (USR 2026-12-10). En el JSON-LD `offers` solo van los futuros. |
| Precio en taquilla | 10 € | CF ("10€ TAQUILLA") | Se muestra en la ficha (USR 2026-12-10). |
| URL de entradas | `https://entradium.com/events/concierto-a-49-mar-de-plata` | `GIT 143a3d0` (`data-tickets`, botón Entradas); `GIT f99c38c` (offers) | Ya no está en la web: el concierto es pasado (README:43). |
| Organizador | Las propias bandas | USR 2026-12-10 | El JSON-LD ya no lleva `organizer` (antes, `Fun Club`, deducido del cartel): el modelo solo guarda un organizador externo. |
| Cartel | `img/cartel-funclub-1000.webp` / `-500.webp`, con alt `Cartel del concierto en Fun Club` | WEB:445; WEB:60 | Ilustración de `@33spacioblanco` (USR 2026-12-10), acreditada bajo el cartel. |
| Nombre (JSON-LD) | `A-49 y Mar de Plata en Fun Club` | WEB:58 | |
| Descripción (JSON-LD) | `Concierto de A-49 y Mar de Plata en Fun Club, Sevilla.` | WEB:59, con el orden de bandas del usuario (USR 2026-12-10) | |
| Estado | `EventScheduled` | WEB:64 | No hay fuente de cancelación ni de aplazamiento. |
| Otras fuentes | LT: enlace "4/12 FUN CLUB CON MAR DE PLATA" | LT | Hay grabación del concierto (USR 2026-12-08), sin publicar (ver §7). |

### 4.2 Sala Malandar, 1 de mayo de 2026 (anterior; primer concierto)

| Campo | Valor | Fuente | Notas |
|---|---|---|---|
| Fecha | 2026-05-01 | CM ("1 DE MAYO", **sin año**); WEB-MAL ("FECHA: 1 MAY", sin año); WEB-FUN ("el 1 de mayo de 2026 en la Sala Malandar de Sevilla"); WEB:418; DOS pág. 8 | El año sale de DOS y WEB-FUN. |
| Hora de puertas | 19:30 | CM ("PUERTAS: 19:30"); WEB:76 `doorTime` | |
| Hora de inicio | **sin hora** | WEB-MAL: "HORA: 19:30"; CM: "PUERTAS: 19:30" | 19:30 es la hora de puertas (USR 2026-12-10). |
| Hora de fin | 23:30 (`2026-05-01T23:30+02:00`) | USR 2026-12-10: el primer concierto duró 4 horas (desde la apertura de puertas) | Calendario y JSON-LD `endDate`. |
| Sala | `Malandar Music Club` | USR 2026-12-10; CM (logo); WEB-MAL (título del sitio); Google Maps | Nombre en los datos, la ficha, el JSON-LD y los alt. Los textos literales del dossier y de Bolosur siguen diciendo "sala Malandar" (D2). |
| Dirección | `Calle Torneo, 43` (C. P. 41002) | Google Maps, ficha "Malandar Music Club": "C. Torneo, 43, Casco Antiguo, 41002 Sevilla" (consultada el 2026-12-10 a petición del usuario) | No está en WEB-MAL. |
| Enlace al mapa | `https://www.google.com/maps/search/?api=1&query=Malandar+Music+Club%2C+Calle+Torneo+43%2C+Sevilla` | Búsqueda de Google Maps con el nombre y la dirección | |
| Ciudad | Sevilla | CM ("SEVILLA"); WEB:452; DOS pág. 8 | |
| Bandas | A49, Sierpes, Anthill, Eighteen Weeks | CM, en ese orden; WEB-MAL ("A49 + Sierpes + Anthill + Eighteen Weeks"); WEB:82 `performer`; WEB:73 | |
| Precio online | 6 € | CM ("ONLINE 6€"); WEB-MAL ("y todo por 6€") | Se muestra en la ficha (USR 2026-12-10). |
| Precio en taquilla | 8 € | CM ("TAKILLA 8€"; así, con K, en el cartel) | Se muestra en la ficha (USR 2026-12-10). |
| URL de entradas | `https://entradium.com/events/a49-sierpes-anthill-eighteen-weeks-1-mayo-sala-malandar-music-club` | WEB-MAL (botón "COMPRAR ENTRADAS") | No se publica: el concierto es pasado. |
| Organizador | Las propias bandas | USR 2026-12-10 | Sin `organizer` en el JSON-LD, como en §4.1. |
| Cartel | `img/cartel-malandar-1000.webp` / `-500.webp`, con alt `Cartel del concierto en Malandar Music Club` | WEB:450; WEB:74 | Ilustración de `@33spacioblanco` (USR 2026-12-10), acreditada bajo el cartel. |
| Nombre | `A-49 en Malandar Music Club` | WEB:72 (`A-49 en Sala Malandar`) con el nombre de sala del usuario (USR 2026-12-10) | No nombra a las otras bandas. |
| Descripción (JSON-LD) | `Concierto de A-49, Sierpes, Anthill y Eighteen Weeks en Malandar Music Club, Sevilla.` | WEB:73 | |
| Crónica o prensa | BOLOSUR (ver §5) | WEB:420-421 | |
| Fotos del concierto | `banda-directo`, `directo-escenario`, `primer-paso-malandar` (según su alt) y `directo-banda` (su alt no dice sala) | WEB:364, 375, 415, 401 | Ver duda 14. |

### 4.3 Próximos conciertos

Ninguno. Fuentes: la lista `#gigs-next` está vacía (WEB:439) y no hay ninguno anunciado (USR 2026-12-06).

### 4.4 Discrepancias de conciertos

- **D1. `startDate` = `doorTime` = hora de puertas** (WEB:61-62 y WEB:75-76). Ningún cartel da hora de inicio. Las semillas deben guardar `doors_at` y dejar `starts_at` sin hora o pedírsela al usuario. No se debe copiar la hora de puertas como hora de inicio sin avisar.
- **D2. Nombre de Malandar.**
  - Visible y en DOS: "Sala Malandar".
  - Cartel: "Malandar Music Club".
  - JSON-LD: `location` = "Sala Malandar"; `organizer` y `description` = "Malandar Music Club".
- **D3. Orden de bandas en Fun Club.**
  - Cartel: "Mar de Plata y A49".
  - JSON-LD `description`: "Mar de Plata y A-49".
  - JSON-LD `name`: "A-49 y Mar de Plata".
- **D4. El año no está en ningún cartel.** 2026 sale del texto de DOS (Malandar), de la web y de los commits.
- **D5. La ciudad de Fun Club no está en el cartel.** Solo la dan la web y el JSON-LD.
- **D6. Nombre de la banda en los carteles:** "A49", sin guion.
- **D7. Precios fuera de la web:** solo están en los carteles y en el historial. Hoy no se muestran, por la regla "Conciertos = cartel + fecha + sala + ciudad (+ Entradas si es futuro)".
- **D8.** README:39 explica que `startDate` lleva la hora de puertas. El modelo nuevo separa `starts_at` y `doors_at`, así que conviene corregirlo.

---

## 5. Prensa

| Medio | Título | Subtítulo | Autor (firma) | Fecha | URL | Fuente |
|---|---|---|---|---|---|---|
| Bolosur (Substack) | `A-49, la unión ante el caos` | `El debut de A-49 en la sala Malandar entre expectativas, nervios y aprendizajes` | Bolosur | 20 de mayo de 2026 (la página dice "May 20, 2026") | `https://bolosur.substack.com/p/a-49-la-union-ante-el-caos` | BOLOSUR, consultada el 2026-12-08; WEB:52-53, WEB:421; DOS pág. 8 |

- En el JSON-LD (WEB:49-54) es un `subjectOf` de tipo `CreativeWork`, con `headline` y `publisher` "Bolosur". No lleva fecha: la fecha solo consta en la propia página de Bolosur.
- La cita que usa la web está en el artículo, palabra por palabra (comprobado). No se copia aquí más texto de la reseña.
- La reseña no da créditos de fotos, hora de puertas ni precios.
- No hay más menciones de prensa en ninguna fuente.

---

## 6. Imágenes

No hay metadatos EXIF ni XMP de autor o copyright en ningún archivo, ni en los JPG originales del historial (comprobado con exiftool). **Ninguna foto tiene crédito de fotógrafo conocido.**

| Archivo(s) | Tamaños | Alt actual | Qué muestra (visto) | Dónde está | Crédito |
|---|---|---|---|---|---|
| `img/logo.jpg`, `logo-600.webp`, `logo-1080.webp` | 1080², 600², 1080² | `""` (el texto lo da el `sr-only` del h1) | Ilustración en blanco y negro con rojo: un conejo negro delante de la parte trasera de un coche, con destellos rojos y "A-49" pintado en el asfalto | Portada; JSON-LD `logo` (`/og/logo.jpg`); OG de cada concierto; DOS pág. 1. En la biblioteca del panel es el elemento `logo`, con alt `A-49` (el nombre de la banda; la portada lo pinta con alt vacío) | Sin fuente (autoría del logo) |
| `og-image.jpg` | 1200×630 | `og:image:alt` = `A-49, rock alternativo, flamenco y funk desde Sevilla` (aprobado USR 2026-12-26) | El logo centrado sobre fondo negro | OG y JSON-LD `image` (`/og/web.jpg`). En la biblioteca del panel es el elemento `imagen-compartir`, con ese mismo alt | Sin fuente |
| `favicon.png`, `apple-touch-icon.png` | 64², 180² | — | El logo | Pestaña e icono | Sin fuente |
| `img/banda-directo-{800,1400,2000}.webp` | 16:9 | `A-49 en directo en Malandar Music Club` | Los seis en directo con luz azul; el logo en la pantalla del fondo | La banda (WEB:364); DOS pág. 3 (en círculo) | Sin fuente |
| `img/directo-escenario-{800,1400,1800}.webp` | 16:9 | `A-49 tocando en el escenario de Malandar` | Directo, plano más abierto; teclista a la izquierda | Seis formas (WEB:375); DOS pág. 4 (en franjas) | Sin fuente |
| `img/grupo-bosque-sentados-{800,1400,2000}.webp` | 3:2 | `Los seis integrantes de A-49 sentados en el bosque` | Sesión exterior: los seis sentados sobre una roca, con luz cálida | Sonido (WEB:389); DOS pág. 5 | Sin fuente |
| `img/directo-banda-{800,1400,1800}.webp` | 16:9 | `A-49 en directo sobre el escenario` | Directo; cantante en el centro, focos | Del ensayo al escenario (WEB:401); DOS pág. 6 | Sin fuente |
| `img/retrato-{marina,javi,carlos,jesus,guille,nico}-{400,800}.webp` | 4:5 | `<Nombre>, <rol> de A-49` | Retratos individuales en color, en exterior o bosque. Jesús, con el bajo. | Retratos (WEB:406-411); DOS pág. 7 | Sin fuente. Nico: foto nueva del usuario (`GIT 91dc838`) |
| `img/primer-paso-malandar-{800,1200,1600}.webp` | 16:9 | `Primer concierto de A-49, en Malandar Music Club` | Directo visto desde el público, con dos pantallas con el logo | El primer paso (WEB:415); DOS pág. 8 | Sin fuente |
| `img/cartel-funclub-{500,1000}.webp` | 1000×1414 | `Cartel del concierto en Fun Club` | Cartel ilustrado (conejo rosa, ola) con los datos de §4.1 | Conciertos (WEB:445); JSON-LD | `@33spacioblanco` (USR 2026-12-10) |
| `img/cartel-malandar-{500,1000}.webp` | 1000×1414 | `Cartel del concierto en Malandar Music Club` | Cartel ilustrado (animales, serpiente) con los datos de §4.2 | Conciertos (WEB:450); JSON-LD | `@33spacioblanco` (USR 2026-12-10) |
| `img/grupo-bosque-bn-{600,1100}.webp` | 600×786, 1100×1440 | `A-49 en el bosque, en blanco y negro` | Los seis entre eucaliptos, en blanco y negro y en plano inclinado | Contacto (WEB:471), en círculo; DOS pág. 9 | Sin fuente |
| `img/grupo-bosque-gracias-{800,1400,2000}.webp` | 3:2 | `Los integrantes de A-49 de pie en el bosque` | Los seis de pie en el bosque; uno con baquetas y otros con instrumentos | Cierre (WEB:476); DOS pág. 10 (con "GRACIAS" encima) | Sin fuente |

- **Fotos que están en DOS y no en `img/`:** en la pág. 2 ("Contenidos") hay dos fotos en círculo que la web no usa:
  - tres miembros caminando al aire libre, con otra ropa (parece otra sesión);
  - un directo con luz roja.

  No hay archivo en el repo (duda 15).
- **Historial:** las fotos eran JPG hasta `GIT 03d2199`, que las pasó a WebP. La única foto que se cambió por otra es la de Nico (`GIT 91dc838`). Regla: no cambiar fotos sin que lo pida el usuario.

---

### 6.1 Documentos del EPK

| Archivo | Título | Qué contiene (visto) | Fuente | Notas |
|---|---|---|---|---|
| `media/docs/a49-rider-tecnico.pdf` (1150184 bytes, 4 págs.) | `Rider técnico` (portada del PDF) | Introducción con los seis músicos, listado de 13 canales, envíos de monitores (6 mezclas y alternativa con 4) y plano de escenario | PDF del usuario, USR 2026-12-09 ("deja por ahora como rider este documento") | Copia sin la línea "Contacto:" con el correo de la pág. 4 (USR 2026-12-09). Sin versión ni fecha en la web hasta que el usuario las confirme. Incluye el stage plot; no hay hospitality. |
| `media/docs/a49-dossier.pdf` (15678414 bytes, 10 págs.) | `Dossier de banda` (portada del PDF: "Dossier de Banda") | El dossier DOS completo: los textos de la web (todos coinciden literalmente), fotos, retratos, el primer concierto con la cita de Bolosur y el contacto | PDF del usuario, USR 2026-12-10 ("súbelo si cuadra con la info de la página"); es DOS (`DAHYuPPY8xk`), no DOS-W | Copia con tres cambios, como en el rider: sin la línea del correo de la pág. 9 (regla: ningún correo en los PDF publicados); sin los metadatos de Canva, cuyo autor era un usuario personal; y el enlace a Bolosur sin los parámetros de seguimiento (`?r=…`). Las imágenes no se tocaron. |

## 7. Datos que NO existen todavía

Ninguno de estos datos puede aparecer en la web (ni en menú, rutas, sitemap o JSON-LD) hasta que el usuario lo dé.

| Dato | Estado | Fuente del estado |
|---|---|---|
| Música: lanzamientos, canciones, plataformas, letras | No existe. Hay una grabación del concierto de Fun Club con versión final elegida, pero **no está publicada** ni aprobada para la web. | USR 2026-12-08 |
| Vídeos | No existen en ninguna fuente | — |
| Cifras: oyentes, seguidores, conciertos, entradas | No existen | — |
| Hospitality y versión del rider | El rider técnico ya está aprobado y publicado (§6.1), con el plano de escenario dentro. No hay hospitality. No consta qué versión ni qué fecha tiene el PDF publicado. | USR 2026-12-06, USR 2026-12-09 |
| Textos en inglés | No existen | — |
| Bio corta y bio larga del EPK | No existen como tales. Solo están la meta description (resumen, ver duda 1) y el texto completo de DOS. | — |
| Titular legal (LSSI art. 10): nombre o asociación, NIF, correo | No se publicarán datos personales; solo los de una asociación, si se constituye (duda 24) | Plan §4.9; USR 2026-12-09 |
| Textos legales (aviso legal, privacidad, cookies) | No existen | — |
| Fotógrafos y créditos de fotos | Sin fuente (§6) | — |
| Autoría del logo y de los carteles | **Resuelto:** logo de `@lem0nsoup` y carteles de `@33spacioblanco`, en Instagram. El crédito del cartel sale en su ficha; el del logo, cuando el logo entre en el kit de prensa | USR 2026-12-10 |
| Fotos en alta para el kit de prensa | Solo hay las variantes WebP, de hasta 2000 px. Los JPG originales del historial tienen hasta 2200 px. | `GIT 5a34449` |
| Logo en PNG o vectorial | Solo hay `logo.jpg` 1080² y WebP | — |
| Dossier en PDF | **Publicado (2026-12-10)**: el usuario pasó DOS en PDF y está en «Kit de prensa» de `/epk` (§6.1). DOS-W sigue sin exportar. | USR 2026-12-07, USR 2026-12-09, USR 2026-12-10 |
| Noticias o posts | No existen | — |
| Galerías | Solo las fotos sueltas de §6; no hay galerías por concierto | — |
| Setlists y crónicas propias | No existen | — |
| Próximos conciertos | No hay ninguno anunciado | USR 2026-12-06 |
| Direcciones y mapa de las salas | **Resuelto** (§4.1 y §4.2) | 2026-12-10 |
| Merchandising | LT anuncia "PRE-VENTA DE CAMISETAS A-49"; no hay más datos (ni precio ni enlace) y no está en el alcance | LT |
| MusicBrainz y otros perfiles para `sameAs` | **Decidido (2026-12-11)**: la banda está en MusicBrainz (MBID `58c2f5e1-1116-4437-9e18-99d3e864662a`), pero el usuario prefiere no añadirlo al `sameAs` ni a los datos de la web | USR 2026-12-06, USR 2026-12-11 |
| Correo sin "a49rockband" | Pendiente; hasta entonces, solo con "Ver correo" | USR 2026-12-06 |
| Dominio propio | Aplazado | USR 2026-12-06 |
| Año de formación de la banda | Sin fuente | — |

---

## 8. Dudas y discrepancias para el usuario

1. **Bio corta.** La meta description `A-49 es una banda de Sevilla formada por seis músicos. Rock alternativo, funk y punk.` no está en el dossier: es un resumen. ¿Se puede usar como "bio corta" del EPK (RF-20), o la escribe la banda? El texto de "La banda" del dossier es la única bio larga con fuente. **Pendiente (2026-12-10):** el usuario pide alternativas; propuestas en `docs/textos-pendientes.md`.
2. **Subtítulo "Banda de rock de Sevilla"** (título, og:title, h1 accesible, alt de OG). Está pendiente de decidir desde el 2026-12-06. ¿Se mantiene en la web nueva? **Pendiente (2026-12-10):** el usuario pide algo más original; propuestas en `docs/textos-pendientes.md`.
3. **Hora de inicio de los conciertos** (D1). Los carteles solo dan la hora de puertas (Fun Club 20:30, Malandar 19:30). ¿Se conoce la hora de inicio? Si no, ¿se guarda solo la de puertas y el JSON-LD deja de presentarla como `startDate`? **Novedad (2026-12-10):** las webs de las salas dan esa misma hora como inicio (WEB-FUN "Inicio: 20:30"; WEB-MAL "HORA: 19:30"). ¿Es la hora de puertas o la de inicio? **Resuelta (USR 2026-12-10):** es la hora de puertas; no hay hora de inicio.
4. **Nombre de la sala de Malandar** (D2). ¿Se usa "Sala Malandar" (como en el texto y el dossier) o "Malandar Music Club" (como en el cartel)? ¿Uno visible y el otro como nombre oficial en los datos? **Resuelta (USR 2026-12-10):** "Malandar Music Club".
5. **Orden de bandas en Fun Club** (D3). El cartel pone "Mar de Plata y A49", pero el `name` del JSON-LD pone "A-49 y Mar de Plata". ¿Se respeta el orden del cartel? WEB-FUN también pone Mar de Plata primero (2026-12-10). **Resuelta (USR 2026-12-10):** el orden es A-49 y Mar de Plata.
6. **Ciudad y dirección de Fun Club.** El cartel no dice ciudad. ¿Confirmas Sevilla? ¿Hay dirección de Fun Club y de Malandar para el enlace al mapa (RF-04)? **Fun Club resuelto (WEB-FUN, 2026-12-10):** Sevilla, Alameda de Hércules, 61. **Falta la dirección de Malandar** (WEB-MAL no la da).
7. **Año de los carteles.** Ninguno lo trae. ¿Confirmas 2026 para los dos? **Resuelta (2026-12-10):** WEB-FUN da 2026 para los dos.
8. **Organizador** (JSON-LD `organizer`: "Fun Club", "Malandar Music Club"). Se dedujo del cartel. ¿Fueron ellos los organizadores, o fue una promotora o la propia banda? **Resuelta (USR 2026-12-10):** los organizaron las propias bandas.
9. **Precios en las fichas de conciertos pasados.** Los carteles dan 7/10 € (Fun Club) y 6/8 € (Malandar). Hoy no se muestran. ¿Se guardan en la base de datos solo como histórico, sin mostrarlos? **Resuelta (USR 2026-12-10):** se muestran en la ficha.
10. **Orden canónico de los miembros.** Hay tres órdenes distintos: **Resuelta (USR 2026-12-10):** da igual; se mantiene el de los retratos.
    - texto: Marina, Javi, Guille, Jesús, Carlos, Nico;
    - retratos y JSON-LD: Marina, Javi, Carlos, Jesús, Guille, Nico;
    - DOS-W: Javi, Carlos, Jesús, Guille, Nico, Marina.

    ¿Cuál usan las fichas `/banda/[miembro]`?
11. **Rol de Nico.** La etiqueta dice "Teclados" y el texto del dossier, "el teclado de Nico". Se mantienen literales en cada sitio. ¿Cuál va en su ficha? **Resuelta (USR 2026-12-10):** "Teclado".
12. **Otros roles.** La web solo da un instrumento por persona. ¿Hay coros u otros roles que deban constar en las fichas? Hoy no hay fuente. **Resuelta (USR 2026-12-10):** ninguno en la web; el micrófono secundario para casos puntuales va en el rider.
13. **Fichas de miembro (RF-02).** Solo hay nombre, rol y foto. ¿Habrá bio individual o apellidos? Si no, ¿la ficha por miembro se queda en esos tres datos o no se crea la ruta individual?
14. **Lugar de las fotos de directo.** Los alt dicen Malandar para `banda-directo`, `directo-escenario` y `primer-paso-malandar`; el de `directo-banda` no dice sala. ¿Son las cuatro del 1 de mayo en Malandar? Hace falta saberlo para asignarlas a una galería.
15. **Fotos de la pág. 2 del dossier** (tres miembros paseando y un directo con luz roja). No están en el repo. ¿Se añaden a la web o al kit de prensa? Si es así, faltan los archivos. **Resuelta (USR 2026-12-10):** no hacen falta.
16. **Créditos de las fotos.** No consta ningún fotógrafo, ni de la sesión del bosque, ni de los directos, ni de los retratos. RF-09 pide crédito en las galerías. ¿Quién hizo cada foto? ¿Se puede publicar sin crédito?
17. **Autoría del logo y de los carteles.** ¿Hay que acreditar al ilustrador? ¿Hay permiso para usarlos en el kit de prensa? **Resuelta (USR 2026-12-10):** logo de @lem0nsoup y carteles de @33spacioblanco.
18. **Fecha de la reseña de Bolosur.** Substack da el 20 de mayo de 2026, y la web no la muestra. ¿Se añade a la ficha de prensa (RF-11)? **Resuelta (USR 2026-12-10):** se muestra en `/prensa`.
19. **Correo en el dossier PDF.** DOS y DOS-W escriben la dirección completa. **2026-12-10:** el usuario pasó el PDF de DOS y se publica una copia sin la línea del correo, igual que el rider (§6.1). Si se quiere el correo en el PDF, basta con cambiar la copia. Si el PDF se publica para descargar (RF-21), la dirección quedará accesible en la web, aunque no esté en el HTML. ¿Se acepta, o se quita del PDF?
20. **Grabación de Fun Club.** Existe una versión final del directo. ¿Se publicará? Hasta que lo digas, el módulo de música sigue latente y no aparece. **2026-12-10:** se publicará; falta decidir cómo y dónde.
21. **Rider v7.** ¿Está aprobado para el EPK? Sin aprobación no se publica. **Resuelta (USR 2026-12-09):** se publica el PDF que dio el usuario, sin la línea del correo y sin versión ni fecha (§6.1). Queda por saber si es la v7 y su fecha. **2026-12-10:** sin versión; fecha del rider, la del día en que se dio por bueno (USR: "pon la fecha hoy").
22. **Textos del Linktree.** La bio de Linktree tiene una frase de desambiguación propia y anuncia una preventa de camisetas. Nada de eso está en la web ni en el dossier. ¿Se ignora (es lo que se propone) o se quiere algo en la web?
23. **Datos geográficos añadidos por SEO** ("Banda española", Andalucía, ES). Están publicados y aprobados para desambiguar, pero no vienen del dossier. ¿Se mantienen en el JSON-LD de la web nueva? **Resuelta (USR 2026-12-10):** se mantienen.
24. **Titular legal y textos legales.** Faltan el nombre o la asociación, el NIF si lo hay y el correo de contacto, y hay que aprobar los textos (plan §4.9). **Decidido (USR 2026-12-09):** no se publican datos personales de ningún miembro. La banda no está constituida; las páginas legales con titular quedan desactivadas y solo se activarán con los datos de una asociación, si se constituye.
25. **Textos en inglés.** No existen. Sin ellos no se genera ninguna página en `/en`. ¿Los escribirá la banda? **2026-12-10:** sigue aparcado.
26. **README:39** dice que `startDate` y `doorTime` llevan la hora de puertas. Habrá que corregirlo cuando se separen las dos horas (D8). Es un aviso para el equipo; no hace falta respuesta.
