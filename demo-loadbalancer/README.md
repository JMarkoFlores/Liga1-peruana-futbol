# Demo Spring Cloud LoadBalancer

Dos réplicas reales de `Servicio01` (`Servicio01-A` y `Servicio01-B`) comparten MySQL, se registran en Eureka y responden a través de `http://localhost:8080/api/equipos`. Cada respuesta incluye la cabecera `X-Instancia` generada por `Servicio01` a partir de su ID en Eureka.

Para el despliegue distribuido en tres laptops sobre red local (LAN), consulte la sección correspondiente en el [README principal](../README.md#opción-2-despliegue-distribuido-en-3-laptops-en-red-local-lan).

## Requisitos y aislamiento

- **Docker Desktop** con motor Linux y Compose activos. No se necesita instalar Java, Maven ni MySQL en el equipo anfitrión (Node.js/npm solo es necesario para pruebas opcionales con Newman).
- Puertos del host `8080`, `8760`, `8761` y `8764` libres (configurables en `.env`).
- Ejecutar los comandos PowerShell **desde la carpeta raíz del proyecto** (`Liga1-peruana-futbol`).
- Compose utiliza el proyecto `liga1-loadbalancer-demo`, su red aislada y el volumen `liga1-loadbalancer-demo_mysql-data`.

## Preparar variables y construir

Genere el archivo `.env` con contraseñas aleatorias locales:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File demo-loadbalancer/scripts/New-DemoEnv.ps1
```

*(Como alternativa, copie [`demo-loadbalancer/.env.example`](./.env.example) a `demo-loadbalancer/.env` y reemplace las dos contraseñas. No cambie las credenciales después de inicializar el volumen por primera vez).*

Valide la configuración y construya los cinco módulos:

```powershell
docker compose --env-file demo-loadbalancer/.env -f demo-loadbalancer/compose.yaml --profile sistema-completo config --quiet
docker compose --env-file demo-loadbalancer/.env -f demo-loadbalancer/compose.yaml --profile sistema-completo build --parallel
```

## Modo mínimo (LoadBalancer de Servicio01)

Incluye MySQL, Eureka, `Servicio01-A`, `Servicio01-B` y Gateway:

```powershell
docker compose --env-file demo-loadbalancer/.env -f demo-loadbalancer/compose.yaml up -d --wait --wait-timeout 240
powershell -NoProfile -ExecutionPolicy Bypass -File demo-loadbalancer/scripts/Test-Demo.ps1 -TimeoutSeconds 180
```

## Modo sistema completo

Añade `Servicio02` y `Servicio03` (partidos, tabla de posiciones y portal web):

```powershell
docker compose --env-file demo-loadbalancer/.env -f demo-loadbalancer/compose.yaml --profile sistema-completo up -d --wait --wait-timeout 240
powershell -NoProfile -ExecutionPolicy Bypass -File demo-loadbalancer/scripts/Test-Demo.ps1 -FullSystem -TimeoutSeconds 180
```

## Diagnóstico rápido

Consultar estado de los contenedores y pruebas directas desde PowerShell:

```powershell
docker compose --env-file demo-loadbalancer/.env -f demo-loadbalancer/compose.yaml --profile sistema-completo ps
Invoke-WebRequest http://localhost:8761/api/equipos -UseBasicParsing
Invoke-WebRequest http://localhost:8764/api/equipos -UseBasicParsing
Invoke-WebRequest http://localhost:8080/api/equipos -UseBasicParsing
```

Panel de Eureka: <http://localhost:8760/>. Portal web: <http://localhost:8080/>.

Para revisar logs sin imprimir variables de entorno:

```powershell
docker compose --env-file demo-loadbalancer/.env -f demo-loadbalancer/compose.yaml --profile sistema-completo logs --tail 60 eureka servicio01-a servicio01-b gateway
```

## Detener conservando los datos

```powershell
docker compose --env-file demo-loadbalancer/.env -f demo-loadbalancer/compose.yaml --profile sistema-completo down
```

Este comando detiene y elimina contenedores/red conservando el volumen `liga1-loadbalancer-demo_mysql-data`. Para empezar desde cero con los datos iniciales de SQL, tras detener la demo puede eliminar únicamente ese volumen:

```powershell
docker volume rm liga1-loadbalancer-demo_mysql-data
```

Para pruebas de balanceo y filtro con Postman o Newman, consulte [`postman/README.md`](./postman/README.md).
