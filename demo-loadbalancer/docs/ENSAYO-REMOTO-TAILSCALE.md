# Guía 1 — Ensayo remoto desde casa con Tailscale

> **Cuándo usar esta guía:** Únicamente para el **ensayo remoto desde casas distintas** mediante la red privada de Tailscale (`100.x.y.z`). Para la presentación presencial en una misma red local Wi-Fi/Ethernet, usar [DESPLIEGUE-LAN.md](./DESPLIEGUE-LAN.md).

Despliegue distribuido con [compose.lan.yaml](../compose.lan.yaml) (`liga1-lan-demo`), volumen independiente `liga1-lan-demo_mysql-lan-data` y esquema MySQL **`sistema`**.

---

## Ensayo parcial con dos laptops (A y B)

Daniel ejecuta `laptop-a` con MySQL, Eureka y Gateway. Alexis ejecuta `laptop-b` con Equipos (`Servicio01-A`) y Partidos (`Servicio02`). Usen este recorrido cuando la laptop C no esté disponible.

### 1. Preparar A y B

**Paso manual.** En ambos equipos, abran Docker Desktop, usen el mismo commit de `implementacion-liga1-lan` y ejecuten los comandos desde la raíz del repositorio. Si falta `demo-loadbalancer/.env.lan`, créenlo a partir de `demo-loadbalancer/.env.lan.example`. Mantengan los puertos de ejemplo para usar los comandos de abajo tal como están.

- `LAPTOP_A_IP` y `LAPTOP_B_IP` deben contener las IPv4 reales de Tailscale, iguales en ambas copias. Para este ensayo, asignen a `LAPTOP_C_IP` el mismo valor que a `LAPTOP_A_IP`. Compose exige esa variable al leer el archivo y el perfil C queda apagado.
- Usen el mismo `MYSQL_USER` y `MYSQL_PASSWORD` de aplicación en A y B. Conserven la contraseña root real en A. B puede dejar el valor de ejemplo de `MYSQL_ROOT_PASSWORD`.

**Pegar el bloque completo.** En cada laptop, escriban la IPv4 de A y B cuando PowerShell la solicite. Mantengan abierta esa sesión para las pruebas.

```powershell
$ipA = Read-Host 'IPv4 Tailscale de A'
$ipB = Read-Host 'IPv4 Tailscale de B'
$gatewayUrl = "http://${ipA}:8080"
```

### 2. Arrancar A y después B

**Ejecutar en A.** Esperar a que los tres servicios estén `healthy` antes de avisar a Alexis. Si la demo local ocupa `8080` o `8760`, ciérrenla primero conservando su volumen.

```powershell
docker compose --env-file demo-loadbalancer/.env.lan -f demo-loadbalancer/compose.lan.yaml --profile laptop-a up -d --build --wait --wait-timeout 240
```

**Ejecutar una línea a la vez en B**, después del aviso de A. Ambos resultados deben mostrar `TcpTestSucceeded : True`.

```powershell
Test-NetConnection $ipA -Port 3306
Test-NetConnection $ipA -Port 8760
```

**Ejecutar en B** cuando ambos puertos respondan. Avisar a Daniel cuando los dos servicios queden `healthy`.

```powershell
docker compose --env-file demo-loadbalancer/.env.lan -f demo-loadbalancer/compose.lan.yaml --profile laptop-b up -d --build --wait --wait-timeout 240
```

### 3. Comprobar el registro y el enrutamiento desde A

**Paso manual.** Abrir en el navegador la IP de A en el puerto `8760`. En Eureka, comprobar que `SERVICIO01` (`Servicio01-A`) y `SERVICIO02` están `UP` y anuncian la IP de B. Guardar una captura.

**Ejecutar en A.** Consultar Equipos por el Gateway. Esperar HTTP `200` y `X-Instancia: Servicio01-A`. Si Eureka ya muestra el servicio y el Gateway aún no responde, esperar unos segundos y repetir este GET. Si sigue fallando, comprobar desde A los puertos `8761` y `8762` de B con `Test-NetConnection`.

```powershell
curl.exe -sS -D - -o NUL "$gatewayUrl/api/equipos"
```

Este resultado demuestra que el Gateway en A atendió la solicitud mediante Equipos en B. La prueba entre ambas réplicas se ejecuta cuando esté disponible C.

### 4. Registrar y consultar un partido desde A

**Pegar el bloque completo una sola vez en A.** Debe aparecer `HTTP 201` al registrar y `HTTP 200` al consultar el mismo ID y marcador. Esto demuestra el flujo Gateway (A) → Partidos (B) → MySQL (A).

```powershell
$matchId = $null
$payload = '{"equipoLocal":"Universitario","equipoVisitante":"Alianza Lima","golesLocal":3,"golesVisitante":0,"fecha":"2026-02-22","jornada":4}'
$created = Invoke-WebRequest "$gatewayUrl/api/partidos" -Method Post -ContentType 'application/json' -Body $payload -UseBasicParsing -TimeoutSec 10 -ErrorAction Stop
$matchId = ($created.Content | ConvertFrom-Json).id
if ($created.StatusCode -ne 201 -or $matchId -le 0) { throw 'El registro no devolvió HTTP 201 con un ID válido.' }
Write-Output "Registro: HTTP 201 | ID $matchId"
$response = Invoke-WebRequest "$gatewayUrl/api/partidos/$matchId" -UseBasicParsing -TimeoutSec 10 -ErrorAction Stop
$partido = $response.Content | ConvertFrom-Json
if ($response.StatusCode -ne 200 -or $partido.id -ne $matchId -or $partido.golesLocal -ne 3 -or $partido.golesVisitante -ne 0) { throw "La consulta no confirmó el marcador del ID $matchId." }
Write-Output "Consulta: HTTP 200 | ID $matchId | Universitario 3-0 Alianza Lima"
```

**Paso manual.** Guardar la salida de HTTP `201` y `200` como evidencia. Si el bloque falla después del POST, revisar el ID o el listado antes de repetirlo para evitar duplicados.

**Pegar el bloque completo en la misma sesión de A**, después de verificar que el ID corresponde al partido de prueba. Eliminar solo ese registro. El resultado esperado es `204`.

```powershell
if (-not $matchId -or $matchId -le 0) { throw 'Falta el ID del partido de prueba.' }
(Invoke-WebRequest "$gatewayUrl/api/partidos/$matchId" -Method Delete -UseBasicParsing -TimeoutSec 10 -ErrorAction Stop).StatusCode
```

**Alcance del ensayo.** Con A y B se comprueban el registro en Eureka, el enrutamiento a Equipos y la escritura y lectura de un marcador entre laptops. La serie de Postman con dos réplicas y la actualización de la tabla se comprueban con el recorrido A → B → C que sigue abajo.

---

## Demostración breve con tres laptops (5 a 9 minutos)

**Antes de empezar.** Para el ensayo, usen las IPv4 de Tailscale. Completen el arranque **A → B → C** y las comprobaciones de red descritas más abajo. Dejen abiertos Eureka y Postman en C. Preparen el entorno de Postman con la URL del Gateway de A, seleccionen la carpeta **02 - Serie de balanceo** y completen el calentamiento hasta ver ambas réplicas. Mantengan abierta la sesión PowerShell de C con `$gatewayUrl` cargada.

| Tiempo | Quién | Qué mostrar |
| --- | --- | --- |
| 0:00–1:00 | A explica y C comparte pantalla | Mostrar en Eureka `Servicio01-A` en B y `Servicio01-B` en C, ambas `UP`. Señalar dónde corren el Gateway, MySQL y los servicios de Partidos y Tabla. |
| 1:00–2:30 | C | Lanzar la [serie preparada en Postman](#3-serie-de-12-get-en-postman-desktop-runner). Mostrar una sola URL, **12 respuestas HTTP 200** y al menos una respuesta de cada réplica según `X-Instancia`. |
| 2:30–5:00 | C | Ejecutar el [bloque del marcador](#4-registrar-un-marcador-y-comprobar-la-tabla). Mostrar **HTTP 201**, el ID que ya aparece en el resumen y **+3 puntos** para Universitario. Explicar que Partidos guarda en MySQL y que Tabla consulta a Partidos a través de Eureka. |

**Si hay tiempo hasta el minuto 9**, abrir el portal o mostrar la línea del log de `Servicio03 → Servicio02`. El [reinicio de MySQL y la limpieza](#5-persistencia-y-limpieza) se hacen fuera del tiempo de exposición. Si van a verificar persistencia, conservar el ID hasta terminar esa comprobación.

---

## Requisitos por integrante

- **Laptop A — Daniel:** Git, Docker Desktop (motor Linux y Compose activos) y Tailscale.
- **Laptop B — Equipos y Partidos:** Git, Docker Desktop (motor Linux y Compose activos) y Tailscale.
- **Laptop C — Equipos, Tabla de Posiciones y pruebas:** Git, Docker Desktop (motor Linux y Compose activos), Tailscale y **Postman Desktop**. *(Node.js y npm solo se necesitan si se usa la alternativa opcional por CLI con Newman al final de la guía.)*

---

## Puertos requeridos (origen → destino)

| Rol | Integrante / Laptop | Perfil Compose | Servicios y puertos publicados |
| --- | --- | --- | --- |
| **A** | Laptop A — Daniel | `laptop-a` | `mysql` (`3306`), `eureka` (`8760`), `gateway` (`8080`) |
| **B** | Laptop B — Equipos y Partidos | `laptop-b` | `servicio01-a` (`Servicio01-A`, `8761`), `servicio02` (`8762`) |
| **C** | Laptop C — Equipos, Tabla y pruebas | `laptop-c` | `servicio01-b` (`Servicio01-B`, `8761`), `servicio03` (`8763`) + Postman Desktop |

| Origen | Destino | Puerto TCP | Propósito |
| --- | --- | :---: | --- |
| Laptop B y Laptop C | Laptop A | `3306` | Conexión JDBC de `Servicio01-A`, `Servicio02` y `Servicio01-B` al esquema `sistema` |
| Laptop B y Laptop C | Laptop A | `8760` | Registro, heartbeat y descubrimiento en `Servidor-Eureka` |
| Laptop C | Laptop A | `8080` | Peticiones de Postman Desktop / PowerShell / Navegador al `Pasarela-Gateway` |
| Laptop A | Laptop B | `8761` | Enrutamiento `lb://Servicio01` y `/equipos.html` hacia `Servicio01-A` |
| Laptop A y Laptop C | Laptop B | `8762` | Enrutamiento de Gateway y consultas `Servicio03 → Servicio02` vía Eureka |
| Laptop A | Laptop C | `8761` | Enrutamiento `lb://Servicio01` hacia `Servicio01-B` |
| Laptop A | Laptop C | `8763` | Enrutamiento de `/api/tabla-posiciones`, `/api/partidos-resumen` y portal web |

> **Regla de red:** **No** reenviar puertos en el router doméstico. Si el Firewall de Windows bloquea conexiones sobre Tailscale, limitar cada regla exclusivamente a las IPv4 de Tailscale de las otras laptops y a los puertos indicados.

---

## Puntos de coordinación A → B → C

1. **A → B:** Daniel crea la red en Tailscale, invita a B y C, reúne las tres IPv4 (`100.x.y.z`), levanta `laptop-a` y **avisa a B** cuando `mysql`, `eureka` y `gateway` estén `healthy`.
2. **B → C:** B comprueba acceso a A, levanta `laptop-b`, confirma `Servicio01-A` y `Servicio02` en estado `UP` en Eureka con la IP y puertos de B, y **avisa a C**.
3. **C → A:** C comprueba acceso a A y B, levanta `laptop-c`, confirma sus servicios en Eureka y **avisa a A** para validar que A alcanza a B y C.
4. **C (pruebas) ↔ A (reinicio MySQL):** C ejecuta el calentamiento, la serie de 12 GET en Postman Desktop, el registro del partido y avisa a **A** para reiniciar MySQL; cuando **A** confirma MySQL `healthy`, **C** valida la persistencia por ID y limpia el registro de prueba.

---

## Laptop A — Daniel (MySQL, Eureka y Gateway)

### 1. Crear la red privada en Tailscale y confirmar las tres laptops

**Paso manual.** Instalar **Git**, **Docker Desktop** (motor Linux activo) y **Tailscale**. Iniciar sesión en Tailscale con tu propia cuenta, abrir la consola de administración de Tailscale (`Users` / `Machines` → `Invite users`), invitar a los integrantes de **Laptop B** y **Laptop C** con **sus propias cuentas** y esperar a que acepten.

**Ejecutar una línea a la vez.** Verificar que las tres laptops aparecen conectadas (`Connected` / `idle`) y obtener la IPv4 de Tailscale de A (`100.x.y.z`):

```powershell
tailscale status
```
*Resultado esperado:* filas visibles para Laptop A, Laptop B y Laptop C en la misma tailnet.

**Ejecutar una línea a la vez.** Consultar la IPv4 de Tailscale de Laptop A:

```powershell
tailscale ip -4
```
*Resultado esperado:* una dirección `100.x.y.z`. Compártela con B y C junto con las IPv4 que ellos te envíen.

### 2. Obtener el código en Laptop A

- **Si partes de cero:**

**Ejecutar una línea a la vez.** Clonar el repositorio en la rama `implementacion-liga1-lan`:

```powershell
git clone --branch implementacion-liga1-lan https://github.com/JMarkoFlores/Liga1-peruana-futbol.git
```
*Resultado esperado:* clonado completo sin errores.

**Ejecutar una línea a la vez.** Entrar a la raíz del repositorio:

```powershell
cd Liga1-peruana-futbol
```

- **Si ya tienes un clon existente:**

**Ejecutar una línea a la vez.** Entrar al repositorio:

```powershell
cd Liga1-peruana-futbol
```

**Ejecutar una línea a la vez.** Traer referencias remotas:

```powershell
git fetch origin
```

**Ejecutar una línea a la vez.** Cambiar a la rama `implementacion-liga1-lan`:

```powershell
git checkout implementacion-liga1-lan
```

**Ejecutar una línea a la vez.** Actualizar con `fast-forward`:

```powershell
git pull --ff-only origin implementacion-liga1-lan
```

- **Comprobar versión en Laptop A:**

**Ejecutar una línea a la vez.** Verificar rama activa:

```powershell
git branch --show-current
```
*Resultado esperado:* `implementacion-liga1-lan`.

**Ejecutar una línea a la vez.** Obtener el SHA exacto para compartirlo con B y C:

```powershell
git rev-parse HEAD
```
*Resultado esperado:* SHA de 40 caracteres idéntico en A, B y C.

**Ejecutar una línea a la vez.** Confirmar árbol limpio:

```powershell
git status -sb
```
*Resultado esperado:* `## implementacion-liga1-lan...origin/implementacion-liga1-lan` sin archivos modificados.

### 3. Preparar `.env.lan` y cargar variables en PowerShell

**Ejecutar una línea a la vez.** Crear `demo-loadbalancer/.env.lan` desde la plantilla:

```powershell
Copy-Item demo-loadbalancer/.env.lan.example demo-loadbalancer/.env.lan
```

**Paso manual.** Editar `demo-loadbalancer/.env.lan` (archivo ignorado por Git) con:
- `LAPTOP_A_IP`, `LAPTOP_B_IP`, `LAPTOP_C_IP`: las tres IPv4 de Tailscale (`100.x.y.z`).
- `MYSQL_DATABASE=sistema`, `MYSQL_USER=liga1_demo`.
- `MYSQL_PASSWORD`: clave de aplicación compartida por A, B y C.
- `MYSQL_ROOT_PASSWORD`: clave root exclusiva de MySQL en Laptop A (conservar fuera de Git).
- Puertos: `MYSQL_PORT=3306`, `EUREKA_PORT=8760`, `GATEWAY_PORT=8080`, `REPLICA_A_PORT=8761`, `SERVICIO02_PORT=8762`, `REPLICA_B_PORT=8761`, `SERVICIO03_PORT=8763`.

**Pegar el bloque completo.** Cargar en variables de PowerShell las IPs y puertos configurados sin imprimir credenciales:

```powershell
$lanCfg = @{}
foreach ($line in Get-Content -LiteralPath 'demo-loadbalancer/.env.lan') {
    if ($line -match '^\s*([A-Z0-9_]+)=(.+)$') { $lanCfg[$Matches[1]] = $Matches[2].Trim() }
}
$laptopA        = $lanCfg['LAPTOP_A_IP']
$laptopB        = $lanCfg['LAPTOP_B_IP']
$laptopC        = $lanCfg['LAPTOP_C_IP']
$mysqlPort      = [int]($lanCfg['MYSQL_PORT']      | ForEach-Object { if ($_) { $_ } else { 3306 } })
$eurekaPort     = [int]($lanCfg['EUREKA_PORT']     | ForEach-Object { if ($_) { $_ } else { 8760 } })
$gatewayPort    = [int]($lanCfg['GATEWAY_PORT']    | ForEach-Object { if ($_) { $_ } else { 8080 } })
$replicaAPort   = [int]($lanCfg['REPLICA_A_PORT']  | ForEach-Object { if ($_) { $_ } else { 8761 } })
$servicio02Port = [int]($lanCfg['SERVICIO02_PORT'] | ForEach-Object { if ($_) { $_ } else { 8762 } })
$replicaBPort   = [int]($lanCfg['REPLICA_B_PORT']  | ForEach-Object { if ($_) { $_ } else { 8761 } })
$servicio03Port = [int]($lanCfg['SERVICIO03_PORT'] | ForEach-Object { if ($_) { $_ } else { 8763 } })
$gatewayUrl     = "http://${laptopA}:${gatewayPort}"
$eurekaUrl      = "http://${laptopA}:${eurekaPort}"
```

### 4. Comprobar puertos y arrancar `laptop-a`

**Ejecutar una línea a la vez.** Verificar que los puertos `3306`, `8760` y `8080` (o los configurados) estén libres en A:

```powershell
Get-NetTCPConnection -State Listen -LocalPort $mysqlPort,$eurekaPort,$gatewayPort -ErrorAction SilentlyContinue
```
*Resultado esperado:* salida vacía. Si algún puerto está ocupado (ej. MySQL local o demo local previa), detenerlo antes de continuar.

*(Opcional — ejecutar una línea a la vez como Administrador **solo si** el Firewall de Windows bloquea conexiones desde B o C hacia A, limitando la regla a sus IP de Tailscale y puertos requeridos):*

```powershell
New-NetFirewallRule -DisplayName "Liga1-Tailscale-LaptopA" -Direction Inbound -Action Allow -Protocol TCP -LocalPort $mysqlPort,$eurekaPort,$gatewayPort -RemoteAddress $laptopB,$laptopC -Profile Any
```

**Ejecutar una línea a la vez.** Construir y arrancar MySQL, Eureka y Gateway en Laptop A:

```powershell
docker compose --env-file demo-loadbalancer/.env.lan -f demo-loadbalancer/compose.lan.yaml --profile laptop-a up -d --build --wait --wait-timeout 240
```
*Resultado esperado:* código `0` con `mysql`, `eureka` y `gateway` iniciados y saludables.

**Ejecutar una línea a la vez.** Confirmar el estado `healthy` de los tres contenedores en A:

```powershell
docker compose --env-file demo-loadbalancer/.env.lan -f demo-loadbalancer/compose.lan.yaml --profile laptop-a ps
```
*Resultado esperado:* `liga1-lan-demo-mysql-1`, `liga1-lan-demo-eureka-1` y `liga1-lan-demo-gateway-1` en estado `Up ... (healthy)`.

**Ejecutar una línea a la vez.** Confirmar que la API de Eureka responde localmente en A:

```powershell
(Invoke-WebRequest "$eurekaUrl/eureka/apps" -UseBasicParsing).StatusCode
```
*Resultado esperado:* `200`.

**Paso manual (Coordinación A → B).** Avisar a **Laptop B** que MySQL, Eureka y Gateway están `healthy` y pasarle el SHA confirmado.

---

## Laptop B — Equipos y Partidos (`Servicio01-A` y `Servicio02`)

### 1. Aceptar invitación de Tailscale y confirmar IPv4

**Paso manual.** Instalar **Git**, **Docker Desktop** (motor Linux activo) y **Tailscale**. Aceptar la invitación de Daniel con **tu propia cuenta de Tailscale** e iniciar sesión.

**Ejecutar una línea a la vez.** Confirmar que Laptop A aparece conectada en Tailscale:

```powershell
tailscale status
```
*Resultado esperado:* Laptop A visible en estado conectado.

**Ejecutar una línea a la vez.** Obtener tu IPv4 de Tailscale y compartirla con Daniel y C:

```powershell
tailscale ip -4
```
*Resultado esperado:* dirección `100.x.y.z` de Laptop B.

### 2. Obtener el código y verificar el mismo SHA que Laptop A

- **Si partes de cero:**

**Ejecutar una línea a la vez.** Clonar la rama `implementacion-liga1-lan`:

```powershell
git clone --branch implementacion-liga1-lan https://github.com/JMarkoFlores/Liga1-peruana-futbol.git
```

**Ejecutar una línea a la vez.** Entrar al repositorio:

```powershell
cd Liga1-peruana-futbol
```

- **Si ya tienes un clon existente:**

**Ejecutar una línea a la vez.** Entrar al repositorio:

```powershell
cd Liga1-peruana-futbol
```

**Ejecutar una línea a la vez.** Traer referencias remotas:

```powershell
git fetch origin
```

**Ejecutar una línea a la vez.** Cambiar a `implementacion-liga1-lan`:

```powershell
git checkout implementacion-liga1-lan
```

**Ejecutar una línea a la vez.** Actualizar con `fast-forward`:

```powershell
git pull --ff-only origin implementacion-liga1-lan
```

- **Verificar coincidencia de código con Laptop A:**

**Ejecutar una línea a la vez.** Verificar rama:

```powershell
git branch --show-current
```
*Resultado esperado:* `implementacion-liga1-lan`.

**Ejecutar una línea a la vez.** Verificar que el SHA coincide exactamente con el de Daniel:

```powershell
git rev-parse HEAD
```
*Resultado esperado:* mismo SHA que Laptop A.

### 3. Preparar `.env.lan` y cargar variables en PowerShell

**Ejecutar una línea a la vez.** Crear `demo-loadbalancer/.env.lan`:

```powershell
Copy-Item demo-loadbalancer/.env.lan.example demo-loadbalancer/.env.lan
```

**Paso manual.** Editar `demo-loadbalancer/.env.lan` con las tres IPv4 de Tailscale (`LAPTOP_A_IP`, `LAPTOP_B_IP`, `LAPTOP_C_IP`) y la **misma `MYSQL_PASSWORD`** de aplicación configurada en Laptop A (`MYSQL_ROOT_PASSWORD` solo la usa MySQL en A; puedes dejar el texto de ejemplo en B).

**Pegar el bloque completo.** Cargar variables de IPs y puertos en PowerShell:

```powershell
$lanCfg = @{}
foreach ($line in Get-Content -LiteralPath 'demo-loadbalancer/.env.lan') {
    if ($line -match '^\s*([A-Z0-9_]+)=(.+)$') { $lanCfg[$Matches[1]] = $Matches[2].Trim() }
}
$laptopA        = $lanCfg['LAPTOP_A_IP']
$laptopB        = $lanCfg['LAPTOP_B_IP']
$laptopC        = $lanCfg['LAPTOP_C_IP']
$mysqlPort      = [int]($lanCfg['MYSQL_PORT']      | ForEach-Object { if ($_) { $_ } else { 3306 } })
$eurekaPort     = [int]($lanCfg['EUREKA_PORT']     | ForEach-Object { if ($_) { $_ } else { 8760 } })
$replicaAPort   = [int]($lanCfg['REPLICA_A_PORT']  | ForEach-Object { if ($_) { $_ } else { 8761 } })
$servicio02Port = [int]($lanCfg['SERVICIO02_PORT'] | ForEach-Object { if ($_) { $_ } else { 8762 } })
$eurekaUrl      = "http://${laptopA}:${eurekaPort}"
```

### 4. Comprobar acceso a A y arrancar `laptop-b`

**Ejecutar una línea a la vez.** Verificar que los puertos `8761` y `8762` estén libres en B:

```powershell
Get-NetTCPConnection -State Listen -LocalPort $replicaAPort,$servicio02Port -ErrorAction SilentlyContinue
```
*Resultado esperado:* salida vacía.

**Ejecutar una línea a la vez.** Comprobar conectividad TCP hacia MySQL en Laptop A:

```powershell
Test-NetConnection $laptopA -Port $mysqlPort
```
*Resultado esperado:* `TcpTestSucceeded : True`.

**Ejecutar una línea a la vez.** Comprobar conectividad TCP hacia Eureka en Laptop A:

```powershell
Test-NetConnection $laptopA -Port $eurekaPort
```
*Resultado esperado:* `TcpTestSucceeded : True`.

*(Opcional — ejecutar una línea a la vez como Administrador **solo si** el Firewall de Windows en B bloquea conexiones entrantes desde A o C):*

```powershell
New-NetFirewallRule -DisplayName "Liga1-Tailscale-LaptopB" -Direction Inbound -Action Allow -Protocol TCP -LocalPort $replicaAPort,$servicio02Port -RemoteAddress $laptopA,$laptopC -Profile Any
```

**Ejecutar una línea a la vez.** Construir y arrancar `servicio01-a` y `servicio02` en Laptop B:

```powershell
docker compose --env-file demo-loadbalancer/.env.lan -f demo-loadbalancer/compose.lan.yaml --profile laptop-b up -d --build --wait --wait-timeout 240
```
*Resultado esperado:* código `0` con `servicio01-a` y `servicio02` saludables.

**Ejecutar una línea a la vez.** Verificar estado de los contenedores en B:

```powershell
docker compose --env-file demo-loadbalancer/.env.lan -f demo-loadbalancer/compose.lan.yaml --profile laptop-b ps
```
*Resultado esperado:* `liga1-lan-demo-servicio01-a-1` y `liga1-lan-demo-servicio02-1` en estado `Up ... (healthy)`.

**Pegar el bloque completo.** Confirmar en Eureka que `Servicio01-A` y `Servicio02` figuran `UP` con la IP Tailscale de B y sus puertos publicados:

```powershell
(Invoke-RestMethod "$eurekaUrl/eureka/apps" -Headers @{Accept='application/json'}).applications.application |
  ForEach-Object { $n=$_.name; $_.instance | ForEach-Object { "$n | $($_.instanceId) | $($_.status) | $($_.hostName) / $($_.ipAddr):$($_.port.'$')" } }
```
*Resultado esperado:* `SERVICIO01 | Servicio01-A | UP | <IP_B> / <IP_B>:8761` y `SERVICIO02 | Servicio02 | UP | <IP_B> / <IP_B>:8762`.

**Paso manual (Coordinación B → C).** Avisar a **Laptop C** que `Servicio01-A` y `Servicio02` ya figuran `UP` en Eureka.

---

## Laptop C — Equipos, Tabla de Posiciones y pruebas (`Servicio01-B` y `Servicio03`)

### 1. Aceptar invitación de Tailscale y confirmar IPv4

**Paso manual.** Instalar **Git**, **Docker Desktop** (motor Linux activo), **Tailscale** y **Postman Desktop**. *(Node.js y npm solo se necesitan si usas la alternativa opcional de Newman al final.)* Aceptar la invitación de Daniel con **tu propia cuenta de Tailscale** e iniciar sesión.

**Ejecutar una línea a la vez.** Confirmar conexión con A y B:

```powershell
tailscale status
```
*Resultado esperado:* Laptop A y Laptop B visibles en la red.

**Ejecutar una línea a la vez.** Obtener tu IPv4 de Tailscale y compartirla con A y B:

```powershell
tailscale ip -4
```
*Resultado esperado:* dirección `100.x.y.z` de Laptop C.

### 2. Obtener el código y verificar el mismo SHA que A y B

- **Si partes de cero:**

**Ejecutar una línea a la vez.** Clonar la rama `implementacion-liga1-lan`:

```powershell
git clone --branch implementacion-liga1-lan https://github.com/JMarkoFlores/Liga1-peruana-futbol.git
```

**Ejecutar una línea a la vez.** Entrar al repositorio:

```powershell
cd Liga1-peruana-futbol
```

- **Si ya tienes un clon existente:**

**Ejecutar una línea a la vez.** Entrar al repositorio:

```powershell
cd Liga1-peruana-futbol
```

**Ejecutar una línea a la vez.** Traer referencias remotas:

```powershell
git fetch origin
```

**Ejecutar una línea a la vez.** Cambiar a `implementacion-liga1-lan`:

```powershell
git checkout implementacion-liga1-lan
```

**Ejecutar una línea a la vez.** Actualizar con `fast-forward`:

```powershell
git pull --ff-only origin implementacion-liga1-lan
```

- **Verificar versión:**

**Ejecutar una línea a la vez.** Verificar rama:

```powershell
git branch --show-current
```
*Resultado esperado:* `implementacion-liga1-lan`.

**Ejecutar una línea a la vez.** Verificar SHA idéntico al de A y B:

```powershell
git rev-parse HEAD
```
*Resultado esperado:* mismo SHA que Laptop A y Laptop B.

### 3. Preparar `.env.lan` y abrir la sesión PowerShell de pruebas

> **Importante:** **Conserva abierta esta misma sesión de PowerShell en Laptop C** desde este punto hasta finalizar la limpieza, para mantener `$gatewayUrl`, `$refTabla`, `$refResumen` y `$matchId`.

**Ejecutar una línea a la vez.** Crear `demo-loadbalancer/.env.lan`:

```powershell
Copy-Item demo-loadbalancer/.env.lan.example demo-loadbalancer/.env.lan
```

**Paso manual.** Editar `demo-loadbalancer/.env.lan` con las tres IPv4 de Tailscale (`LAPTOP_A_IP`, `LAPTOP_B_IP`, `LAPTOP_C_IP`) y la misma `MYSQL_PASSWORD` de aplicación usada en A y B.

**Pegar el bloque completo.** Cargar variables de IPs, puertos y URLs en PowerShell:

```powershell
$lanCfg = @{}
foreach ($line in Get-Content -LiteralPath 'demo-loadbalancer/.env.lan') {
    if ($line -match '^\s*([A-Z0-9_]+)=(.+)$') { $lanCfg[$Matches[1]] = $Matches[2].Trim() }
}
$laptopA        = $lanCfg['LAPTOP_A_IP']
$laptopB        = $lanCfg['LAPTOP_B_IP']
$laptopC        = $lanCfg['LAPTOP_C_IP']
$mysqlPort      = [int]($lanCfg['MYSQL_PORT']      | ForEach-Object { if ($_) { $_ } else { 3306 } })
$eurekaPort     = [int]($lanCfg['EUREKA_PORT']     | ForEach-Object { if ($_) { $_ } else { 8760 } })
$gatewayPort    = [int]($lanCfg['GATEWAY_PORT']    | ForEach-Object { if ($_) { $_ } else { 8080 } })
$replicaAPort   = [int]($lanCfg['REPLICA_A_PORT']  | ForEach-Object { if ($_) { $_ } else { 8761 } })
$servicio02Port = [int]($lanCfg['SERVICIO02_PORT'] | ForEach-Object { if ($_) { $_ } else { 8762 } })
$replicaBPort   = [int]($lanCfg['REPLICA_B_PORT']  | ForEach-Object { if ($_) { $_ } else { 8761 } })
$servicio03Port = [int]($lanCfg['SERVICIO03_PORT'] | ForEach-Object { if ($_) { $_ } else { 8763 } })
$gatewayUrl     = "http://${laptopA}:${gatewayPort}"
$eurekaUrl      = "http://${laptopA}:${eurekaPort}"
Write-Output "Gateway objetivo: $gatewayUrl"
```

### 4. Comprobar puertos, conectividad con A y B, y arrancar `laptop-c`

**Ejecutar una línea a la vez.** Verificar que `8761` y `8763` estén libres en C:

```powershell
Get-NetTCPConnection -State Listen -LocalPort $replicaBPort,$servicio03Port -ErrorAction SilentlyContinue
```
*Resultado esperado:* salida vacía.

**Ejecutar una línea a la vez.** Comprobar alcance TCP hacia MySQL en A:

```powershell
Test-NetConnection $laptopA -Port $mysqlPort
```
*Resultado esperado:* `TcpTestSucceeded : True`.

**Ejecutar una línea a la vez.** Comprobar alcance TCP hacia Eureka en A:

```powershell
Test-NetConnection $laptopA -Port $eurekaPort
```
*Resultado esperado:* `TcpTestSucceeded : True`.

**Ejecutar una línea a la vez.** Comprobar alcance TCP hacia Gateway en A:

```powershell
Test-NetConnection $laptopA -Port $gatewayPort
```
*Resultado esperado:* `TcpTestSucceeded : True`.

**Ejecutar una línea a la vez.** Comprobar alcance TCP hacia `Servicio01-A` en B:

```powershell
Test-NetConnection $laptopB -Port $replicaAPort
```
*Resultado esperado:* `TcpTestSucceeded : True`.

**Ejecutar una línea a la vez.** Comprobar alcance TCP hacia Partidos (`Servicio02`) en B:

```powershell
Test-NetConnection $laptopB -Port $servicio02Port
```
*Resultado esperado:* `TcpTestSucceeded : True`.

*(Opcional — ejecutar una línea a la vez como Administrador **solo si** el Firewall de Windows en C bloquea tráfico entrante desde A):*

```powershell
New-NetFirewallRule -DisplayName "Liga1-Tailscale-LaptopC" -Direction Inbound -Action Allow -Protocol TCP -LocalPort $replicaBPort,$servicio03Port -RemoteAddress $laptopA -Profile Any
```

**Ejecutar una línea a la vez.** Construir y arrancar `servicio01-b` y `servicio03` en Laptop C:

```powershell
docker compose --env-file demo-loadbalancer/.env.lan -f demo-loadbalancer/compose.lan.yaml --profile laptop-c up -d --build --wait --wait-timeout 240
```
*Resultado esperado:* código `0` con `servicio01-b` y `servicio03` saludables (que `servicio03` llegue a `healthy` confirma además que ya pudo consultar a `Servicio02` en B).

**Ejecutar una línea a la vez.** Confirmar contenedores saludables en C:

```powershell
docker compose --env-file demo-loadbalancer/.env.lan -f demo-loadbalancer/compose.lan.yaml --profile laptop-c ps
```
*Resultado esperado:* `liga1-lan-demo-servicio01-b-1` y `liga1-lan-demo-servicio03-1` en `Up ... (healthy)`.

**Pegar el bloque completo.** Confirmar en Eureka que las 5 aplicaciones (`PASARELA-GATEWAY`, `Servicio01-A`, `Servicio01-B`, `SERVICIO02`, `SERVICIO03`) están `UP` con las IP de Tailscale y puertos publicados de cada laptop:

```powershell
(Invoke-RestMethod "$eurekaUrl/eureka/apps" -Headers @{Accept='application/json'}).applications.application |
  ForEach-Object { $n=$_.name; $_.instance | ForEach-Object { "$n | $($_.instanceId) | $($_.status) | $($_.hostName) / $($_.ipAddr):$($_.port.'$')" } }
```

**Paso manual (Coordinación C → A).** Avisar a **Daniel (Laptop A)** que Laptop C ya está `healthy` para que verifique desde A el alcance hacia B y C.

---

## Verificación desde Laptop A hacia los servicios publicados en B y C

Ejecutar **en Laptop A** (usando su sesión PowerShell con variables cargadas) antes de que C comience Postman:

**Ejecutar una línea a la vez.** Comprobar TCP desde A hacia `Servicio01-A` en B:

```powershell
Test-NetConnection $laptopB -Port $replicaAPort
```
*Resultado esperado:* `TcpTestSucceeded : True`.

**Ejecutar una línea a la vez.** Comprobar TCP desde A hacia `Servicio02` en B:

```powershell
Test-NetConnection $laptopB -Port $servicio02Port
```
*Resultado esperado:* `TcpTestSucceeded : True`.

**Ejecutar una línea a la vez.** Comprobar TCP desde A hacia `Servicio01-B` en C:

```powershell
Test-NetConnection $laptopC -Port $replicaBPort
```
*Resultado esperado:* `TcpTestSucceeded : True`.

**Ejecutar una línea a la vez.** Comprobar TCP desde A hacia `Servicio03` en C:

```powershell
Test-NetConnection $laptopC -Port $servicio03Port
```
*Resultado esperado:* `TcpTestSucceeded : True`.

**Ejecutar una línea a la vez.** Comprobar respuesta HTTP de `Servicio01-A` en B desde A:

```powershell
(Invoke-WebRequest "http://${laptopB}:${replicaAPort}/api/equipos" -UseBasicParsing).StatusCode
```
*Resultado esperado:* `200`.

**Ejecutar una línea a la vez.** Comprobar respuesta HTTP de `Servicio02` en B desde A:

```powershell
(Invoke-WebRequest "http://${laptopB}:${servicio02Port}/api/partidos" -UseBasicParsing).StatusCode
```
*Resultado esperado:* `200`.

**Ejecutar una línea a la vez.** Comprobar respuesta HTTP de `Servicio01-B` en C desde A:

```powershell
(Invoke-WebRequest "http://${laptopC}:${replicaBPort}/api/equipos" -UseBasicParsing).StatusCode
```
*Resultado esperado:* `200`.

**Ejecutar una línea a la vez.** Comprobar respuesta HTTP de `Servicio03` en C desde A:

```powershell
(Invoke-WebRequest "http://${laptopC}:${servicio03Port}/api/tabla-posiciones" -UseBasicParsing).StatusCode
```
*Resultado esperado:* `200`.

**Paso manual (Coordinación A → C).** Confirmar a **Laptop C** que A alcanza los cuatro endpoints y puede iniciar la prueba en Postman Desktop.

---

## Pruebas en Laptop C con Postman Desktop y PowerShell

### 1. Configurar Postman Desktop en Laptop C

**Paso manual.**
1. Abrir **Postman Desktop**, pulsar **Import** (`Ctrl+O`) e importar:
   - `demo-loadbalancer/postman/Liga1-LoadBalancer.postman_collection.json` (colección **Liga1 - Taller LoadBalancer**).
   - `demo-loadbalancer/postman/Liga1-LAN.postman_environment.json` (entorno **Liga1 - LAN (ejemplo)**).
2. En el selector de entornos (arriba a la derecha), elegir **`Liga1 - LAN (ejemplo)`**.
3. Abrir el entorno (icono del ojo o pestaña **Environments**), editar **`baseUrl`** poniendo en **Initial value** y **Current value** exactamente la URL mostrada en `$gatewayUrl` (`http://<IP_TAILSCALE_A>:<GATEWAY_PORT>`, sin barra final `/`), dejar `runMode=balanceo`, `expectedInstanceA=Servicio01-A`, `expectedInstanceB=Servicio01-B`, y guardar con **`Ctrl+S`**.
4. **Comprobar la URL efectiva:** abrir la carpeta `02 - Serie de balanceo` → solicitud `GET equipos - medir reparto` y pasar el cursor sobre `{{baseUrl}}` en `{{baseUrl}}/api/equipos` (o abrir el icono del ojo junto al selector). Confirmar que `{{baseUrl}}` resuelve exactamente a la **IP de Tailscale de A y puerto del Gateway** (y no a `localhost` ni a `192.168.1.10`).

### 2. Calentamiento en PowerShell (obligatorio antes de Postman Runner)

**Pegar el bloque completo.** En la sesión de PowerShell de **Laptop C**, ejecutar el calentamiento tolerante a fallos transitorios hasta observar **HTTP `200`** de `Servicio01-A` y `Servicio01-B` en `X-Instancia`:

```powershell
$expected = @('Servicio01-A', 'Servicio01-B')
$seen = @{}
$deadline = [DateTime]::UtcNow.AddSeconds(120)
while ([DateTime]::UtcNow -lt $deadline) {
    try {
        $r = Invoke-WebRequest "$gatewayUrl/api/equipos" -UseBasicParsing -TimeoutSec 5 -Headers @{ Accept = 'application/json' }
        $id = $r.Headers['X-Instancia']
        if ($r.StatusCode -eq 200 -and $id -in $expected) {
            $seen[$id] = $true
            Write-Output "Warmup OK: 200 X-Instancia=$id"
            if ($seen.Count -eq 2) { break }
        }
    } catch {
        Write-Output "Fallo transitorio en calentamiento: $($_.Exception.Message)"
    }
    Start-Sleep -Seconds 2
}
if ($seen.Count -lt 2) {
    throw "No se observaron respuestas 200 de ambas replicas (Servicio01-A y Servicio01-B); no iniciar Runner."
}
Write-Output "Calentamiento completado: ambas replicas devolvieron HTTP 200. Ya puedes iniciar el Runner en Postman Desktop."
```
*Resultado esperado:* dos líneas `Warmup OK: 200 X-Instancia=Servicio01-A` y `Warmup OK: 200 X-Instancia=Servicio01-B`, y el mensaje de habilitación.

**Si falta una réplica (no avances al Runner aún), revisa:**
1. En Eureka (`$eurekaUrl/eureka/apps`), que `Servicio01-A` y `Servicio01-B` figuren ambos `UP` bajo `SERVICIO01` con las IP de Tailscale correctas y puertos publicados.
2. En Laptop A, conectividad hacia `$laptopB:$replicaAPort` y `$laptopC:$replicaBPort`, y logs del Gateway (`docker compose --env-file demo-loadbalancer/.env.lan -f demo-loadbalancer/compose.lan.yaml --profile laptop-a logs --tail 40 gateway`).
3. Esperar 30–40 s para que el caché de Eureka en el Gateway se actualice y repetir el calentamiento.

### 3. Serie de 12 GET en Postman Desktop (Runner)

**Paso manual.**
1. En **Postman Desktop**, expandir **Liga1 - Taller LoadBalancer**, abrir el menú de la carpeta **`02 - Serie de balanceo`** y seleccionar **`Run folder`**.
2. Confirmar que en **Run order** aparece únicamente **`GET equipos - medir reparto`**.
3. Verificar configuración del Runner:
   - Environment: **`Liga1 - LAN (ejemplo)`** (apuntando a la IP Tailscale de A).
   - **Iterations:** `12`
   - **Add a delay:** `100` ms
   - **Data:** ninguno; conservar respuestas (*Keep variable values* / *Save responses*); desmarcar *Stop run if an error occurs*.
4. Pulsar **`Start run`**.
5. **Evidencia a guardar (capturas de pantalla):**
   - Captura de la configuración del Runner antes de iniciar (o barra superior con carpeta 02, entorno LAN y `12` iteraciones / `100 ms`).
   - Captura del resultado final mostrando **12 peticiones `200 OK`**, **53 aserciones aprobadas**, **0 fallos** y el test **`Ambas réplicas observadas: {...}`** (o consola con `RESUMEN_BALANCEO`) con conteo positivo (`>= 1`) para **`Servicio01-A`** y **`Servicio01-B`**. Se acepta cualquier reparto que incluya ambas réplicas.

### 4. Registrar un marcador y comprobar la tabla

**Pegar el bloque completo una sola vez**, en la misma sesión PowerShell de **Laptop C**, con `servicio03` saludable y `$gatewayUrl` apuntando a A. El ejemplo registra Universitario 3–0 Alianza Lima y compara los puntos reales de antes y después.

```powershell
$refTabla = (Invoke-WebRequest "$gatewayUrl/api/tabla-posiciones" -UseBasicParsing -TimeoutSec 5 -ErrorAction Stop).Content
$refResumen = (Invoke-WebRequest "$gatewayUrl/api/partidos-resumen" -UseBasicParsing -TimeoutSec 5 -ErrorAction Stop).Content
$tablaInicial = $refTabla | ConvertFrom-Json
$antes = $tablaInicial | Where-Object equipo -eq 'Universitario'
if (-not $antes) { throw 'Universitario no aparece en la tabla inicial.' }

$payload = '{"equipoLocal":"Universitario","equipoVisitante":"Alianza Lima","golesLocal":3,"golesVisitante":0,"fecha":"2026-02-22","jornada":4}'
$created = Invoke-WebRequest "$gatewayUrl/api/partidos" -Method Post -ContentType "application/json" -Body $payload -UseBasicParsing -TimeoutSec 5 -ErrorAction Stop
$matchId = ($created.Content | ConvertFrom-Json).id
if ($created.StatusCode -ne 201 -or $matchId -le 0) { throw 'El registro no confirmó HTTP 201 con un ID válido.' }
Write-Output "Registro: HTTP 201 | ID $matchId | Universitario 3-0 Alianza Lima"

$resumen = (Invoke-WebRequest "$gatewayUrl/api/partidos-resumen" -UseBasicParsing -TimeoutSec 5 -ErrorAction Stop).Content | ConvertFrom-Json
$partido = $resumen | Where-Object id -eq $matchId
if (-not $partido -or $partido.golesLocal -ne 3 -or $partido.golesVisitante -ne 0) { throw "El resumen no muestra el marcador esperado para el ID $matchId." }
Write-Output "Resumen: ID $matchId presente con marcador 3-0"

$tabla = (Invoke-WebRequest "$gatewayUrl/api/tabla-posiciones" -UseBasicParsing -TimeoutSec 5 -ErrorAction Stop).Content | ConvertFrom-Json
$despues = $tabla | Where-Object equipo -eq 'Universitario'
if (-not $despues -or ($despues.puntos - $antes.puntos) -ne 3) { throw 'La tabla no confirma el aumento esperado de 3 puntos.' }
Write-Output "Tabla: Universitario $($antes.puntos) -> $($despues.puntos) puntos (+3)"
```

*Resultado esperado:* HTTP `201`, el mismo ID en el resumen y el aumento de `+3` puntos. Mantén abierta esta sesión para conservar `$matchId`, `$refTabla` y `$refResumen`. Si el bloque falla después de enviar el registro, revisa el ID o el resumen antes de reintentar para evitar duplicados.

**Ejecutar una línea a la vez.** Si hay tiempo, mostrar en C la evidencia de la llamada `Servicio03 → Servicio02`:

```powershell
docker compose --env-file demo-loadbalancer/.env.lan -f demo-loadbalancer/compose.lan.yaml --profile laptop-c logs --tail 15 servicio03
```

*Resultado esperado:* `Servicio03 -> Servicio02 GET http://Servicio02/api/partidos OK`.

### 5. Persistencia y limpieza

**Después de la demostración.** Conservar el partido hasta comprobar que sigue disponible tras reiniciar MySQL.

**Paso manual (Coordinación C → A).** **Laptop C avisa a Daniel (Laptop A)** que ya registró y comprobó el partido. C **no cierra** su sesión de PowerShell ni elimina el partido todavía.

**En Laptop A — reiniciar MySQL conservando el volumen (sin `-v`):**

**Ejecutar una línea a la vez.** Reiniciar únicamente el contenedor `mysql`:

```powershell
docker compose --env-file demo-loadbalancer/.env.lan -f demo-loadbalancer/compose.lan.yaml --profile laptop-a restart mysql
```

**Pegar el bloque completo.** Esperar en Laptop A hasta que MySQL vuelva a `healthy` antes de avisar a C:

```powershell
$deadline = [DateTime]::UtcNow.AddSeconds(120)
do {
    $mysqlHealth = docker inspect liga1-lan-demo-mysql-1 --format '{{.State.Health.Status}}'
    if ($mysqlHealth -eq 'healthy') { break }
    Start-Sleep -Seconds 2
} while ([DateTime]::UtcNow -lt $deadline)
if ($mysqlHealth -ne 'healthy') { throw "MySQL no alcanzo healthy tras reiniciar: $mysqlHealth" }
Write-Output "MySQL healthy confirmado. Avisar a Laptop C."
```
*Resultado esperado:* `MySQL healthy confirmado. Avisar a Laptop C.`

**Paso manual (Coordinación A → C).** Daniel avisa a **Laptop C** que MySQL ya está `healthy`.

**En Laptop C (en la misma sesión de PowerShell) — verificar persistencia y limpiar:**

**Pegar el bloque completo.** Consultar el mismo `$matchId` por Gateway tolerando la reconexión inicial del pool:

```powershell
$deadline = [DateTime]::UtcNow.AddSeconds(60)
$persisted = $null
while ([DateTime]::UtcNow -lt $deadline) {
    try {
        $persisted = Invoke-WebRequest "$gatewayUrl/api/partidos/$matchId" -UseBasicParsing -Headers @{Accept='application/json'}
        if ($persisted.StatusCode -eq 200) { break }
    } catch { Start-Sleep -Seconds 2 }
}
if ($null -eq $persisted -or $persisted.StatusCode -ne 200) { throw "No se pudo consultar el partido $matchId tras reiniciar MySQL." }
Write-Output "Persistencia OK: HTTP $($persisted.StatusCode) $($persisted.Content)"
```
*Resultado esperado:* `Persistencia OK: HTTP 200` con el mismo partido.

**Ejecutar una línea a la vez.** Eliminar **únicamente** el partido de prueba:

```powershell
(Invoke-WebRequest "$gatewayUrl/api/partidos/$matchId" -Method Delete -UseBasicParsing).StatusCode
```
*Resultado esperado:* `204`.

**Pegar el bloque completo.** Verificar que la tabla y el resumen regresaron exactamente al estado previo:

```powershell
$afterTabla   = (Invoke-WebRequest "$gatewayUrl/api/tabla-posiciones" -UseBasicParsing -Headers @{Accept='application/json'}).Content
$afterResumen = (Invoke-WebRequest "$gatewayUrl/api/partidos-resumen" -UseBasicParsing -Headers @{Accept='application/json'}).Content
Write-Output "tabla_restaurada=$($afterTabla -eq $refTabla) resumen_restaurado=$($afterResumen -eq $refResumen)"
```
*Resultado esperado:* `tabla_restaurada=True resumen_restaurado=True`.

---

## Diagnóstico rápido (Tailscale)

- **Falla un puerto TCP (`TcpTestSucceeded : False`):** revisar `tailscale status` en ambas laptops, ejecutar `tailscale ping <IP_DESTINO>`, verificar puerto escuchando con `Get-NetTCPConnection` y comprobar la regla acotada del Firewall de Windows. No reenviar puertos en el router.
- **Eureka anuncia IP interna (`172.x.x.x`) o puerto incorrecto:** confirmar que `demo-loadbalancer/.env.lan` tiene las IPv4 `100.x.y.z` reales y recrear con `--force-recreate`.
- **Gateway solo devuelve una réplica:** confirmar que `Servicio01-A` y `Servicio01-B` figuran `UP` en Eureka con sus IP Tailscale, comprobar alcance desde A hacia `$laptopB:$replicaAPort` y `$laptopC:$replicaBPort`, y repetir el calentamiento.

---

## Detener conservando datos (sin `-v`)

- **En Laptop A (ejecutar una línea a la vez):**
  ```powershell
  docker compose --env-file demo-loadbalancer/.env.lan -f demo-loadbalancer/compose.lan.yaml --profile laptop-a down
  ```
- **En Laptop B (ejecutar una línea a la vez):**
  ```powershell
  docker compose --env-file demo-loadbalancer/.env.lan -f demo-loadbalancer/compose.lan.yaml --profile laptop-b down
  ```
- **En Laptop C (ejecutar una línea a la vez):**
  ```powershell
  docker compose --env-file demo-loadbalancer/.env.lan -f demo-loadbalancer/compose.lan.yaml --profile laptop-c down
  ```

---

## Alternativa CLI opcional con Newman (fuera del recorrido principal)

> Solo si se desea ejecutar la serie de 12 GET desde consola en lugar de Postman Desktop. **Node.js y npm solo se necesitan para esta alternativa.**

**Ejecutar una línea a la vez** (en la misma sesión de PowerShell de Laptop C tras el calentamiento):

```powershell
npm.cmd exec --yes --package=newman@6.2.3 -- newman run demo-loadbalancer/postman/Liga1-LoadBalancer.postman_collection.json -e demo-loadbalancer/postman/Liga1-LAN.postman_environment.json --env-var "baseUrl=$gatewayUrl" --folder "02 - Serie de balanceo" -n 12 --delay-request 100 --timeout-request 5000 --timeout-script 5000
```
*Resultado esperado:* `12` iteraciones, `53` aserciones aprobadas, `0` fallos y conteos positivos para `Servicio01-A` y `Servicio01-B`.
