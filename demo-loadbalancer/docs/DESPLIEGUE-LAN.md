# Guía 2 — Presentación presencial en la misma red local (LAN)

> **Cuándo usar esta guía:** El **día de la presentación presencial**, cuando las tres laptops están conectadas a la **misma red Wi-Fi o Ethernet** usando sus direcciones **IPv4 locales**. Esta guía es autosuficiente y no requiere Tailscale. Para ensayos remotos desde casas distintas, usar [ENSAYO-REMOTO-TAILSCALE.md](./ENSAYO-REMOTO-TAILSCALE.md).

Despliegue distribuido con [compose.lan.yaml](../compose.lan.yaml) (`liga1-lan-demo`), volumen independiente `liga1-lan-demo_mysql-lan-data` y esquema MySQL **`sistema`**.

---

## Lista de preparación antes de llegar (A, B y C)

Completar **en casa antes de la exposición** (evita depender de internet en el aula):

1. **Herramientas instaladas y comprobadas en A, B y C:**
   ```powershell
   git --version
   docker --version
   docker compose version
   ```
   Confirmar que Docker Desktop tiene activo el **motor Linux**.
2. **Mismo código y mismo commit (`implementacion-liga1-lan`) en A, B y C:**
   ```powershell
   git fetch origin
   git checkout implementacion-liga1-lan
   git pull --ff-only origin implementacion-liga1-lan
   git rev-parse HEAD
   git status -sb
   ```
   Confirmar que las tres laptops devuelven exactamente el mismo SHA.
3. **Imágenes Docker preconstruidas por rol (para operar sin internet):**
   - **Laptop A:** copiar `.env.lan.example` a `.env.lan` temporalmente si aún no existe y construir `laptop-a`:
     ```powershell
     docker compose --env-file demo-loadbalancer/.env.lan -f demo-loadbalancer/compose.lan.yaml --profile laptop-a build
     docker images | Select-String "liga1-loadbalancer-demo|mysql"
     ```
   - **Laptop B:**
     ```powershell
     docker compose --env-file demo-loadbalancer/.env.lan -f demo-loadbalancer/compose.lan.yaml --profile laptop-b build
     docker images | Select-String "liga1-loadbalancer-demo"
     ```
   - **Laptop C:**
     ```powershell
     docker compose --env-file demo-loadbalancer/.env.lan -f demo-loadbalancer/compose.lan.yaml --profile laptop-c build
     docker images | Select-String "liga1-loadbalancer-demo"
     ```
4. **Postman preparado en Laptop C:** dejar importados [Liga1-LoadBalancer.postman_collection.json](../postman/Liga1-LoadBalancer.postman_collection.json) y [Liga1-LAN.postman_environment.json](../postman/Liga1-LAN.postman_environment.json) en Postman Desktop.
5. **Respaldar el `.env.lan` del ensayo remoto (si existe):** antes de editar las IP locales en el lugar de la presentación, guardar un respaldo local fuera de Git:
   ```powershell
   if (Test-Path 'demo-loadbalancer/.env.lan') {
       Copy-Item demo-loadbalancer/.env.lan demo-loadbalancer/.env.lan.tailscale.bak -Force
   }
   ```

---

## Roles, orden de arranque y avisos: A → B → C

| Orden | Laptop | Perfil Compose | Servicios y puertos TCP | Aviso |
| :---: | --- | --- | --- | --- |
| **1** | **Laptop A — Daniel** | `laptop-a` | `mysql` (`3306`), `eureka` (`8760`), `gateway` (`8080`) | Avisa a **B** cuando los 3 contenedores estén `healthy` |
| **2** | **Laptop B — Equipos y Partidos** | `laptop-b` | `servicio01-a` (`Servicio01-A`, `8761`), `servicio02` (`8762`) | Avisa a **C** cuando `Servicio01-A` y `Servicio02` estén `UP` en Eureka |
| **3** | **Laptop C — Equipos, Tabla y demo** | `laptop-c` | `servicio01-b` (`Servicio01-B`, `8761`), `servicio03` (`8763`) + Postman / Navegador | Verifica sus servicios, actualiza `baseUrl` y prueba el portal |

---

## Al llegar al lugar: pasos por laptop

### Laptop A — Daniel (MySQL, Eureka y Gateway)

1. **Identificar la IPv4 local** de la interfaz Wi-Fi o Ethernet conectada a la red compartida (descartar `100.x` de Tailscale o `169.254.x`):
   ```powershell
   Get-NetIPAddress -AddressFamily IPv4 |
     Where-Object { $_.InterfaceAlias -match 'Wi-Fi|Ethernet' -and $_.IPAddress -notlike '169.254.*' -and $_.PrefixOrigin -ne 'WellKnown' } |
     Select-Object InterfaceAlias, IPAddress
   ```
   Recopilar las IPv4 locales de **B** y **C** y pasar las tres IP al grupo.
2. **Respaldar `.env.lan` remoto (si existe) y actualizar con las IP locales:**
   ```powershell
   if (Test-Path 'demo-loadbalancer/.env.lan') {
       Copy-Item demo-loadbalancer/.env.lan demo-loadbalancer/.env.lan.tailscale.bak -Force
   } else {
       Copy-Item demo-loadbalancer/.env.lan.example demo-loadbalancer/.env.lan
   }
   ```
   Editar `demo-loadbalancer/.env.lan` poniendo en `LAPTOP_A_IP`, `LAPTOP_B_IP`, `LAPTOP_C_IP` las IPv4 locales reales. Distinguir:
   - `MYSQL_PASSWORD`: clave de aplicación compartida por A, B y C (no cambiarla si el volumen `liga1-lan-demo_mysql-lan-data` ya fue inicializado; las variables de MySQL solo se aplican al crear el volumen).
   - `MYSQL_ROOT_PASSWORD`: clave root usada únicamente por MySQL en A.
3. **Cargar variables PowerShell y liberar puertos si hay una demo previa activa:**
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

   # Si la demo local de un solo equipo estaba corriendo, detenerla sin -v para liberar 8080/8760:
   if (Test-Path 'demo-loadbalancer/.env') {
       docker compose --env-file demo-loadbalancer/.env -f demo-loadbalancer/compose.yaml --profile sistema-completo down
   }
   Get-NetTCPConnection -State Listen -LocalPort $mysqlPort,$eurekaPort,$gatewayPort -ErrorAction SilentlyContinue
   ```
4. **Recrear y arrancar MySQL, Eureka y Gateway conservando el volumen de MySQL** (el flag `--force-recreate` aplica las nuevas IP locales reemplazando las de Tailscale sin tocar `liga1-lan-demo_mysql-lan-data`, y `--no-build` reutiliza las imágenes preconstruidas aunque no haya internet):
   ```powershell
   docker compose --env-file demo-loadbalancer/.env.lan -f demo-loadbalancer/compose.lan.yaml --profile laptop-a up -d --no-build --force-recreate --wait --wait-timeout 240
   docker compose --env-file demo-loadbalancer/.env.lan -f demo-loadbalancer/compose.lan.yaml --profile laptop-a ps
   ```
   *(Si aún no se construyeron las imágenes en A, omitir `--no-build` y usar `--build`.)*
5. **Visto bueno para B:** confirmar que `mysql`, `eureka` y `gateway` aparecen `healthy` y que `Invoke-WebRequest "$eurekaUrl/eureka/apps" -UseBasicParsing` devuelve `200`. **Avisar a Laptop B.**

---

### Laptop B — Equipos y Partidos (`Servicio01-A` y `Servicio02`)

1. **Comprobar red local e IPv4** (debe estar en la misma subred que A) y enviar la IPv4 local a Daniel:
   ```powershell
   Get-NetIPAddress -AddressFamily IPv4 |
     Where-Object { $_.InterfaceAlias -match 'Wi-Fi|Ethernet' -and $_.IPAddress -notlike '169.254.*' -and $_.PrefixOrigin -ne 'WellKnown' } |
     Select-Object InterfaceAlias, IPAddress
   ```
2. **Respaldar `.env.lan` remoto (si existe), actualizar con las IP locales y cargar variables:**
   ```powershell
   if (Test-Path 'demo-loadbalancer/.env.lan') {
       Copy-Item demo-loadbalancer/.env.lan demo-loadbalancer/.env.lan.tailscale.bak -Force
   } else {
       Copy-Item demo-loadbalancer/.env.lan.example demo-loadbalancer/.env.lan
   }
   ```
   Editar `LAPTOP_A_IP`, `LAPTOP_B_IP`, `LAPTOP_C_IP` y verificar la misma `MYSQL_PASSWORD` de aplicación que A. Luego cargar las variables:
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
3. **Probar conectividad hacia A y liberar puertos locales si había una demo previa:**
   ```powershell
   Get-NetTCPConnection -State Listen -LocalPort $replicaAPort,$servicio02Port -ErrorAction SilentlyContinue
   Test-NetConnection $laptopA -Port $mysqlPort
   Test-NetConnection $laptopA -Port $eurekaPort
   ```
4. **Recrear y arrancar `laptop-b` con las IP locales:**
   ```powershell
   docker compose --env-file demo-loadbalancer/.env.lan -f demo-loadbalancer/compose.lan.yaml --profile laptop-b up -d --no-build --force-recreate --wait --wait-timeout 240
   ```
5. **Confirmar registros en Eureka antes de avisar a C:**
   ```powershell
   (Invoke-RestMethod "$eurekaUrl/eureka/apps" -Headers @{Accept='application/json'}).applications.application |
     ForEach-Object { $n=$_.name; $_.instance | ForEach-Object { "$n | $($_.instanceId) | $($_.status) | $($_.hostName) / $($_.ipAddr):$($_.port.'$')" } }
   ```
   Verificar `Servicio01-A` (`${laptopB}:${replicaAPort}`) y `Servicio02` (`${laptopB}:${servicio02Port}`) en estado `UP`. **Avisar a Laptop C.**

---

### Laptop C — Equipos, Tabla de Posiciones y demostración (`Servicio01-B` y `Servicio03`)

1. **Comprobar IPv4 local**, respaldar `.env.lan` remoto (si existe), actualizar `LAPTOP_A_IP`, `LAPTOP_B_IP`, `LAPTOP_C_IP` con las IP locales y cargar variables:
   ```powershell
   if (Test-Path 'demo-loadbalancer/.env.lan') {
       Copy-Item demo-loadbalancer/.env.lan demo-loadbalancer/.env.lan.tailscale.bak -Force
   } else {
       Copy-Item demo-loadbalancer/.env.lan.example demo-loadbalancer/.env.lan
   }
   ```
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
2. **Comprobar conectividad con A y B y puertos locales libres:**
   ```powershell
   Get-NetTCPConnection -State Listen -LocalPort $replicaBPort,$servicio03Port -ErrorAction SilentlyContinue
   Test-NetConnection $laptopA -Port $mysqlPort
   Test-NetConnection $laptopA -Port $eurekaPort
   Test-NetConnection $laptopA -Port $gatewayPort
   Test-NetConnection $laptopB -Port $replicaAPort
   Test-NetConnection $laptopB -Port $servicio02Port
   ```
3. **Recrear y arrancar `laptop-c` con las IP locales:**
   ```powershell
   docker compose --env-file demo-loadbalancer/.env.lan -f demo-loadbalancer/compose.lan.yaml --profile laptop-c up -d --no-build --force-recreate --wait --wait-timeout 240
   ```
4. **Verificar todos los registros `UP` en Eureka** (y desde A comprobar alcance hacia `$laptopB` y `$laptopC`):
   ```powershell
   (Invoke-RestMethod "$eurekaUrl/eureka/apps" -Headers @{Accept='application/json'}).applications.application |
     ForEach-Object { $n=$_.name; $_.instance | ForEach-Object { "$n | $($_.instanceId) | $($_.status) | $($_.hostName) / $($_.ipAddr):$($_.port.'$')" } }
   ```
5. **Actualizar Postman y probar el portal en el navegador antes de exponer:**
   - En Postman (**Liga1 - LAN (ejemplo)**), cambiar `baseUrl` al valor de `$gatewayUrl` (`http://<IP_LOCAL_A>:<GATEWAY_PORT>`).
   - Abrir en el navegador de Laptop C:
     - `$gatewayUrl/` (Portal principal)
     - `$gatewayUrl/equipos.html`
     - `$gatewayUrl/registro.html`
     - `$gatewayUrl/tabla.html`
     - `$gatewayUrl/dashboard.html`
     - `$eurekaUrl/` (Panel de Eureka)

---

## Si el Wi-Fi del lugar bloquea comunicación entre laptops o cambia la red

- **Síntoma (aislamiento de clientes / AP isolation):** las tres laptops tienen IP en la misma subred, pero `Test-NetConnection` entre ellas falla aunque los puertos estén escuchando y el firewall permita la subred local.
- **Acción inmediata:**
  1. Conectar las tres laptops a una red alternativa sin aislamiento (por ejemplo, punto de acceso móvil compartido desde un teléfono o un switch/router Ethernet propio).
  2. Obtener las nuevas IPv4 locales en A, B y C y actualizar `LAPTOP_A_IP`, `LAPTOP_B_IP` y `LAPTOP_C_IP` en `demo-loadbalancer/.env.lan` en las tres máquinas.
  3. Recrear los contenedores con `--force-recreate` en orden **A → B → C** (`up -d --no-build --force-recreate --wait`) — **sin `-v`**, conservando intacto el volumen `liga1-lan-demo_mysql-lan-data`.
  4. Repetir las pruebas `Test-NetConnection` en B, C y A antes de continuar.

---

## Guion de pruebas en vivo desde Laptop C (red local)

### 1. Calentamiento y serie de 12 GET por la misma URL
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
Ejecutar en **Postman Runner** (carpeta **02 - Serie de balanceo**, entorno **Liga1 - LAN (ejemplo)**, **12 iteraciones**, **Delay 100 ms**) o con Newman:
```powershell
npm.cmd exec --yes --package=newman@6.2.3 -- newman run demo-loadbalancer/postman/Liga1-LoadBalancer.postman_collection.json -e demo-loadbalancer/postman/Liga1-LAN.postman_environment.json --env-var "baseUrl=$gatewayUrl" --folder "02 - Serie de balanceo" -n 12 --delay-request 100 --timeout-request 5000 --timeout-script 5000
```
**Evidencia a guardar:** captura del Runner/Newman con **12 HTTP 200**, **53 aserciones aprobadas**, **0 fallos** y conteos de `Servicio01-A` y `Servicio01-B`.

### 2. Registro de partido, tabla de posiciones y llamada `Servicio03 → Servicio02`
Comprobar después de que `servicio03` esté `healthy`:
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
**Evidencia a guardar:** `HTTP 201`, `$matchId`, vista del partido en tabla/resumen y logs de `servicio03` (`Servicio03 -> Servicio02 GET http://Servicio02/api/partidos OK`).

### 3. Reinicio de MySQL en A conservando volumen, consulta por ID y limpieza
1. **En Laptop A**, reiniciar `mysql` sin `-v` y esperar `healthy`:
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
2. **En Laptop C**, consultar `$matchId`, eliminar **únicamente** ese registro de prueba y confirmar retorno exacto al estado previo:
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
**Evidencia a guardar:** estado `healthy` de MySQL en A, `HTTP 200` tras reinicio, `HTTP 204` en `DELETE` y `tabla_restaurada=True resumen_restaurado=True`.

---

## Detener al finalizar la presentación (sin `-v`)

```powershell
# En cada laptop según su perfil (laptop-a, laptop-b o laptop-c):
docker compose --env-file demo-loadbalancer/.env.lan -f demo-loadbalancer/compose.lan.yaml --profile <rol> down
```
