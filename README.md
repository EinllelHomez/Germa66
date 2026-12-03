# Germa 66 — Sistema de información

**Demo:** https://germa66.onrender.com (plan gratis de Render: la primera carga puede tardar ~1 minuto)

Sistema web de gestión de inventario, pedidos y reportes con login por roles, desarrollado
como proyecto académico en equipo (Fundación Universitaria Konrad Lorenz) sobre un caso de
estudio ficticio: el inventario de armamento, las unidades cyborg, los reinos clientes y los
pedidos del Reino de Germa.

| | |
|---|---|
| **Backend** | Node.js, Express (MVC), JWT, bcrypt, control de acceso por roles |
| **Base de datos** | MySQL en la nube (TiDB Cloud), transacciones |
| **Frontend** | HTML, CSS y JavaScript sin frameworks (SPA) |
| **Reportes** | Motor en C++ ejecutado desde el backend |
| **Calidad** | 47 pruebas automatizadas con `node --test`, trazadas a requerimientos (RF/RNF) |
| **Despliegue** | Render (se publica solo al subir cambios a `main`) y Dockerfile alternativo |

<!-- Capturas: agrega 2–3 imágenes (login, inventario, reportes), por ejemplo:
![Inventario](docs/inventario.png) -->

- **Backend:** Node.js + Express en arquitectura **MVC**, con JWT y control de acceso por roles.
- **Base de datos:** MySQL en la nube con **TiDB Cloud** (ya no hace falta WampServer).
- **Frontend:** HTML, CSS y JavaScript sin build, servido por el mismo backend.
- **Módulo C++:** motor de reportes (carpeta `cpp/`), que el backend ejecuta para calcular los reportes.

**Página publicada:** https://germa66.onrender.com

## Correr el proyecto en el computador

Requisitos: Node.js 20 o superior y conexión a internet (la base está en TiDB Cloud).

1. Crear el archivo de configuración:
   ```bash
   cd backend
   cp .env.example .env
   ```
2. Llenar el `.env` con los datos de conexión de TiDB Cloud (se piden al equipo, no se suben a GitHub):
   ```
   DB_HOST=gateway01.sa-east-1.prod.aws.tidbcloud.com
   DB_PORT=4000
   DB_USER=...
   DB_PASSWORD=...
   DB_NAME=germa66
   DB_SSL=true
   ```
3. Instalar y arrancar:
   ```bash
   npm install
   npm run seed              # crea las tablas, los roles y el Administrador si no existen
   npm start                 # http://localhost:4444
   ```
4. Entrar con el correo y la clave de `ADMIN_EMAIL` / `ADMIN_PASSWORD`.

Otros scripts (dentro de `backend/`):

| Script | Qué hace |
|---|---|
| `npm run dev` | Arranca el servidor y lo reinicia al guardar cambios |
| `npm run init-db` | Solo crea las tablas y los roles (sin usuario Administrador) |
| `npm run seed:demo` | Carga datos de ejemplo (inventario, cyborgs, reinos y pedidos) |
| `npm test` | Corre las pruebas automatizadas |

> También funciona con MySQL local (WampServer): en el `.env` se pone `DB_HOST=localhost`,
> `DB_PORT=3306` y `DB_SSL=false`.

## Pruebas automatizadas

Están en `backend/test/` y se corren con `npm test` (usa el corredor de pruebas de Node, `node --test`).

| Archivo | Requerimientos | Pruebas |
|---|---|---|
| `auth.test.js` | RF-01, RNF-03 | 9 |
| `Inventario.test.js` | RF-04 a RF-06, RNF-04 | 8 |
| `cyborgs.test.js` | RF-07 a RF-09 | 7 |
| `pedidos.test.js` | RF-10 a RF-14 | 13 |
| `reportes.test.js` | RF-15, RF-06, RNF-04 | 10 |

Las pruebas usan una base aparte, **`germa66_test`**, para no tocar los datos reales.
Cada vez que se corren la vacían y la llenan con datos de prueba. Antes de la primera vez
hay que crearla en el SQL Editor de TiDB Cloud:
```sql
CREATE DATABASE germa66_test;
```

## Estructura MVC

```
backend/
  src/
    models/       MODELO: solo SQL; es lo único que toca la base de datos
    controllers/  CONTROLADOR: recibe la petición, valida, llama al modelo, decide la respuesta
    routes/       mapa URL → controlador, con authenticate/authorize (montadas en src/app.js)
    services/     lógica que no es SQL: motorReportes.service.js (ejecuta el motor en C++)
    domain/       catalogos.js: categorías, estados y roles válidos (una sola lista)
    middleware/   authenticate (JWT) y authorize (roles)
    config/       env.js (variables de entorno) y db.js (conexión a MySQL / TiDB y transacciones)
    app.js, server.js
  database/       schema.sql, init.js, seed.js, seed-demo.js
  test/           pruebas con node --test
frontend/         VISTA: la aplicación de una sola página, sin build
  index.html
  css/            tokens · base · componentes · vistas · responsive (en ese orden)
  js/
    main.js       arranque, menú de capítulos y navegación
    core/         api, dom, sesión, formato, movimiento (GSAP/Rough), capítulos y arte
    modelos/      un archivo por recurso: solo llamadas a la API
    componentes/  cabecera, cartel, tabla, avisos, confirmación
    vistas/       una pantalla por archivo: pinta el DOM y maneja sus eventos
  assets/img/     personajes/ y marca/ (WebP optimizados)
cpp/              Motor de reportes en C++ (ver cpp/README.md)
```

Flujo de una petición: `routes` recibe la llamada → revisa permisos con
`middleware/auth.js` → el `controller` decide qué hacer → le pide los datos
al `model` correspondiente (y, si hace falta, usa un `service`) → responde JSON.
En el navegador, cada vista pide sus datos a su `modelo` y pinta el resultado.

Las operaciones que mueven stock (asignar o quitar equipamiento a un cyborg, preparar o
cancelar un pedido) se hacen dentro de una **transacción** (`enTransaccion` en `config/db.js`):
si un paso falla, no se guarda ninguno.

Tablas (`database/schema.sql`): `roles`, `usuarios`, `auditoria_seguridad`, `inventario`,
`cyborgs`, `cyborg_equipamiento`, `reinos_clientes`, `pedidos`, `pedido_items`.

## Módulos

| Módulo | Requerimientos | Qué hace |
|---|---|---|
| Usuarios y seguridad | RF-01 a RF-03 | Login, roles, usuarios y auditoría de accesos |
| Inventario | RF-04 a RF-06 | Armamento, Raid Suits y artefactos, con alerta de stock bajo el mínimo |
| Cyborgs | RF-07 a RF-09 | Registro de unidades y asignación de equipamiento (descuenta stock) |
| Reinos clientes | RF-10 y RF-11 | Registro de reinos y su historial de pedidos |
| Pedidos | RF-12 a RF-14 | Pedidos con ítems y estados: Pendiente → En preparación → Despachado, o Cancelado |
| Reportes | RF-15 | Balance calculado por el motor C++, con filtros por categoría, estado del cyborg, estado del pedido y fechas |

En Pedidos, el stock se descuenta al pasar a **En preparación** y vuelve al inventario
si el pedido se cancela después. Un pedido despachado ya no cambia.

## Roles

| Rol | Acceso |
|---|---|
| **Administrador** | Todo: usuarios, auditoría y todos los módulos operativos |
| **Operativo** | Inventario, cyborgs, clientes, pedidos y reportes |

## API

Todas las rutas (menos el login) requieren el header `Authorization: Bearer <token>`.

| Método | Ruta | Rol |
|---|---|---|
| POST | /api/auth/login | público |
| GET | /api/auth/me | autenticado |
| POST | /api/auth/logout | autenticado |
| GET / POST | /api/users | Administrador |
| PATCH | /api/users/:id | Administrador |
| GET | /api/auditoria | Administrador |
| GET / POST | /api/inventario | Administrador, Operativo |
| PATCH / DELETE | /api/inventario/:id | Administrador, Operativo |
| GET | /api/inventario/:id/asignaciones | Administrador, Operativo |
| GET / POST | /api/cyborgs | Administrador, Operativo |
| PATCH / DELETE | /api/cyborgs/:id | Administrador, Operativo |
| GET / POST | /api/cyborgs/:id/equipamiento | Administrador, Operativo |
| DELETE | /api/cyborgs/:id/equipamiento/:equipId | Administrador, Operativo |
| GET / POST | /api/clientes | Administrador, Operativo |
| PATCH / DELETE | /api/clientes/:id | Administrador, Operativo |
| GET / POST | /api/pedidos (`?estado=`, `?clienteId=`) | autenticado |
| GET | /api/pedidos/:id | autenticado |
| POST | /api/pedidos/:id/items | autenticado |
| DELETE | /api/pedidos/:id/items/:inventarioId | autenticado |
| PATCH | /api/pedidos/:id/estado | autenticado |
| GET | /api/reportes (`?categoria=&estadoCyborg=&estado=&desde=&hasta=`) | Administrador, Operativo |
| GET | /api/catalogos | autenticado |

## Cómo agregar un módulo

Sigue el patrón de los módulos existentes (por ejemplo Inventario), en este orden:
1. `models/<modulo>.model.js`: todas las consultas SQL de ese módulo.
2. `controllers/<modulo>.controller.js`: usa el modelo, valida datos, decide códigos de estado.
3. `routes/<modulo>.routes.js` con `authenticate` y `authorize(...)`.
4. Montar la ruta en `backend/src/app.js`.
5. Si tiene listas de valores cerradas, agregarlas en `domain/catalogos.js`.
6. Frontend: `js/modelos/<modulo>.js` (llamadas a la API) y `js/vistas/<modulo>.js`
   (la pantalla); registrar la vista en `VISTAS` de `js/main.js`.
7. Agregar sus pruebas en `backend/test/`.

## Publicar en Render (link público)

La página está publicada en Render como servicio web de Node, conectado a la rama `main`
del repositorio. Cada vez que se suben cambios a `main`, Render vuelve a publicar solo.

Configuración del servicio:

| Campo | Valor |
|---|---|
| Root Directory | `backend` |
| Build Command | `npm install && g++ -std=c++17 -O2 -I../cpp/include ../cpp/src/*.cpp -o ../cpp/reportes` |
| Start Command | `npm run seed && npm start` |

El Build Command también compila el motor C++ para Linux (`cpp/reportes`); sin esa parte,
la pantalla de Reportes no funciona en Render.

Los datos de conexión **no van en el repositorio**: se ponen en Render, en *Environment*:
`DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`, `DB_SSL=true`, `JWT_SECRET`,
`JWT_EXPIRES_IN`, `ADMIN_EMAIL` y `ADMIN_PASSWORD`. El puerto (`PORT`) lo pone Render.

En el plan gratis, la página se "duerme" tras 15 minutos sin uso y tarda cerca de
1 minuto en volver a abrir.

> El `Dockerfile` de la raíz es una alternativa para publicar con Docker; hace lo mismo
> (instala, compila el motor C++ y arranca). Render no lo usa con la configuración actual.

## Módulo C++ (motor de reportes)

Calcula el stock por categoría, los ítems bajo el mínimo, el ítem más crítico, los cyborgs
por estado y los pedidos por estado. El backend exporta los datos a CSV, ejecuta el motor
y recibe el resultado en JSON. Detalles del diseño y la compilación por línea de comandos
(`make run` o `g++`) en [`cpp/README.md`](cpp/README.md).

- En **Windows** el backend usa `cpp/Reportes.exe` (ya está compilado en el repositorio).
- En **Linux** (Render) usa `cpp/reportes`, que se compila con g++ en el Build Command.

### Compilar en Windows con Dev-C++

Solo hace falta si se va a **editar** el código C++. El instalador está en el repositorio
(`C++ Instalador/`). Después de instalarlo:

1. **Crear un proyecto nuevo.** En Dev-C++: *File → New → Project...*
2. **Elegir el tipo de proyecto.** Selecciona *Console Application*, marca *C++* y en
   *Name* escribe `Reportes`. Clic en *OK*.
3. **Guardarlo dentro de `cpp/`.** Navega a la carpeta del proyecto Germa66 y guárdalo
   dentro de `cpp/` (como `Reportes.dev`).
4. **Borrar el archivo de ejemplo.** Dev-C++ abre un `main.cpp` con un "Hello World".
   Borra todo su contenido (Ctrl+A, Suprimir).
5. **Agregar los `.cpp` de `src/`.** En el panel *Project*, clic derecho sobre `Reportes`
   → *Add to Project...*, ve a `cpp/src/` y selecciona (Ctrl+clic) `ArmamentoPesado.cpp`,
   `MotorReportes.cpp`, `RecursoMilitar.cpp` y `TrajeCombate.cpp`. Clic en *Abrir*.
6. **Pegar el `main.cpp` real.** Abre `cpp/src/main.cpp`, copia todo su contenido y pégalo
   en el `main.cpp` vacío de Dev-C++. Guarda con Ctrl+S.
7. **Indicar la carpeta de los `.h`.** *Project → Project Options → Directories →
   Include Directories*, clic en *(...)*, selecciona `cpp/include/`, *Add* y *OK*.
8. **Compilar.** *Execute → Compile* (F9). Debe decir *Compiling successful* sin errores.
   El ejecutable debe quedar como `cpp/Reportes.exe`, que es donde lo busca el backend.

Si salen advertencias (pero no errores): *Project → Project Options*, pestaña *Compiler*,
opción *Language Standard* → *ISO C++17 (-std=c++17)*, y volver a compilar con F9.

## Convenciones de nombres

- **Estructura y términos técnicos en inglés:** carpetas y capas (`controllers`, `routes`,
  `models`, `middleware`, `services`) y acciones genéricas (`list`, `create`, `update`).
- **Dominio del negocio en español:** entidades y reglas propias de Germa 66
  (`cliente`, `inventario`, `cyborg`, `pedido`, `auditoria`, `reportes`).
- **Interfaz en español:** todos los textos y mensajes que ve el usuario.
