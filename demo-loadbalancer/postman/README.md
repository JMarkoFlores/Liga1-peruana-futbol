# Postman: colección y prueba de balanceo y filtro

Ejecute los comandos PowerShell de esta guía desde la carpeta raíz del proyecto (`Liga1-peruana-futbol`).

## Archivos incluidos

- **Colección:** [`Liga1-LoadBalancer.postman_collection.json`](./Liga1-LoadBalancer.postman_collection.json) (*Liga1 - Taller LoadBalancer*).
- **Entorno para un equipo:** [`Liga1-Local.postman_environment.json`](./Liga1-Local.postman_environment.json).
- **Entorno para 3 laptops en red local (LAN):** [`Liga1-LAN.postman_environment.json`](./Liga1-LAN.postman_environment.json).
- **Validador de estructura sin servidor:** [`Validate-Postman.cjs`](./Validate-Postman.cjs).

## Preparación previa

Asegúrese de que la demo esté levantada según [`demo-loadbalancer/README.md`](../README.md) y verifique Eureka y el calentamiento inicial:

```powershell
./demo-loadbalancer/scripts/Test-Demo.ps1 -TimeoutSeconds 180
```

También puede verificar en <http://localhost:8760/> que `Servicio01-A` y `Servicio01-B` figuren `UP` bajo `SERVICIO01`.

## Importar y ejecutar en Postman Desktop

1. En Postman Desktop, abra **File > Import** (`Ctrl+O`) e importe `Liga1-LoadBalancer.postman_collection.json` (y opcionalmente el entorno `Liga1-Local` o `Liga1-LAN`).
2. Si usa **No Environment**, revise las variables de la colección; si usa un entorno, actualice `baseUrl` en el entorno:

   | Variable | Valor (un equipo) | Valor (3 laptops LAN) |
   | --- | --- | --- |
   | `baseUrl` | `http://localhost:8080` | `http://<IP_LAPTOP_A>:8080` |
   | `runMode` | `balanceo` | `balanceo` |
   | `expectedInstanceA` | `Servicio01-A` | `Servicio01-A` |
   | `expectedInstanceB` | `Servicio01-B` | `Servicio01-B` |

3. Expanda la colección, abra el menú de la carpeta **`02 - Serie de balanceo`** y seleccione **Run folder**.
4. Confirme que únicamente esté seleccionada la solicitud **`GET equipos - medir reparto`**, configure **Iterations = `12`**, **Delay = `100 ms`**, desmarque *Stop run if an error occurs* y pulse **Start run**.
5. **Resultado esperado:** 12 respuestas `HTTP 200`, 53 aserciones aprobadas, cero fallos y respuestas atendidas por ambas réplicas (`Servicio01-A` y `Servicio01-B`) en la cabecera `X-Instancia`.

> Para probar una lectura individual use la carpeta **`01 - Lectura manual`** con `runMode=manual`. Recuerde volver a `runMode=balanceo` antes de lanzar el Runner.

## Prueba del filtro de tráfico consecutivo (`HTTP 429`)

Por defecto, en modo demo el Gateway desactiva el límite consecutivo mediante el perfil `taller-loadbalancer`. Para comprobar el filtro habitual de máximo 2 peticiones consecutivas:

1. Recree únicamente el Gateway con el override [`compose.filtro.yaml`](../compose.filtro.yaml):
   ```powershell
   docker compose --env-file demo-loadbalancer/.env -f demo-loadbalancer/compose.yaml -f demo-loadbalancer/compose.filtro.yaml up -d --no-deps --force-recreate --wait --wait-timeout 120 gateway
   ```
2. Espere ~40 segundos a que Gateway refresque Eureka. Cambie `runMode=filtro` y ejecute **únicamente** la carpeta **`03 - Filtro habitual (aislado)`** con **Iterations = `1`** y **Delay = `100 ms`**.
3. **Resultado esperado:** respuestas `200`, `200` y `429 Too Many Requests`.
4. Restaure el Gateway al finalizar:
   ```powershell
   docker compose --env-file demo-loadbalancer/.env -f demo-loadbalancer/compose.yaml up -d --no-deps --force-recreate --wait --wait-timeout 120 gateway
   ./demo-loadbalancer/scripts/Test-Demo.ps1 -TimeoutSeconds 180
   ```

## Comprobación alternativa por CLI (Newman)

Requiere Node.js/npm instalado:

```powershell
npm.cmd exec --yes --package=newman@6.2.3 -- newman run demo-loadbalancer/postman/Liga1-LoadBalancer.postman_collection.json --folder "02 - Serie de balanceo" -n 12 --delay-request 100 --timeout-request 5000 --timeout-script 5000
```

Validación de estructura de la colección sin levantar servidores:

```powershell
node demo-loadbalancer/postman/Validate-Postman.cjs
```
