# Despliegue y prueba LAN en tres laptops

Configuración distribuida mediante [compose.lan.yaml](../compose.lan.yaml) (`liga1-lan-demo`) con volumen independiente `liga1-lan-demo_mysql-lan-data` y esquema MySQL **`sistema`**. Conserva operativo [compose.yaml](../compose.yaml) para ejecución local en un solo equipo.

## 1. Preparación

### 1.1 Misma versión del código en las tres laptops

En **Laptop A, Laptop B y Laptop C**, verificar que la rama, el commit y el estado coincidan exactamente antes de construir (si se sincroniza sin `push`, usar el archivo `.bundle` en Laptop B y Laptop C):

```powershell
git branch --show-current
git rev-parse HEAD
git status -sb
```

El SHA devuelto por `git rev-parse HEAD` debe ser idéntico en las tres laptops y la rama activa debe ser `implementacion-liga1-lan`.

### 1.2 Preparar `.env.lan` y cargar variables PowerShell

Copiar [.env.lan.example](../.env.lan.example) a `demo-loadbalancer/.env.lan` (ignorado por Git) en las tres laptops con las **mismas** IPs LAN y credenciales MySQL:

```powershell
Copy-Item demo-loadbalancer/.env.lan.example demo-loadbalancer/.env.lan
```

Editar `LAPTOP_A_IP`, `LAPTOP_B_IP`, `LAPTOP_C_IP`, `MYSQL_ROOT_PASSWORD` y `MYSQL_PASSWORD`. El esquema utilizado por `mysql`, `Servicio01` y `Servicio02` es **`sistema`** (`MYSQL_DATABASE=sistema`), inicializado automáticamente al crear `liga1-lan-demo_mysql-lan-data` con [script_sistema_bd.sql](../../Servicio01/script_sistema_bd.sql) y [99-demo-ready.sql](../mysql/99-demo-ready.sql).

En **cualquier sesión PowerShell** de las laptops A, B o C (desde la raíz del repositorio), cargar en variables las IPs y puertos configurados en `demo-loadbalancer/.env.lan` sin imprimir contraseñas:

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

### 1.3 Distribución de roles y detección de puertos ocupados

| Laptop | Perfil Compose | Servicios y variables de puerto |
| --- | --- | --- |
| **Laptop A** | `laptop-a` | `mysql` (`$mysqlPort`), `eureka` (`$eurekaPort`), `gateway` (`$gatewayPort`) |
| **Laptop B** | `laptop-b` | `servicio01-a` (`Servicio01-A`, `$replicaAPort`), `servicio02` (`$servicio02Port`) |
| **Laptop C** | `laptop-c` | `servicio01-b` (`Servicio01-B`, `$replicaBPort`), `servicio03` (`$servicio03Port`) + Navegador / Postman |

Antes de levantar los contenedores, comprobar en cada laptop (con las variables cargadas) que sus puertos no estén ocupados:

```powershell
# Laptop A:
Get-NetTCPConnection -State Listen -LocalPort $mysqlPort,$eurekaPort,$gatewayPort -ErrorAction SilentlyContinue
# Laptop B:
Get-NetTCPConnection -State Listen -LocalPort $replicaAPort,$servicio02Port -ErrorAction SilentlyContinue
# Laptop C:
Get-NetTCPConnection -State Listen -LocalPort $replicaBPort,$servicio03Port -ErrorAction SilentlyContinue
```

Si algún puerto aparece ocupado (por ejemplo, MySQL local o una demo previa), detener el servicio previo o ajustar la variable de puerto correspondiente en `demo-loadbalancer/.env.lan` en **las tres laptops**. Habilitar reglas de entrada del firewall en la subred LAN para los puertos de cada laptop.

### 1.4 Orden de arranque y conectividad entre componentes

Ejecutar desde la raíz del repositorio:

1. **Laptop A (iniciar primero y esperar `healthy`):**
   ```powershell
   docker compose --env-file demo-loadbalancer/.env.lan -f demo-loadbalancer/compose.lan.yaml --profile laptop-a up -d --build --wait --wait-timeout 240
   ```
2. **Laptop B (comprobar alcance TCP a MySQL y Eureka de Laptop A, luego iniciar):**
   ```powershell
   Test-NetConnection $laptopA -Port $mysqlPort
   Test-NetConnection $laptopA -Port $eurekaPort
   docker compose --env-file demo-loadbalancer/.env.lan -f demo-loadbalancer/compose.lan.yaml --profile laptop-b up -d --build --wait --wait-timeout 240
   ```
3. **Laptop C (comprobar alcance TCP a Laptop A y Laptop B, luego iniciar):**
   ```powershell
   Test-NetConnection $laptopA -Port $mysqlPort
   Test-NetConnection $laptopA -Port $eurekaPort
   Test-NetConnection $laptopA -Port $gatewayPort
   Test-NetConnection $laptopB -Port $replicaAPort
   Test-NetConnection $laptopB -Port $servicio02Port
   docker compose --env-file demo-loadbalancer/.env.lan -f demo-loadbalancer/compose.lan.yaml --profile laptop-c up -d --build --wait --wait-timeout 240
   ```
4. **Comprobación desde Laptop A hacia los servicios publicados en Laptop B y Laptop C:**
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

### 1.5 Verificar instancias `UP` en Eureka con IP LAN y puerto publicado

Desde Laptop C (con las variables cargadas):

```powershell
(Invoke-RestMethod "$eurekaUrl/eureka/apps" -Headers @{Accept='application/json'}).applications.application |
  ForEach-Object { $n=$_.name; $_.instance | ForEach-Object { "$n | $($_.instanceId) | $($_.status) | $($_.hostName) / $($_.ipAddr):$($_.port.'$')" } }
```

Confirmar `UP` para:
- `PASARELA-GATEWAY` (`${laptopA}:${gatewayPort}`)
- `SERVICIO01`: `Servicio01-A` (`${laptopB}:${replicaAPort}`) y `Servicio01-B` (`${laptopC}:${replicaBPort}`)
- `SERVICIO02` (`${laptopB}:${servicio02Port}`)
- `SERVICIO03` (`${laptopC}:${servicio03Port}`)

## 2. Balanceo desde Laptop C (Postman / Newman)

1. Importar en Postman Desktop la colección [Liga1-LoadBalancer.postman_collection.json](../postman/Liga1-LoadBalancer.postman_collection.json) y el entorno [Liga1-LAN.postman_environment.json](../postman/Liga1-LAN.postman_environment.json), ajustando `baseUrl` al valor de `$gatewayUrl` (`http://${laptopA}:${gatewayPort}`).
2. **Calentamiento previo obligatorio con tolerancia a fallos transitorios:** esperar en un plazo acotado (120 s) hasta que el Gateway responda **HTTP 200** tanto con `Servicio01-A` como con `Servicio01-B` en `X-Instancia`. **No habilitar ni iniciar** la serie de 12 GET si no se observaron ambas identidades con 200:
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
       throw "No se observaron respuestas 200 de ambas replicas (Servicio01-A y Servicio01-B) antes de iniciar la serie."
   }
   Write-Output "Habilitada la serie de 12 GET: ambas replicas respondieron 200."
   ```
3. Iniciar una **serie nueva de 12 GET** a `{{baseUrl}}/api/equipos`:
   - En **Postman Runner:** carpeta **02 - Serie de balanceo**, única solicitud **GET equipos - medir reparto**, entorno **Liga1 - LAN (ejemplo)**, **12 iteraciones**, **Delay 100 ms**.
   - Equivalente CLI con Newman desde Laptop C (usando `$gatewayUrl`):
     ```powershell
     npm.cmd exec --yes --package=newman@6.2.3 -- newman run demo-loadbalancer/postman/Liga1-LoadBalancer.postman_collection.json -e demo-loadbalancer/postman/Liga1-LAN.postman_environment.json --env-var "baseUrl=$gatewayUrl" --folder "02 - Serie de balanceo" -n 12 --delay-request 100 --timeout-request 5000 --timeout-script 5000
     ```
   - Verificar **12 HTTP 200**, **53 aserciones aprobadas**, **0 fallos** y conteos positivos para **ambas** réplicas (`Servicio01-A` y `Servicio01-B`, aceptando cualquier reparto que incluya ambas).

## 3. Registro y comunicación (`Servicio03 -> Servicio02`)

La tabla de posiciones se comprueba **después** de que `Servicio03` esté `healthy` y pueda consultar a `Servicio02` vía Eureka.

1. **Guardar estado previo de tabla y resumen desde Laptop C:**
   ```powershell
   $refTabla   = (Invoke-WebRequest "$gatewayUrl/api/tabla-posiciones" -UseBasicParsing -Headers @{Accept='application/json'}).Content
   $refResumen = (Invoke-WebRequest "$gatewayUrl/api/partidos-resumen" -UseBasicParsing -Headers @{Accept='application/json'}).Content
   ```
2. **Registrar un partido de prueba por el Gateway (esperar `201` y guardar `$matchId`):**
   ```powershell
   $payload = '{"equipoLocal":"Universitario","equipoVisitante":"Alianza Lima","golesLocal":3,"golesVisitante":0,"fecha":"2026-02-22","jornada":4}'
   $created = Invoke-WebRequest "$gatewayUrl/api/partidos" -Method Post -ContentType "application/json" -Body $payload -UseBasicParsing
   $matchId = ($created.Content | ConvertFrom-Json).id
   "$($created.StatusCode) id=$matchId $($created.Content)"
   ```
3. **Consultar el partido por ID, comprobar resumen y tabla de posiciones:**
   ```powershell
   Invoke-WebRequest "$gatewayUrl/api/partidos/$matchId" -UseBasicParsing
   (Invoke-WebRequest "$gatewayUrl/api/partidos-resumen" -UseBasicParsing).Content | ConvertFrom-Json | Where-Object id -eq $matchId
   (Invoke-WebRequest "$gatewayUrl/api/tabla-posiciones" -UseBasicParsing).Content | ConvertFrom-Json | Where-Object { $_.equipo -in @('Universitario','Alianza Lima') }
   ```
4. **Capturar evidencia `Servicio03 -> Servicio02` en Laptop C:**
   ```powershell
   docker compose --env-file demo-loadbalancer/.env.lan -f demo-loadbalancer/compose.lan.yaml --profile laptop-c logs --tail 20 servicio03
   ```

## 4. Persistencia y limpieza

1. **En Laptop A**, reiniciar MySQL de forma controlada **sin borrar el volumen** (`-v` prohibido) y esperar hasta que su estado vuelva a **`healthy`** antes de consultar desde Laptop C:
   ```powershell
   docker compose --env-file demo-loadbalancer/.env.lan -f demo-loadbalancer/compose.lan.yaml --profile laptop-a restart mysql
   $deadline = [DateTime]::UtcNow.AddSeconds(120)
   do {
       $mysqlHealth = docker inspect liga1-lan-demo-mysql-1 --format '{{.State.Health.Status}}'
       if ($mysqlHealth -eq 'healthy') { break }
       Start-Sleep -Seconds 2
   } while ([DateTime]::UtcNow -lt $deadline)
   if ($mysqlHealth -ne 'healthy') { throw "MySQL no alcanzo healthy tras reiniciar: $mysqlHealth" }
   Write-Output "MySQL healthy confirmado."
   ```
2. **Desde Laptop C** (una vez MySQL reportado `healthy` en Laptop A), consultar el mismo partido por ID tolerando la reconexión inicial del pool si hiciera falta:
   ```powershell
   $deadline = [DateTime]::UtcNow.AddSeconds(60)
   $persisted = $null
   while ([DateTime]::UtcNow -lt $deadline) {
       try {
           $persisted = Invoke-WebRequest "$gatewayUrl/api/partidos/$matchId" -UseBasicParsing -Headers @{Accept='application/json'}
           if ($persisted.StatusCode -eq 200) { break }
       } catch {
           Start-Sleep -Seconds 2
       }
   }
   if ($null -eq $persisted -or $persisted.StatusCode -ne 200) { throw "No se pudo consultar el partido $matchId tras reiniciar MySQL." }
   "$($persisted.StatusCode) $($persisted.Content)"
   ```
3. **Eliminar únicamente el partido de prueba y verificar restauración exacta:**
   ```powershell
   Invoke-WebRequest "$gatewayUrl/api/partidos/$matchId" -Method Delete -UseBasicParsing
   $afterTabla   = (Invoke-WebRequest "$gatewayUrl/api/tabla-posiciones" -UseBasicParsing -Headers @{Accept='application/json'}).Content
   $afterResumen = (Invoke-WebRequest "$gatewayUrl/api/partidos-resumen" -UseBasicParsing -Headers @{Accept='application/json'}).Content
   "tabla_restaurada=$($afterTabla -eq $refTabla) resumen_restaurado=$($afterResumen -eq $refResumen)"
   ```

## 5. Detener conservando datos

En cada laptop con su perfil (`laptop-a`, `laptop-b` o `laptop-c`), sin `-v`:

```powershell
docker compose --env-file demo-loadbalancer/.env.lan -f demo-loadbalancer/compose.lan.yaml --profile <rol> down
```
