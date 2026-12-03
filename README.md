# ⚽ FútbolStats — Liga 1 de Fútbol Peruano

Sistema distribuido para la gestión deportiva y generación en tiempo real de estadísticas y tabla de posiciones de la **Liga 1 del Fútbol Peruano**, desarrollado con una arquitectura de microservicios usando **Java 21**, **Spring Boot**, **Spring Cloud (Eureka, Gateway, LoadBalancer)** y **MySQL**.

---

## 🏛️ Arquitectura del Sistema

El ecosistema desacopla los dominios en 5 componentes independientes que se comunican entre sí, más un módulo de despliegue y balanceo en [`demo-loadbalancer/`](./demo-loadbalancer/README.md):

```
[ Cliente / Postman / Navegador Web ]
                  │
                  ▼  (Puerto 8080)
      ┌─────────────────────────┐
      │    Pasarela-Gateway     │ ── Consulta registro ──┐
      └─────────────────────────┘                        │
         │           │           │                       ▼
         │           │           │               ┌────────────────┐
         │           │           │               │ Servidor-Eureka│ (Puerto 8760)
         ▼           ▼           ▼               └────────────────┘
    Servicio01  Servicio02  Servicio03           (Directorio de servicios)
     (:8761)     (:8762)     (:8763)
    (Equipos)   (Partidos)  (Tabla & UI)
         │           │           │
         └───────────┴───────────┴───▶ Base de Datos MySQL [sistema]
```

### Componentes

| Componente | Puerto | Rol | Descripción |
| :--- | :---: | :--- | :--- |
| **`Servidor-Eureka`** | `8760` | Service Discovery | Directorio central y monitoreo de salud (*Heartbeat*) de microservicios con Netflix Eureka. |
| **`Pasarela-Gateway`** | `8080` | API Gateway | Punto de entrada único, enrutamiento, balanceo `lb://Servicio01` y filtro de tráfico consecutivo. |
| **`Servicio01`** | `8761` | Microservicio de Negocio | CRUD completo de clubes de fútbol (tabla `equipos`), con soporte para múltiples réplicas (`Servicio01-A` / `Servicio01-B`) y cabecera `X-Instancia`. |
| **`Servicio02`** | `8762` | Microservicio de Negocio | Registro y consulta de partidos y marcadores (tabla `partidos`). |
| **`Servicio03`** | `8763` | Microservicio Analítico & UI | Algoritmo de cálculo de la tabla de posiciones, resumen y servidor de vistas web. |

---

## 🚀 Cómo Ejecutar el Proyecto

Descomprima el archivo ZIP del proyecto y abra una terminal PowerShell en la carpeta raíz `Liga1-peruana-futbol`. Existen **tres formas** de poner en marcha el sistema:

### Opción 1: Ejecución completa en un solo equipo con Docker (Recomendado)

Incluye MySQL 8.4 preinicializado, Eureka, Gateway, dos réplicas de `Servicio01` (`Servicio01-A` y `Servicio01-B`), `Servicio02` y `Servicio03`.

1. **Requisitos:** Tener instalado y en ejecución **Docker Desktop** (motor Linux y Compose). No requiere instalar Java, Maven ni MySQL manualmente.
2. **Generar variables de entorno locales** (en la raíz del proyecto):
   ```powershell
   powershell -NoProfile -ExecutionPolicy Bypass -File demo-loadbalancer/scripts/New-DemoEnv.ps1
   ```
   *(También puede copiar [`demo-loadbalancer/.env.example`](./demo-loadbalancer/.env.example) a `demo-loadbalancer/.env` y reemplazar las contraseñas).*
3. **Construir y levantar el sistema completo:**
   ```powershell
   docker compose --env-file demo-loadbalancer/.env -f demo-loadbalancer/compose.yaml --profile sistema-completo up -d --build --wait
   ```
4. **Ingresar al sistema:** abrir **[http://localhost:8080/](http://localhost:8080/)** en el navegador (y **[http://localhost:8760/](http://localhost:8760/)** para ver Eureka).
5. **Detener conservando los datos** *(no usar `-v` para mantener el volumen de MySQL)*:
   ```powershell
   docker compose --env-file demo-loadbalancer/.env -f demo-loadbalancer/compose.yaml --profile sistema-completo down
   ```

Para ver pruebas automatizadas y detalles de la colección Postman, consulte [`demo-loadbalancer/README.md`](./demo-loadbalancer/README.md) y [`demo-loadbalancer/postman/README.md`](./demo-loadbalancer/postman/README.md).

---

### Opción 2: Despliegue distribuido en 3 laptops en red local (LAN)

Permite repartir los servicios en tres equipos conectados a la misma red Wi-Fi o Ethernet utilizando [`demo-loadbalancer/compose.lan.yaml`](./demo-loadbalancer/compose.lan.yaml):

| Equipo | Perfil Compose | Servicios y puertos TCP |
| :--- | :---: | :--- |
| **Laptop A** | `laptop-a` | `mysql` (`3306`), `eureka` (`8760`), `gateway` (`8080`) |
| **Laptop B** | `laptop-b` | `servicio01-a` (`8761`), `servicio02` (`8762`) |
| **Laptop C** | `laptop-c` | `servicio01-b` (`8761`), `servicio03` (`8763`) |

#### 1. Preparación común en las 3 laptops
Descomprima la carpeta del proyecto en cada equipo, abra PowerShell en la raíz y consulte la IPv4 local de cada laptop:

```powershell
Get-NetIPAddress -AddressFamily IPv4 |
  Where-Object { $_.InterfaceAlias -match 'Wi-Fi|Ethernet' -and $_.IPAddress -notlike '169.254.*' } |
  Select-Object InterfaceAlias, IPAddress
```

Copie la plantilla [`demo-loadbalancer/.env.lan.example`](./demo-loadbalancer/.env.lan.example) a `demo-loadbalancer/.env.lan`:

```powershell
Copy-Item demo-loadbalancer/.env.lan.example demo-loadbalancer/.env.lan
```

Edite `demo-loadbalancer/.env.lan` en las tres laptops con las IPv4 reales (`LAPTOP_A_IP`, `LAPTOP_B_IP`, `LAPTOP_C_IP`), manteniendo `MYSQL_DATABASE=sistema`, `MYSQL_USER=liga1_demo`, una misma `MYSQL_PASSWORD` compartida en A, B y C, y `MYSQL_ROOT_PASSWORD` en Laptop A.

#### 2. Orden de arranque (`A → B → C`)

- **En Laptop A** *(iniciar primero y esperar estado `healthy`)*:
  ```powershell
  docker compose --env-file demo-loadbalancer/.env.lan -f demo-loadbalancer/compose.lan.yaml --profile laptop-a up -d --build --wait
  ```
  > **Nota de red para Laptop A:** Si su red Wi-Fi o hotspot utiliza el rango `172.20.x.x`, puede coincidir con la subred bridge asignada automáticamente por Docker e impedir que el Gateway alcance a B o C. En ese caso, agregue `-f demo-loadbalancer/compose.lan.red-a.yaml` al comando de Laptop A:
  > ```powershell
  > docker compose --env-file demo-loadbalancer/.env.lan -f demo-loadbalancer/compose.lan.yaml -f demo-loadbalancer/compose.lan.red-a.yaml --profile laptop-a up -d --build --wait
  > ```

- **En Laptop B** *(cuando A responda `healthy` y `http://<IP_LAPTOP_A>:8760/eureka/apps` devuelva HTTP 200)*:
  ```powershell
  docker compose --env-file demo-loadbalancer/.env.lan -f demo-loadbalancer/compose.lan.yaml --profile laptop-b up -d --build --wait
  ```

- **En Laptop C** *(cuando `Servicio01-A` y `Servicio02` figuren `UP` en Eureka)*:
  ```powershell
  docker compose --env-file demo-loadbalancer/.env.lan -f demo-loadbalancer/compose.lan.yaml --profile laptop-c up -d --build --wait
  ```

#### 3. Firewall y acceso en red local
- Si el Firewall de Windows (especialmente en redes marcadas como *Pública*) bloquea conexiones entrantes entre laptops, habilite los puertos TCP correspondientes en PowerShell como Administrador:
  - **Laptop A:** `3306, 8760, 8080` desde las IPs de B y C.
  - **Laptop B:** `8761, 8762` desde las IPs de A y C.
  - **Laptop C:** `8761, 8763` desde la IP de A.
- Si alguna laptop cuenta con un antivirus con cortafuegos propio (por ejemplo, Norton Smart Firewall, ESET o McAfee), verifique que permita el tráfico entrante en esos puertos.
- Una vez los 5 servicios figuren `UP` en `http://<IP_LAPTOP_A>:8760/`, acceda al portal web completo desde cualquiera de los equipos en **`http://<IP_LAPTOP_A>:8080/`**.
- Para apagar conservando la base de datos *(sin `-v`)*, ejecute en cada laptop:
  ```powershell
  docker compose --env-file demo-loadbalancer/.env.lan -f demo-loadbalancer/compose.lan.yaml --profile <laptop-a|laptop-b|laptop-c> down
  ```

---

### Opción 3: Ejecución local tradicional (Java 21 + MySQL)

1. **Requisitos previos:**
   * **Java 21 LTS**
   * **MySQL 8.x** en el puerto `3306`
   * Ejecutar el script [`Servicio01/script_sistema_bd.sql`](./Servicio01/script_sistema_bd.sql) en MySQL para crear el esquema `sistema` con los datos iniciales de prueba.
   * Configurar `DB_USERNAME` y `DB_PASSWORD` como variables de entorno en las terminales de `Servicio01`, `Servicio02` y `Servicio03`.
2. **Secuencia de arranque** (abrir 5 terminales en la carpeta raíz):
   ```powershell
   # 1. Servidor Eureka (Iniciar primero)
   cd Servidor-Eureka; .\mvnw.cmd spring-boot:run

   # 2. Servicio01 (Gestión de Equipos)
   cd Servicio01; .\mvnw.cmd spring-boot:run

   # 3. Servicio02 (Registro de Partidos)
   cd Servicio02; .\mvnw.cmd spring-boot:run

   # 4. Servicio03 (Tabla de Posiciones y UI)
   cd Servicio03; .\mvnw.cmd spring-boot:run

   # 5. Pasarela-Gateway (Iniciar al final)
   cd Pasarela-Gateway; .\mvnw.cmd spring-boot:run
   ```

---

## 📡 Catálogo de Endpoints (vía Gateway `:8080`)

### 🏆 Equipos (`Servicio01`)
* `GET /api/equipos` — Listar todos los clubes.
* `GET /api/equipos/{id}` — Consultar club por ID.
* `POST /api/equipos` — Registrar nuevo club (`{ "nombre": "...", "ciudad": "...", "estadio": "..." }`).
* `PUT /api/equipos/{id}` — Actualizar club existente.
* `DELETE /api/equipos/{id}` — Eliminar club.

### ⚽ Partidos (`Servicio02`)
* `GET /api/partidos` — Listar todos los partidos.
* `GET /api/partidos?jornada={num}` — Filtrar partidos por fecha/jornada.
* `GET /api/partidos/{id}` — Consultar partido por ID.
* `POST /api/partidos` — Registrar resultado (`{ "equipoLocal": "...", "equipoVisitante": "...", "golesLocal": 2, "golesVisitante": 1, "fecha": "2026-03-01", "jornada": 1 }`).
* `PUT /api/partidos/{id}` — Modificar resultado de partido.
* `DELETE /api/partidos/{id}` — Eliminar partido.

### 📊 Tabla de Posiciones y Estadísticas (`Servicio03`)
* `GET /api/tabla-posiciones` — Obtener la tabla clasificada (Puntos, DG, GF).
* `GET /api/partidos-resumen` — Resumen cronológico ordenado por jornada.

---

## 🛡️ Control de Tráfico Consecutivo (Rate Limiting)

Implementado en `Pasarela-Gateway` a través de [`ConsecutiveEndpointLimitFilter`](./Pasarela-Gateway/src/main/java/com/example/Pasarela_Gateway/ConsecutiveEndpointLimitFilter.java):
* **Regla:** Se permite un máximo de **2 peticiones consecutivas** hacia el mismo endpoint por cliente.
* **Bloqueo:** A la **3ra petición consecutiva** hacia el mismo endpoint, el Gateway rechaza la petición con código **`HTTP 429 Too Many Requests`**.
* **Desbloqueo:** Al cambiar a otro endpoint o tras 30 segundos de inactividad, el conteo se reinicia automáticamente.

---

## 🌐 Vistas Web en el Navegador

* **Portal Principal:** [http://localhost:8080/](http://localhost:8080/) o `/index.html`
* **Dashboard:** [http://localhost:8080/dashboard.html](http://localhost:8080/dashboard.html)
* **Gestión de Equipos:** [http://localhost:8080/equipos.html](http://localhost:8080/equipos.html)
* **Registro de Partidos:** [http://localhost:8080/registro.html](http://localhost:8080/registro.html)
* **Tabla de Posiciones:** [http://localhost:8080/tabla.html](http://localhost:8080/tabla.html)
* **Acerca del Sistema:** [http://localhost:8080/acerca.html](http://localhost:8080/acerca.html)
* **Monitoreo Eureka:** [http://localhost:8760/](http://localhost:8760/)

---

## 📄 Documentación Técnica Completa

En la raíz del proyecto se incluyen los manuales formales detallados:
* 📕 **[`Documentacion_Sistema_Liga1.pdf`](./Documentacion_Sistema_Liga1.pdf)** (Versión PDF lista para imprimir/presentar).
* 📘 **[`Documentacion_Sistema_Liga1.docx`](./Documentacion_Sistema_Liga1.docx)** (Versión Word editable).
