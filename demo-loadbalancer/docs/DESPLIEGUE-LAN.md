# Guía 2 — Presentación presencial en la misma red local (LAN)

> **Cuándo usar esta guía:** El **día de la presentación presencial**, cuando las tres laptops están conectadas a la **misma red Wi-Fi o Ethernet** usando sus direcciones **IPv4 locales**. Esta guía es autosuficiente y no usa Tailscale. Para ensayos remotos desde casas distintas, usar [ENSAYO-REMOTO-TAILSCALE.md](./ENSAYO-REMOTO-TAILSCALE.md).

Despliegue distribuido con [compose.lan.yaml](../compose.lan.yaml) (`liga1-lan-demo`), volumen independiente `liga1-lan-demo_mysql-lan-data` y esquema MySQL **`sistema`**.

---

## Demostración breve (5 a 9 minutos)

**Antes de empezar.** Para la presentación, usen las IPv4 de la red local del aula. Completen el arranque **A → B → C** y las comprobaciones de red descritas más abajo. Dejen abiertos Eureka y Postman en C. Preparen el entorno de Postman con la URL del Gateway de A, seleccionen la carpeta **02 - Serie de balanceo** y completen el calentamiento hasta ver ambas réplicas. Mantengan abierta la sesión PowerShell de C con `$gatewayUrl` cargada.

| Tiempo | Quién | Qué mostrar |
| --- | --- | --- |
| 0:00–1:00 | A explica y C comparte pantalla | Mostrar en Eureka `Servicio01-A` en B y `Servicio01-B` en C, ambas `UP`. Señalar dónde corren el Gateway, MySQL y los servicios de Partidos y Tabla. |
| 1:00–2:30 | C | Lanzar la [serie preparada en Postman](#3-serie-de-12-get-en-postman-desktop-runner). Mostrar una sola URL, **12 respuestas HTTP 200** y al menos una respuesta de cada réplica según `X-Instancia`. |
| 2:30–5:00 | C | Ejecutar el [bloque del marcador](#4-registrar-un-marcador-y-comprobar-la-tabla). Mostrar **HTTP 201**, el ID que ya aparece en el resumen y **+3 puntos** para Universitario. Explicar que Partidos guarda en MySQL y que Tabla consulta a Partidos a través de Eureka. |

**Si hay tiempo hasta el minuto 9**, abrir el portal o mostrar la línea del log de `Servicio03 → Servicio02`. El [reinicio de MySQL y la limpieza](#5-persistencia-y-limpieza) se hacen fuera del tiempo de exposición. Si van a verificar persistencia, conservar el ID hasta terminar esa comprobación.

---

## Requisitos por integrante

- **Laptop A — Daniel:** Git y Docker Desktop (motor Linux y Compose activos).
- **Laptop B — Equipos y Partidos:** Git y Docker Desktop (motor Linux y Compose activos).
- **Laptop C — Equipos, Tabla de Posiciones y demostración:** Git, Docker Desktop (motor Linux y Compose activos) y **Postman Desktop**. *(Node.js y npm solo se necesitan si se usa la alternativa opcional por CLI con Newman al final de la guía.)*

---

## Lista de preparación antes de llegar (A, B y C)

Completar **antes de salir de casa** para no depender de internet en el aula:

### 1. Comprobar Git y Docker en A, B y C

**Ejecutar una línea a la vez.** Verificar Git:

```powershell
git --version
```

**Ejecutar una línea a la vez.** Verificar Docker:

```powershell
docker --version
```

**Ejecutar una línea a la vez.** Verificar Docker Compose:

```powershell
docker compose version
```

### 2. Tener la misma versión del código (`implementacion-liga1-lan`) en A, B y C

- **Si partes de cero en una laptop:**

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

- **Verificar coincidencia de SHA en A, B y C:**

**Ejecutar una línea a la vez.** Verificar SHA y comparar entre los tres integrantes:

```powershell
git rev-parse HEAD
```
*Resultado esperado:* mismo SHA en Laptop A, Laptop B y Laptop C.

### 3. Conservar `.env.lan` del ensayo remoto (si existe) y preconstruir imágenes por rol

**Pegar el bloque completo.** Si participaste en el ensayo remoto, guardar su `.env.lan` como respaldo local (ignorado por Git) y asegurar un `.env.lan` base para preconstruir:

```powershell
if (Test-Path 'demo-loadbalancer/.env.lan') {
    Copy-Item demo-loadbalancer/.env.lan demo-loadbalancer/.env.lan.tailscale.bak -Force
} else {
    Copy-Item demo-loadbalancer/.env.lan.example demo-loadbalancer/.env.lan
}
```

- **En Laptop A — ejecutar una línea a la vez** para preconstruir `eureka`, `gateway` y descargar `mysql:8.4`:
  ```powershell
  docker compose --env-file demo-loadbalancer/.env.lan -f demo-loadbalancer/compose.lan.yaml --profile laptop-a build
  ```
  ```powershell
  docker compose --env-file demo-loadbalancer/.env.lan -f demo-loadbalancer/compose.lan.yaml --profile laptop-a pull mysql
  ```
  ```powershell
  docker images | Select-String "liga1-loadbalancer-demo|mysql"
  ```
  *Resultado esperado:* presentes `liga1-loadbalancer-demo/eureka:etapa2`, `liga1-loadbalancer-demo/gateway:etapa2` y `mysql:8.4`.

- **En Laptop B — ejecutar una línea a la vez** para preconstruir `servicio01-a` y `servicio02`:
  ```powershell
  docker compose --env-file demo-loadbalancer/.env.lan -f demo-loadbalancer/compose.lan.yaml --profile laptop-b build
  ```
  ```powershell
  docker images | Select-String "liga1-loadbalancer-demo"
  ```
  *Resultado esperado:* presentes `liga1-loadbalancer-demo/servicio01:etapa2` y `liga1-loadbalancer-demo/servicio02:etapa2`.

- **En Laptop C — ejecutar una línea a la vez** para preconstruir `servicio01-b` y `servicio03`:
  ```powershell
  docker compose --env-file demo-loadbalancer/.env.lan -f demo-loadbalancer/compose.lan.yaml --profile laptop-c build
  ```
  ```powershell
  docker images | Select-String "liga1-loadbalancer-demo"
  ```
  *Resultado esperado:* presentes `liga1-loadbalancer-demo/servicio01:etapa2` y `liga1-loadbalancer-demo/servicio03:etapa2`.

### 4. Preparar Postman Desktop en Laptop C antes de llegar

**Paso manual.** En Laptop C, abrir **Postman Desktop** e importar:
- `demo-loadbalancer/postman/Liga1-LoadBalancer.postman_collection.json` (colección **Liga1 - Taller LoadBalancer**).
- `demo-loadbalancer/postman/Liga1-LAN.postman_environment.json` (entorno **Liga1 - LAN (ejemplo)**).

---

## Puntos de coordinación A → B → C en el lugar

| Orden | Laptop | Perfil Compose | Servicios y puertos | Aviso al siguiente |
| :---: | --- | --- | --- | --- |
| **1** | **Laptop A — Daniel** | `laptop-a` | `mysql` (`3306`), `eureka` (`8760`), `gateway` (`8080`) | Da el visto bueno a **B** cuando los 3 estén `healthy` y Eureka responda `200` |
| **2** | **Laptop B — Equipos y Partidos** | `laptop-b` | `servicio01-a` (`Servicio01-A`, `8761`), `servicio02` (`8762`) | Avisa a **C** cuando `Servicio01-A` y `Servicio02` figuren `UP` en Eureka |
| **3** | **Laptop C — Equipos, Tabla y demo** | `laptop-c` | `servicio01-b` (`Servicio01-B`, `8761`), `servicio03` (`8763`) + Postman / Navegador | Verifica Eureka, avisa a **A**, prueba portal y ejecuta el guion |

---

## Al llegar al lugar: pasos por laptop

### Laptop A — Daniel (MySQL, Eureka y Gateway)

**Pegar el bloque completo.** Identificar la IPv4 de la interfaz Wi-Fi o Ethernet conectada a la red compartida (excluyendo IPs `169.254.*` o virtuales):

```powershell
Get-NetIPAddress -AddressFamily IPv4 |
  Where-Object { $_.InterfaceAlias -match 'Wi-Fi|Ethernet' -and $_.IPAddress -notlike '169.254.*' -and $_.PrefixOrigin -ne 'WellKnown' } |
  Select-Object InterfaceAlias, IPAddress
```
*Resultado esperado:* una IPv4 local (por ejemplo `192.168.x.y`). Reúne las IPv4 locales de B y C y compártelas con todo el grupo.

**Pegar el bloque completo.** Respaldar el `.env.lan` remoto (si no lo habías respaldado aún) antes de editar las IP locales:

```powershell
if ((Test-Path 'demo-loadbalancer/.env.lan') -and -not (Test-Path 'demo-loadbalancer/.env.lan.tailscale.bak')) {
    Copy-Item demo-loadbalancer/.env.lan demo-loadbalancer/.env.lan.tailscale.bak -Force
} elseif (-not (Test-Path 'demo-loadbalancer/.env.lan')) {
    Copy-Item demo-loadbalancer/.env.lan.example demo-loadbalancer/.env.lan
}
```

**Paso manual.** Editar `demo-loadbalancer/.env.lan` con:
- `LAPTOP_A_IP`, `LAPTOP_B_IP`, `LAPTOP_C_IP`: las tres **IPv4 locales** de la red compartida.
- `MYSQL_PASSWORD`: clave de aplicación compartida por A, B y C *(no cambiarla si el volumen `liga1-lan-demo_mysql-lan-data` ya fue inicializado; conservar fuera de Git)*.
- `MYSQL_ROOT_PASSWORD`: clave root exclusiva de MySQL en Laptop A.

**Pegar el bloque completo.** Cargar variables PowerShell desde `.env.lan`:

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

**Ejecutar una línea a la vez.** Si la demo local de un solo equipo estaba corriendo, detenerla sin `-v` para liberar puertos:

```powershell
docker compose --env-file demo-loadbalancer/.env -f demo-loadbalancer/compose.yaml --profile sistema-completo down
```

**Ejecutar una línea a la vez.** Comprobar que los puertos de A están libres:

```powershell
Get-NetTCPConnection -State Listen -LocalPort $mysqlPort,$eurekaPort,$gatewayPort -ErrorAction SilentlyContinue
```
*Resultado esperado:* salida vacía.

*(Opcional — ejecutar una línea a la vez como Administrador **solo si** el Firewall de Windows en A bloquea conexiones locales desde B o C):*

```powershell
New-NetFirewallRule -DisplayName "Liga1-LAN-LaptopA" -Direction Inbound -Action Allow -Protocol TCP -LocalPort $mysqlPort,$eurekaPort,$gatewayPort -RemoteAddress $laptopB,$laptopC -Profile Any
```

**Ejecutar una línea a la vez.** Recrear y arrancar `mysql`, `eureka` y `gateway` con las IP locales conservando el volumen `liga1-lan-demo_mysql-lan-data` (el flag `--force-recreate` sustituye las IP del ensayo remoto sin borrar datos y `--no-build` evita depender de internet):

```powershell
docker compose --env-file demo-loadbalancer/.env.lan -f demo-loadbalancer/compose.lan.yaml --profile laptop-a up -d --no-build --force-recreate --wait --wait-timeout 240
```
*Resultado esperado:* código `0` con los 3 contenedores saludables.

**Ejecutar una línea a la vez.** Verificar estado `healthy` antes de dar el visto bueno a B:

```powershell
docker compose --env-file demo-loadbalancer/.env.lan -f demo-loadbalancer/compose.lan.yaml --profile laptop-a ps
```
*Resultado esperado:* `mysql`, `eureka` y `gateway` en `Up ... (healthy)`.

**Ejecutar una línea a la vez.** Verificar que Eureka responde HTTP `200`:

```powershell
(Invoke-WebRequest "$eurekaUrl/eureka/apps" -UseBasicParsing).StatusCode
```
*Resultado esperado:* `200`.

**Paso manual (Coordinación A → B).** Dar el visto bueno a **Laptop B** para que inicie.

---

### Laptop B — Equipos y Partidos (`Servicio01-A` y `Servicio02`)

**Pegar el bloque completo.** Verificar que estás en la misma red/subred local que Laptop A y confirmar tu IPv4:

```powershell
Get-NetIPAddress -AddressFamily IPv4 |
  Where-Object { $_.InterfaceAlias -match 'Wi-Fi|Ethernet' -and $_.IPAddress -notlike '169.254.*' -and $_.PrefixOrigin -ne 'WellKnown' } |
  Select-Object InterfaceAlias, IPAddress
```
*Resultado esperado:* IPv4 en la misma subred que A (ej. los primeros tres octetos coinciden en `/24`).

**Pegar el bloque completo.** Respaldar `.env.lan` remoto (si aplica) antes de editar:

```powershell
if ((Test-Path 'demo-loadbalancer/.env.lan') -and -not (Test-Path 'demo-loadbalancer/.env.lan.tailscale.bak')) {
    Copy-Item demo-loadbalancer/.env.lan demo-loadbalancer/.env.lan.tailscale.bak -Force
} elseif (-not (Test-Path 'demo-loadbalancer/.env.lan')) {
    Copy-Item demo-loadbalancer/.env.lan.example demo-loadbalancer/.env.lan
}
```

**Paso manual.** Editar `demo-loadbalancer/.env.lan` con las tres IPv4 locales (`LAPTOP_A_IP`, `LAPTOP_B_IP`, `LAPTOP_C_IP`) y verificar la misma `MYSQL_PASSWORD` de aplicación usada en A.

**Pegar el bloque completo.** Cargar variables PowerShell:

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

**Ejecutar una línea a la vez.** Verificar puertos libres en B:

```powershell
Get-NetTCPConnection -State Listen -LocalPort $replicaAPort,$servicio02Port -ErrorAction SilentlyContinue
```
*Resultado esperado:* salida vacía.

**Ejecutar una línea a la vez.** Probar conectividad TCP hacia MySQL en A:

```powershell
Test-NetConnection $laptopA -Port $mysqlPort
```
*Resultado esperado:* `TcpTestSucceeded : True`.

**Ejecutar una línea a la vez.** Probar conectividad TCP hacia Eureka en A:

```powershell
Test-NetConnection $laptopA -Port $eurekaPort
```
*Resultado esperado:* `TcpTestSucceeded : True`.

*(Opcional — ejecutar una línea a la vez como Administrador **solo si** el Firewall de Windows en B bloquea conexiones desde A o C):*

```powershell
New-NetFirewallRule -DisplayName "Liga1-LAN-LaptopB" -Direction Inbound -Action Allow -Protocol TCP -LocalPort $replicaAPort,$servicio02Port -RemoteAddress $laptopA,$laptopC -Profile Any
```

**Ejecutar una línea a la vez.** Recrear y arrancar `servicio01-a` y `servicio02` con las IP locales:

```powershell
docker compose --env-file demo-loadbalancer/.env.lan -f demo-loadbalancer/compose.lan.yaml --profile laptop-b up -d --no-build --force-recreate --wait --wait-timeout 240
```
*Resultado esperado:* código `0`.

**Ejecutar una línea a la vez.** Confirmar contenedores saludables en B:

```powershell
docker compose --env-file demo-loadbalancer/.env.lan -f demo-loadbalancer/compose.lan.yaml --profile laptop-b ps
```
*Resultado esperado:* `servicio01-a` y `servicio02` en `Up ... (healthy)`.

**Pegar el bloque completo.** Confirmar en Eureka que `Servicio01-A` y `Servicio02` figuran `UP` con la IP local de B y sus puertos publicados:

```powershell
(Invoke-RestMethod "$eurekaUrl/eureka/apps" -Headers @{Accept='application/json'}).applications.application |
  ForEach-Object { $n=$_.name; $_.instance | ForEach-Object { "$n | $($_.instanceId) | $($_.status) | $($_.hostName) / $($_.ipAddr):$($_.port.'$')" } }
```
*Resultado esperado:* `SERVICIO01 | Servicio01-A | UP | <IP_LOCAL_B>:8761` y `SERVICIO02 | Servicio02 | UP | <IP_LOCAL_B>:8762`.

**Paso manual (Coordinación B → C).** Avisar a **Laptop C** que ya puede iniciar.

---

### Laptop C — Equipos, Tabla de Posiciones y demostración (`Servicio01-B` y `Servicio03`)

**Pegar el bloque completo.** Comprobar tu IPv4 local en la misma red que A y B:

```powershell
Get-NetIPAddress -AddressFamily IPv4 |
  Where-Object { $_.InterfaceAlias -match 'Wi-Fi|Ethernet' -and $_.IPAddress -notlike '169.254.*' -and $_.PrefixOrigin -ne 'WellKnown' } |
  Select-Object InterfaceAlias, IPAddress
```

**Pegar el bloque completo.** Respaldar `.env.lan` remoto (si aplica) antes de editar:

```powershell
if ((Test-Path 'demo-loadbalancer/.env.lan') -and -not (Test-Path 'demo-loadbalancer/.env.lan.tailscale.bak')) {
    Copy-Item demo-loadbalancer/.env.lan demo-loadbalancer/.env.lan.tailscale.bak -Force
} elseif (-not (Test-Path 'demo-loadbalancer/.env.lan')) {
    Copy-Item demo-loadbalancer/.env.lan.example demo-loadbalancer/.env.lan
}
```

**Paso manual.** Editar `demo-loadbalancer/.env.lan` con las tres IPv4 locales (`LAPTOP_A_IP`, `LAPTOP_B_IP`, `LAPTOP_C_IP`) y la misma `MYSQL_PASSWORD` de aplicación.

> **Importante:** **Conserva abierta esta misma sesión de PowerShell en Laptop C** hasta finalizar la limpieza, para mantener `$gatewayUrl`, `$refTabla`, `$refResumen` y `$matchId`.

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

**Ejecutar una línea a la vez.** Verificar puertos libres en C:

```powershell
Get-NetTCPConnection -State Listen -LocalPort $replicaBPort,$servicio03Port -ErrorAction SilentlyContinue
```
*Resultado esperado:* salida vacía.

**Ejecutar una línea a la vez.** Comprobar conectividad TCP con MySQL en A:

```powershell
Test-NetConnection $laptopA -Port $mysqlPort
```
*Resultado esperado:* `TcpTestSucceeded : True`.

**Ejecutar una línea a la vez.** Comprobar conectividad TCP con Eureka en A:

```powershell
Test-NetConnection $laptopA -Port $eurekaPort
```
*Resultado esperado:* `TcpTestSucceeded : True`.

**Ejecutar una línea a la vez.** Comprobar conectividad TCP con Gateway en A:

```powershell
Test-NetConnection $laptopA -Port $gatewayPort
```
*Resultado esperado:* `TcpTestSucceeded : True`.

**Ejecutar una línea a la vez.** Comprobar conectividad TCP con `Servicio01-A` en B:

```powershell
Test-NetConnection $laptopB -Port $replicaAPort
```
*Resultado esperado:* `TcpTestSucceeded : True`.

**Ejecutar una línea a la vez.** Comprobar conectividad TCP con `Servicio02` en B:

```powershell
Test-NetConnection $laptopB -Port $servicio02Port
```
*Resultado esperado:* `TcpTestSucceeded : True`.

*(Opcional — ejecutar una línea a la vez como Administrador **solo si** el Firewall de Windows en C bloquea conexiones entrantes desde A):*

```powershell
New-NetFirewallRule -DisplayName "Liga1-LAN-LaptopC" -Direction Inbound -Action Allow -Protocol TCP -LocalPort $replicaBPort,$servicio03Port -RemoteAddress $laptopA -Profile Any
```

**Ejecutar una línea a la vez.** Recrear y arrancar `servicio01-b` y `servicio03` con las IP locales:

```powershell
docker compose --env-file demo-loadbalancer/.env.lan -f demo-loadbalancer/compose.lan.yaml --profile laptop-c up -d --no-build --force-recreate --wait --wait-timeout 240
```
*Resultado esperado:* código `0` con `servicio01-b` y `servicio03` saludables.

**Ejecutar una línea a la vez.** Confirmar estado `healthy` en C:

```powershell
docker compose --env-file demo-loadbalancer/.env.lan -f demo-loadbalancer/compose.lan.yaml --profile laptop-c ps
```
*Resultado esperado:* `servicio01-b` y `servicio03` en `Up ... (healthy)`.

**Pegar el bloque completo.** Verificar en Eureka que las 5 aplicaciones (`PASARELA-GATEWAY`, `Servicio01-A`, `Servicio01-B`, `SERVICIO02`, `SERVICIO03`) están `UP` con las IPv4 locales y puertos publicados de cada laptop:

```powershell
(Invoke-RestMethod "$eurekaUrl/eureka/apps" -Headers @{Accept='application/json'}).applications.application |
  ForEach-Object { $n=$_.name; $_.instance | ForEach-Object { "$n | $($_.instanceId) | $($_.status) | $($_.hostName) / $($_.ipAddr):$($_.port.'$')" } }
```

**Paso manual (Coordinación C → A).** Avisar a **Daniel (Laptop A)** para que compruebe alcance desde A hacia B y C.

---

## Verificación desde Laptop A hacia B y C

Ejecutar **en Laptop A** antes de empezar a exponer:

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

**Ejecutar una línea a la vez.** Comprobar respuesta HTTP de `Servicio01-A` en B:

```powershell
(Invoke-WebRequest "http://${laptopB}:${replicaAPort}/api/equipos" -UseBasicParsing).StatusCode
```
*Resultado esperado:* `200`.

**Ejecutar una línea a la vez.** Comprobar respuesta HTTP de `Servicio02` en B:

```powershell
(Invoke-WebRequest "http://${laptopB}:${servicio02Port}/api/partidos" -UseBasicParsing).StatusCode
```
*Resultado esperado:* `200`.

**Ejecutar una línea a la vez.** Comprobar respuesta HTTP de `Servicio01-B` en C:

```powershell
(Invoke-WebRequest "http://${laptopC}:${replicaBPort}/api/equipos" -UseBasicParsing).StatusCode
```
*Resultado esperado:* `200`.

**Ejecutar una línea a la vez.** Comprobar respuesta HTTP de `Servicio03` en C:

```powershell
(Invoke-WebRequest "http://${laptopC}:${servicio03Port}/api/tabla-posiciones" -UseBasicParsing).StatusCode
```
*Resultado esperado:* `200`.

**Paso manual (Coordinación A → C).** Confirmar a **Laptop C** que ya puede configurar Postman y comprobar el portal web.

---

## Si el Wi-Fi del lugar bloquea comunicación entre laptops o cambia la red

- **Síntoma (aislamiento de clientes / AP isolation):** las tres laptops tienen IP en la misma subred, pero `Test-NetConnection` falla entre ellas aunque el puerto esté escuchando y el firewall permita la red.
- **Acción inmediata:**
  1. **Paso manual.** Conectar las tres laptops a una red sin aislamiento (punto de acceso móvil compartido o router/switch Ethernet propio).
  2. **Ejecutar en A, B y C** la consulta `Get-NetIPAddress` para anotar las nuevas IPv4 locales y actualizar `LAPTOP_A_IP`, `LAPTOP_B_IP`, `LAPTOP_C_IP` en `demo-loadbalancer/.env.lan`.
  3. **Recrear contenedores en orden A → B → C** (`up -d --no-build --force-recreate --wait`) **sin `-v`**, conservando intacto `liga1-lan-demo_mysql-lan-data`.
  4. **Repetir** las comprobaciones `Test-NetConnection` en B, C y A antes de abrir Postman.

---

## Pruebas en Laptop C con Postman Desktop, navegador y PowerShell

### 1. Configurar Postman Desktop y comprobar el portal en el navegador

**Paso manual (Postman Desktop en C).**
1. Verificar que están importados [Liga1-LoadBalancer.postman_collection.json](../postman/Liga1-LoadBalancer.postman_collection.json) y [Liga1-LAN.postman_environment.json](../postman/Liga1-LAN.postman_environment.json) (o pulsar **Import** / `Ctrl+O`).
2. Seleccionar en la esquina superior derecha el entorno **`Liga1 - LAN (ejemplo)`**.
3. Editar **`baseUrl`** (en **Initial value** y **Current value**) con el valor exacto de `$gatewayUrl` (`http://<IP_LOCAL_A>:<GATEWAY_PORT>`, sin barra final `/`), mantener `runMode=balanceo`, `expectedInstanceA=Servicio01-A`, `expectedInstanceB=Servicio01-B` y guardar con **`Ctrl+S`**.
4. **Comprobar la URL efectiva:** abrir `02 - Serie de balanceo` → `GET equipos - medir reparto`, pasar el cursor sobre `{{baseUrl}}` en `{{baseUrl}}/api/equipos` y confirmar que muestra la **IPv4 local de A y puerto del Gateway** (no la IP de Tailscale ni `192.168.1.10`).

**Pegar el bloque completo.** Comprobar que el portal y las vistas responden HTTP `200` desde Laptop C antes de empezar a exponer (y abrir `$gatewayUrl/` en el navegador de Laptop C):

```powershell
foreach ($ruta in @('/', '/equipos.html', '/registro.html', '/tabla.html', '/dashboard.html')) {
    $resp = Invoke-WebRequest "$gatewayUrl$ruta" -UseBasicParsing -TimeoutSec 5
    Write-Output "$ruta -> HTTP $($resp.StatusCode)"
}
```
*Resultado esperado:* `HTTP 200` en las cinco rutas. En el navegador de C, abrir `http://<IP_LOCAL_A>:<GATEWAY_PORT>/` y comprobar carga de datos en Equipos, Partidos y Tabla.

### 2. Calentamiento en PowerShell (obligatorio antes de Postman Runner)

**Pegar el bloque completo.** En la misma sesión de PowerShell de **Laptop C**, esperar hasta ver HTTP `200` con `Servicio01-A` y `Servicio01-B` en `X-Instancia`:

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
*Resultado esperado:* `Warmup OK: 200 X-Instancia=Servicio01-A` y `Warmup OK: 200 X-Instancia=Servicio01-B`.

**Si falta una réplica, revisa antes de abrir el Runner:**
1. En Eureka (`$eurekaUrl/eureka/apps`), que `Servicio01-A` y `Servicio01-B` estén `UP` bajo `SERVICIO01` con las IPv4 locales de B y C.
2. En Laptop A, conectividad hacia `$laptopB:$replicaAPort` y `$laptopC:$replicaBPort`, y logs del Gateway (`docker compose --env-file demo-loadbalancer/.env.lan -f demo-loadbalancer/compose.lan.yaml --profile laptop-a logs --tail 40 gateway`).
3. Esperar 30–40 s para el refresco de caché de Eureka en Gateway y repetir el calentamiento.

### 3. Serie de 12 GET en Postman Desktop (Runner)

**Paso manual.**
1. En **Postman Desktop**, ir a **`02 - Serie de balanceo`** → menú **`Run folder`**.
2. Confirmar en **Run order** únicamente **`GET equipos - medir reparto`**.
3. Confirmar entorno **`Liga1 - LAN (ejemplo)`**, **Iterations = `12`**, **Add a delay = `100` ms**, sin archivo de datos, conservar respuestas y desmarcar *Stop run if an error occurs*.
4. Pulsar **`Start run`**.
5. **Evidencia a guardar (capturas):**
   - Configuración del Runner (entorno LAN, 12 iteraciones, delay 100 ms).
   - Resultado con **12 respuestas HTTP `200`**, **53 aserciones aprobadas**, **cero fallos**.
   - Conteo positivo para **`Servicio01-A` y `Servicio01-B`** en `Ambas réplicas observadas: {...}` o en consola (`RESUMEN_BALANCEO`), aceptando cualquier reparto que incluya ambas.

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

**Paso manual (Coordinación C → A).** **Laptop C avisa a Daniel (Laptop A)** para reiniciar MySQL. C mantiene abierta su sesión PowerShell sin eliminar el partido.

**En Laptop A — reiniciar MySQL sin `-v` y esperar `healthy`:**

**Ejecutar una línea a la vez.** Reiniciar `mysql`:

```powershell
docker compose --env-file demo-loadbalancer/.env.lan -f demo-loadbalancer/compose.lan.yaml --profile laptop-a restart mysql
```

**Pegar el bloque completo.** Esperar en Laptop A hasta confirmar `healthy`:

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

**Paso manual (Coordinación A → C).** Daniel avisa a **Laptop C** que MySQL ya está `healthy`.

**En Laptop C (en la misma sesión PowerShell) — consultar `$matchId`, eliminar y restaurar:**

**Pegar el bloque completo.** Consultar el mismo `$matchId` tras el reinicio:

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
*Resultado esperado:* `Persistencia OK: HTTP 200`.

**Ejecutar una línea a la vez.** Eliminar **únicamente** el partido de prueba:

```powershell
(Invoke-WebRequest "$gatewayUrl/api/partidos/$matchId" -Method Delete -UseBasicParsing).StatusCode
```
*Resultado esperado:* `204`.

**Pegar el bloque completo.** Comprobar restauración exacta de tabla y resumen:

```powershell
$afterTabla   = (Invoke-WebRequest "$gatewayUrl/api/tabla-posiciones" -UseBasicParsing -Headers @{Accept='application/json'}).Content
$afterResumen = (Invoke-WebRequest "$gatewayUrl/api/partidos-resumen" -UseBasicParsing -Headers @{Accept='application/json'}).Content
Write-Output "tabla_restaurada=$($afterTabla -eq $refTabla) resumen_restaurado=$($afterResumen -eq $refResumen)"
```
*Resultado esperado:* `tabla_restaurada=True resumen_restaurado=True`.

---

## Detener al finalizar la presentación (sin `-v`)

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

**Ejecutar una línea a la vez** (en la misma sesión PowerShell de Laptop C tras el calentamiento):

```powershell
npm.cmd exec --yes --package=newman@6.2.3 -- newman run demo-loadbalancer/postman/Liga1-LoadBalancer.postman_collection.json -e demo-loadbalancer/postman/Liga1-LAN.postman_environment.json --env-var "baseUrl=$gatewayUrl" --folder "02 - Serie de balanceo" -n 12 --delay-request 100 --timeout-request 5000 --timeout-script 5000
```
