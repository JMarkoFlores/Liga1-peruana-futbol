# Guía 1 — Ensayo remoto desde casa con Tailscale

> **Cuándo usar esta guía:** Únicamente para el **ensayo remoto desde casas distintas** mediante la red privada de Tailscale (`100.x.y.z`). Para la presentación presencial en una misma red local Wi-Fi/Ethernet, usar [DESPLIEGUE-LAN.md](./DESPLIEGUE-LAN.md).

Despliegue distribuido con [compose.lan.yaml](../compose.lan.yaml) (`liga1-lan-demo`), volumen independiente `liga1-lan-demo_mysql-lan-data` y esquema MySQL **`sistema`**.

---

## Arquitectura, roles y puertos requeridos (origen → destino)

| Rol | Integrante / Laptop | Perfil Compose | Servicios y puertos publicados |
| --- | --- | --- | --- |
| **A** | Laptop A — Daniel | `laptop-a` | `mysql` (`3306`), `eureka` (`8760`), `gateway` (`8080`) |
| **B** | Laptop B — Equipos y Partidos | `laptop-b` | `servicio01-a` (`Servicio01-A`, `8761`), `servicio02` (`8762`) |
| **C** | Laptop C — Equipos, Tabla y pruebas | `laptop-c` | `servicio01-b` (`Servicio01-B`, `8761`), `servicio03` (`8763`) + Postman / Navegador |

| Origen | Destino | Puerto TCP | Propósito |
| --- | --- | :---: | --- |
| Laptop B y Laptop C | Laptop A | `3306` | Conexión JDBC de `Servicio01-A`, `Servicio02` y `Servicio01-B` al esquema `sistema` |
| Laptop B y Laptop C | Laptop A | `8760` | Registro, heartbeat y descubrimiento en `Servidor-Eureka` |
| Laptop C | Laptop A | `8080` | Peticiones de Postman/Navegador al `Pasarela-Gateway` |
| Laptop A | Laptop B | `8761` | Enrutamiento `lb://Servicio01` y `/equipos.html` hacia `Servicio01-A` |
| Laptop A y Laptop C | Laptop B | `8762` | Enrutamiento de Gateway y consultas `Servicio03 → Servicio02` vía Eureka |
| Laptop A | Laptop C | `8761` | Enrutamiento `lb://Servicio01` hacia `Servicio01-B` |
| Laptop A | Laptop C | `8763` | Enrutamiento de `/api/tabla-posiciones`, `/api/partidos-resumen` y portal web |

> **Regla de seguridad:** **No** reenviar puertos en el router doméstico. Todo el tráfico entre A, B y C viaja cifrado por el túnel de Tailscale (`100.x.y.z`). Si se requiere abrir el Firewall de Windows en la interfaz de Tailscale, limitar cada regla exclusivamente a las IPv4 de Tailscale de los compañeros y a los puertos indicados.

---

## Orden de trabajo y avisos: A → B → C

1. **Laptop A (Daniel)** crea la red privada en Tailscale, invita a B y C con sus cuentas propias, recoge las tres IPv4 (`100.x.y.z`), levanta `laptop-a` y avisa a **B** cuando `mysql`, `eureka` y `gateway` estén `healthy`.
2. **Laptop B** se une a Tailscale, levanta `laptop-b`, verifica que `Servicio01-A` y `Servicio02` estén `UP` en Eureka con su IP Tailscale y puertos publicados, y avisa a **C**.
3. **Laptop C** levanta `laptop-c`, verifica sus registros en Eureka, avisa a **A** para comprobar alcance desde A hacia B y C, y ejecuta la batería de pruebas desde C contra el Gateway de A.

---

## Laptop A — Daniel (MySQL, Eureka y Gateway)

### 1. Instalar requisitos y crear la red privada en Tailscale
1. Instalar **Git**, **Docker Desktop** (motor Linux y Compose activos) y **Tailscale**.
2. Iniciar sesión en Tailscale con cuenta propia de A.
3. Abrir la consola web de administración de Tailscale (`Users` / `Machines` → `Invite users`) e invitar a los integrantes de **Laptop B** y **Laptop C** usando **sus propias cuentas de correo/Tailscale** (no compartir la cuenta de A).
4. Esperar a que B y C acepten la invitación y confirmar que las tres máquinas aparecen conectadas (`Connected`):
   ```powershell
   tailscale status
   tailscale ip -4
   ```
5. Anotar la IPv4 de Tailscale de A (`100.x.y.z`) y recopilar las IPv4 de Tailscale de B y C para compartirlas con todo el grupo.

### 2. Obtener el código y verificar el mismo SHA
- **Si partes de cero:**
  ```powershell
  git clone --branch implementacion-liga1-lan https://github.com/JMarkoFlores/Liga1-peruana-futbol.git
  cd Liga1-peruana-futbol
  ```
- **Si ya tienes un clon:**
  ```powershell
  cd Liga1-peruana-futbol
  git fetch origin
  git checkout implementacion-liga1-lan
  git pull --ff-only origin implementacion-liga1-lan
  ```
- **Verificar rama y commit (compartir el SHA con B y C):**
  ```powershell
  git branch --show-current
  git rev-parse HEAD
  git status -sb
  ```

### 3. Configurar `.env.lan` y cargar variables PowerShell
```powershell
Copy-Item demo-loadbalancer/.env.lan.example demo-loadbalancer/.env.lan
```
Editar `demo-loadbalancer/.env.lan` (ignorado por Git; nunca publicar ni copiar al repo):
- `LAPTOP_A_IP`, `LAPTOP_B_IP`, `LAPTOP_C_IP`: las tres IPv4 de Tailscale (`100.x.y.z`).
- `MYSQL_DATABASE=sistema`, `MYSQL_USER=liga1_demo`.
- `MYSQL_PASSWORD`: clave de aplicación compartida por A, B y C (mantener fuera de Git).
- `MYSQL_ROOT_PASSWORD`: clave root exclusiva de MySQL en Laptop A (no necesaria en B ni C).
- Puertos predeterminados: `MYSQL_PORT=3306`, `EUREKA_PORT=8760`, `GATEWAY_PORT=8080`, `REPLICA_A_PORT=8761`, `SERVICIO02_PORT=8762`, `REPLICA_B_PORT=8761`, `SERVICIO03_PORT=8763`.

Cargar las variables en PowerShell desde la raíz del repositorio (sin imprimir contraseñas):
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

### 4. Comprobar puertos, ajustar firewall acotado (si aplica) y arrancar `laptop-a`
1. Comprobar que los puertos de A están libres (si hay un MySQL o demo local ocupando `3306/8760/8080`, detenerlo primero):
   ```powershell
   Get-NetTCPConnection -State Listen -LocalPort $mysqlPort,$eurekaPort,$gatewayPort -ErrorAction SilentlyContinue
   ```
2. **Solo si Windows Firewall bloquea conexiones desde B o C**, crear una regla acotada a sus IP de Tailscale y puertos requeridos (en PowerShell como Administrador):
   ```powershell
   New-NetFirewallRule -DisplayName "Liga1-Tailscale-LaptopA" -Direction Inbound -Action Allow -Protocol TCP -LocalPort $mysqlPort,$eurekaPort,$gatewayPort -RemoteAddress $laptopB,$laptopC -Profile Any
   ```
3. Arrancar `mysql`, `eureka` y `gateway`:
   ```powershell
   docker compose --env-file demo-loadbalancer/.env.lan -f demo-loadbalancer/compose.lan.yaml --profile laptop-a up -d --build --wait --wait-timeout 240
   docker compose --env-file demo-loadbalancer/.env.lan -f demo-loadbalancer/compose.lan.yaml --profile laptop-a ps
   ```
4. **Resultado esperado:** los tres contenedores (`mysql`, `eureka`, `gateway`) muestran estado `healthy` y `Invoke-WebRequest "$eurekaUrl/eureka/apps" -UseBasicParsing` devuelve `200`. **Avisar a Laptop B** que ya puede iniciar.

---

## Laptop B — Equipos y Partidos (`Servicio01-A` y `Servicio02`)

### 1. Instalar requisitos y unirse a la red Tailscale
1. Instalar **Git**, **Docker Desktop** (motor Linux y Compose activos) y **Tailscale**.
2. Aceptar la invitación de Daniel con **tu propia cuenta de Tailscale** e iniciar sesión.
3. Confirmar conexión con A y compartir tu IPv4 de Tailscale:
   ```powershell
   tailscale status
   tailscale ip -4
   ```

### 2. Obtener el código y verificar el mismo SHA que Laptop A
- **Si partes de cero:**
  ```powershell
  git clone --branch implementacion-liga1-lan https://github.com/JMarkoFlores/Liga1-peruana-futbol.git
  cd Liga1-peruana-futbol
  ```
- **Si ya tienes un clon:**
  ```powershell
  cd Liga1-peruana-futbol
  git fetch origin
  git checkout implementacion-liga1-lan
  git pull --ff-only origin implementacion-liga1-lan
  ```
- **Verificar rama y SHA idéntico al de Daniel:**
  ```powershell
  git branch --show-current
  git rev-parse HEAD
  git status -sb
  ```

### 3. Configurar `.env.lan` y cargar variables PowerShell
```powershell
Copy-Item demo-loadbalancer/.env.lan.example demo-loadbalancer/.env.lan
```
Editar `demo-loadbalancer/.env.lan`:
- `LAPTOP_A_IP`, `LAPTOP_B_IP`, `LAPTOP_C_IP`: las tres IPv4 de Tailscale (`100.x.y.z`).
- `MYSQL_PASSWORD`: la **misma clave de aplicación** configurada en Laptop A (`MYSQL_ROOT_PASSWORD` solo lo usa MySQL en A; conservar el valor de ejemplo o uno distinto en B).

Cargar variables en PowerShell desde la raíz del repositorio:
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

### 4. Comprobar puertos, acceso a A y arrancar `laptop-b`
1. Comprobar puertos locales libres y conectividad TCP hacia MySQL y Eureka en A (solo avanzar cuando ambos den `TcpTestSucceeded : True`):
   ```powershell
   Get-NetTCPConnection -State Listen -LocalPort $replicaAPort,$servicio02Port -ErrorAction SilentlyContinue
   Test-NetConnection $laptopA -Port $mysqlPort
   Test-NetConnection $laptopA -Port $eurekaPort
   ```
2. **Solo si Windows Firewall bloquea conexiones entrantes desde A o C**, abrir únicamente hacia sus IP de Tailscale:
   ```powershell
   New-NetFirewallRule -DisplayName "Liga1-Tailscale-LaptopB" -Direction Inbound -Action Allow -Protocol TCP -LocalPort $replicaAPort,$servicio02Port -RemoteAddress $laptopA,$laptopC -Profile Any
   ```
3. Arrancar `servicio01-a` y `servicio02`:
   ```powershell
   docker compose --env-file demo-loadbalancer/.env.lan -f demo-loadbalancer/compose.lan.yaml --profile laptop-b up -d --build --wait --wait-timeout 240
   docker compose --env-file demo-loadbalancer/.env.lan -f demo-loadbalancer/compose.lan.yaml --profile laptop-b ps
   ```
4. Confirmar en Eureka que `Servicio01-A` y `Servicio02` figuran `UP` con la IP de Tailscale de B y sus puertos publicados:
   ```powershell
   (Invoke-RestMethod "$eurekaUrl/eureka/apps" -Headers @{Accept='application/json'}).applications.application |
     ForEach-Object { $n=$_.name; $_.instance | ForEach-Object { "$n | $($_.instanceId) | $($_.status) | $($_.hostName) / $($_.ipAddr):$($_.port.'$')" } }
   ```
   **Resultado esperado:** `SERVICIO01 | Servicio01-A | UP | <IP_B>:<replicaAPort>` y `SERVICIO02 | Servicio02 | UP | <IP_B>:<servicio02Port>`. **Avisar a Laptop C** que ya puede iniciar.

---

## Laptop C — Equipos, Tabla de Posiciones y pruebas (`Servicio01-B` y `Servicio03`)

### 1. Instalar requisitos y unirse a la red Tailscale
1. Instalar **Git**, **Docker Desktop** (motor Linux y Compose activos), **Tailscale**, **Postman Desktop** y opcionalmente **Node.js/npm** (para Newman CLI).
2. Aceptar la invitación de Daniel con **tu propia cuenta de Tailscale** e iniciar sesión.
3. Confirmar conexión con A y B, y compartir tu IPv4 de Tailscale:
   ```powershell
   tailscale status
   tailscale ip -4
   ```

### 2. Obtener el código y verificar el mismo SHA que Laptop A y B
- **Si partes de cero:**
  ```powershell
  git clone --branch implementacion-liga1-lan https://github.com/JMarkoFlores/Liga1-peruana-futbol.git
  cd Liga1-peruana-futbol
  ```
- **Si ya tienes un clon:**
  ```powershell
  cd Liga1-peruana-futbol
  git fetch origin
  git checkout implementacion-liga1-lan
  git pull --ff-only origin implementacion-liga1-lan
  ```
- **Verificar rama y SHA idéntico al del grupo:**
  ```powershell
  git branch --show-current
  git rev-parse HEAD
  git status -sb
  ```

### 3. Configurar `.env.lan` y cargar variables PowerShell
```powershell
Copy-Item demo-loadbalancer/.env.lan.example demo-loadbalancer/.env.lan
```
Editar `demo-loadbalancer/.env.lan` con las tres IPv4 de Tailscale (`100.x.y.z`) y la misma `MYSQL_PASSWORD` de aplicación usada en A y B.

Cargar variables en PowerShell desde la raíz del repositorio:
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

### 4. Comprobar puertos, conectividad con A y B, y arrancar `laptop-c`
1. Comprobar puertos locales libres y conectividad TCP hacia MySQL/Eureka/Gateway en A y hacia `Servicio01-A`/`Servicio02` en B:
   ```powershell
   Get-NetTCPConnection -State Listen -LocalPort $replicaBPort,$servicio03Port -ErrorAction SilentlyContinue
   Test-NetConnection $laptopA -Port $mysqlPort
   Test-NetConnection $laptopA -Port $eurekaPort
   Test-NetConnection $laptopA -Port $gatewayPort
   Test-NetConnection $laptopB -Port $replicaAPort
   Test-NetConnection $laptopB -Port $servicio02Port
   ```
2. **Solo si Windows Firewall bloquea tráfico entrante desde A**, abrir únicamente hacia `$laptopA`:
   ```powershell
   New-NetFirewallRule -DisplayName "Liga1-Tailscale-LaptopC" -Direction Inbound -Action Allow -Protocol TCP -LocalPort $replicaBPort,$servicio03Port -RemoteAddress $laptopA -Profile Any
   ```
3. Arrancar `servicio01-b` y `servicio03`:
   ```powershell
   docker compose --env-file demo-loadbalancer/.env.lan -f demo-loadbalancer/compose.lan.yaml --profile laptop-c up -d --build --wait --wait-timeout 240
   docker compose --env-file demo-loadbalancer/.env.lan -f demo-loadbalancer/compose.lan.yaml --profile laptop-c ps
   ```
4. Verificar en Eureka que las 5 aplicaciones (`PASARELA-GATEWAY`, `Servicio01-A`, `Servicio01-B`, `SERVICIO02`, `SERVICIO03`) están `UP` con las IP de Tailscale y puertos publicados de cada laptop:
   ```powershell
   (Invoke-RestMethod "$eurekaUrl/eureka/apps" -Headers @{Accept='application/json'}).applications.application |
     ForEach-Object { $n=$_.name; $_.instance | ForEach-Object { "$n | $($_.instanceId) | $($_.status) | $($_.hostName) / $($_.ipAddr):$($_.port.'$')" } }
   ```
5. **En Laptop A**, comprobar que el Gateway alcanza todos los servicios publicados en B y C antes de comenzar las pruebas desde C:
   ```powershell
   Test-NetConnection $laptopB -Port $replicaAPort
   Test-NetConnection $laptopB -Port $servicio02Port
   Test-NetConnection $laptopC -Port $replicaBPort
   Test-NetConnection $laptopC -Port $servicio03Port
   Invoke-WebRequest "http://${laptopB}:${replicaAPort}/api/equipos" -UseBasicParsing | Select-Object StatusCode
   Invoke-WebRequest "http://${laptopB}:${servicio02Port}/api/partidos" -UseBasicParsing | Select-Object StatusCode
   Invoke-WebRequest "http://${laptopC}:${replicaBPort}/api/equipos" -UseBasicParsing | Select-Object StatusCode
   Invoke-WebRequest "http://${laptopC}:${servicio03Port}/api/tabla-posiciones" -UseBasicParsing | Select-Object StatusCode
   ```
6. **Configurar Postman en Laptop C:**
   - Importar [Liga1-LoadBalancer.postman_collection.json](../postman/Liga1-LoadBalancer.postman_collection.json) y [Liga1-LAN.postman_environment.json](../postman/Liga1-LAN.postman_environment.json).
   - Seleccionar el entorno **Liga1 - LAN (ejemplo)** y editar `baseUrl` con el valor exacto de `$gatewayUrl` (`http://<IP_TAILSCALE_A>:<GATEWAY_PORT>`), manteniendo `runMode=balanceo`, `expectedInstanceA=Servicio01-A` y `expectedInstanceB=Servicio01-B`.

---

## Pruebas completas desde Laptop C (escenario Tailscale)

### A. Calentamiento y serie de 12 GET por la misma URL
1. Ejecutar el calentamiento tolerante a fallos transitorios hasta observar **HTTP 200** de ambas réplicas en `X-Instancia`:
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
       throw "No se observaron respuestas 200 de Servicio01-A y Servicio01-B; no iniciar la serie."
   }
   Write-Output "Habilitada la serie de 12 GET."
   ```
2. Ejecutar **12 GET** consecutivos a `{{baseUrl}}/api/equipos`:
   - En **Postman Runner:** carpeta **02 - Serie de balanceo**, solicitud **GET equipos - medir reparto**, entorno **Liga1 - LAN (ejemplo)**, **12 iteraciones**, **Delay 100 ms**.
   - O con **Newman**:
     ```powershell
     npm.cmd exec --yes --package=newman@6.2.3 -- newman run demo-loadbalancer/postman/Liga1-LoadBalancer.postman_collection.json -e demo-loadbalancer/postman/Liga1-LAN.postman_environment.json --env-var "baseUrl=$gatewayUrl" --folder "02 - Serie de balanceo" -n 12 --delay-request 100 --timeout-request 5000 --timeout-script 5000
     ```
   - **Evidencia a guardar:** captura del Runner/Newman mostrando **12 HTTP 200**, **53 aserciones aprobadas**, **0 fallos** y conteos positivos de `Servicio01-A` y `Servicio01-B` (cualquier reparto que incluya ambas).

### B. Registro de partido, tabla de posiciones y evidencia `Servicio03 → Servicio02`
Ejecutar solo después de confirmar que `servicio03` está `healthy`:
```powershell
$refTabla   = (Invoke-WebRequest "$gatewayUrl/api/tabla-posiciones" -UseBasicParsing -Headers @{Accept='application/json'}).Content
$refResumen = (Invoke-WebRequest "$gatewayUrl/api/partidos-resumen" -UseBasicParsing -Headers @{Accept='application/json'}).Content

$payload = '{"equipoLocal":"Universitario","equipoVisitante":"Alianza Lima","golesLocal":3,"golesVisitante":0,"fecha":"2026-02-22","jornada":4}'
$created = Invoke-WebRequest "$gatewayUrl/api/partidos" -Method Post -ContentType "application/json" -Body $payload -UseBasicParsing
$matchId = ($created.Content | ConvertFrom-Json).id
Write-Output "Registro: HTTP $($created.StatusCode) id=$matchId"

Invoke-WebRequest "$gatewayUrl/api/partidos/$matchId" -UseBasicParsing | Select-Object StatusCode, Content
(Invoke-WebRequest "$gatewayUrl/api/partidos-resumen" -UseBasicParsing).Content | ConvertFrom-Json | Where-Object id -eq $matchId
(Invoke-WebRequest "$gatewayUrl/api/tabla-posiciones" -UseBasicParsing).Content | ConvertFrom-Json | Where-Object { $_.equipo -in @('Universitario','Alianza Lima') }

docker compose --env-file demo-loadbalancer/.env.lan -f demo-loadbalancer/compose.lan.yaml --profile laptop-c logs --tail 15 servicio03
```
**Evidencia a guardar:** salida con `HTTP 201`, `id`, consulta por ID, aparición en resumen, incremento de `+3` puntos para `Universitario` en la tabla y líneas del log de `servicio03` mostrando `Servicio03 -> Servicio02 GET http://Servicio02/api/partidos OK`.

### C. Reinicio de MySQL en A conservando volumen, consulta por ID y limpieza
1. **En Laptop A**, reiniciar únicamente `mysql` (sin `-v`) y esperar hasta que vuelva a `healthy`:
   ```powershell
   docker compose --env-file demo-loadbalancer/.env.lan -f demo-loadbalancer/compose.lan.yaml --profile laptop-a restart mysql
   $deadline = [DateTime]::UtcNow.AddSeconds(120)
   do {
       $mysqlHealth = docker inspect liga1-lan-demo-mysql-1 --format '{{.State.Health.Status}}'
       if ($mysqlHealth -eq 'healthy') { break }
       Start-Sleep -Seconds 2
   } while ([DateTime]::UtcNow -lt $deadline)
   if ($mysqlHealth -ne 'healthy') { throw "MySQL no alcanzo healthy: $mysqlHealth" }
   Write-Output "MySQL healthy confirmado."
   ```
2. **En Laptop C**, consultar el mismo `$matchId` (con reintento acotado si el pool reconecta), eliminar **únicamente** ese partido de prueba y verificar restauración exacta:
   ```powershell
   $deadline = [DateTime]::UtcNow.AddSeconds(60)
   $persisted = $null
   while ([DateTime]::UtcNow -lt $deadline) {
       try {
           $persisted = Invoke-WebRequest "$gatewayUrl/api/partidos/$matchId" -UseBasicParsing -Headers @{Accept='application/json'}
           if ($persisted.StatusCode -eq 200) { break }
       } catch { Start-Sleep -Seconds 2 }
   }
   if ($null -eq $persisted -or $persisted.StatusCode -ne 200) { throw "Fallo persistencia del partido $matchId." }
   Write-Output "Persistencia OK: HTTP $($persisted.StatusCode) $($persisted.Content)"

   $del = Invoke-WebRequest "$gatewayUrl/api/partidos/$matchId" -Method Delete -UseBasicParsing
   Write-Output "Eliminacion: HTTP $($del.StatusCode)"

   $afterTabla   = (Invoke-WebRequest "$gatewayUrl/api/tabla-posiciones" -UseBasicParsing -Headers @{Accept='application/json'}).Content
   $afterResumen = (Invoke-WebRequest "$gatewayUrl/api/partidos-resumen" -UseBasicParsing -Headers @{Accept='application/json'}).Content
   Write-Output "tabla_restaurada=$($afterTabla -eq $refTabla) resumen_restaurado=$($afterResumen -eq $refResumen)"
   ```
**Evidencia a guardar:** estado `healthy` de MySQL en A, `HTTP 200` del partido tras el reinicio, `HTTP 204` de `DELETE` y `tabla_restaurada=True resumen_restaurado=True`.

---

## Diagnóstico rápido de fallos (Tailscale)

- **Falla un puerto TCP (`TcpTestSucceeded : False`):** comprobar `tailscale status` en ambas laptops, probar `tailscale ping <IP_DESTINO>`, confirmar que el contenedor está escuchando (`Get-NetTCPConnection`) y revisar la regla acotada del Firewall de Windows en la máquina destino. No usar port forwarding del router.
- **Eureka anuncia una IP interna (`172.x.x.x`) o puerto equivocado:** revisar que `demo-loadbalancer/.env.lan` tenga las IPv4 de Tailscale (`100.x.y.z`) y los puertos correctos en `LAPTOP_A_IP`, `LAPTOP_B_IP` y `LAPTOP_C_IP`, y recrear el servicio con `--force-recreate`.
- **Gateway solo devuelve una réplica (`Servicio01-A` o `Servicio01-B`):** comprobar en `$eurekaUrl/eureka/apps` que **ambas** instancias estén `UP` bajo `SERVICIO01` con sus IP de Tailscale, verificar desde A que `Test-NetConnection $laptopB -Port $replicaAPort` y `Test-NetConnection $laptopC -Port $replicaBPort` funcionen, y esperar hasta 40 s a que Gateway refresque su caché de Eureka.

---

## Detener conservando datos (sin `-v`)

```powershell
# En cada laptop según su perfil (laptop-a, laptop-b o laptop-c):
docker compose --env-file demo-loadbalancer/.env.lan -f demo-loadbalancer/compose.lan.yaml --profile <rol> down
```
