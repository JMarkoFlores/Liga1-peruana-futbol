package com.example.Servicio03;

import static org.assertj.core.api.Assertions.assertThat;

import com.sun.net.httpserver.HttpServer;
import java.io.IOException;
import java.net.InetSocketAddress;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

/**
 * Verifica que Servicio03 resuelva Servicio02 via LoadBalancer, preserve contratos y falle con 503 si Servicio02 falla.
 */
@SpringBootTest(
        webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
        properties = {
            "eureka.client.enabled=false",
            "liga1.servicio02.connect-timeout-ms=500",
            "liga1.servicio02.read-timeout-ms=500"
        }
)
class Servicio03LoadBalancerIntegrationTest {

    private static final String PARTIDOS_JSON = """
            [
              {"id":2,"equipoLocal":"Alianza Lima","equipoVisitante":"Melgar","golesLocal":1,"golesVisitante":1,"fecha":"2026-02-08","jornada":2},
              {"id":1,"equipoLocal":"Universitario","equipoVisitante":"Alianza Lima","golesLocal":2,"golesVisitante":0,"fecha":"2026-02-01","jornada":1}
            ]
            """;

    private static final AtomicInteger MODE = new AtomicInteger(200);
    private static final HttpServer SERVICIO02_MOCK = startServer();

    @LocalServerPort
    private int port;

    @DynamicPropertySource
    static void registerServicio02(DynamicPropertyRegistry registry) {
        registry.add("spring.cloud.discovery.client.simple.instances.Servicio02[0].uri",
                () -> "http://127.0.0.1:" + SERVICIO02_MOCK.getAddress().getPort());
    }

    @BeforeEach
    void resetMode() {
        MODE.set(200);
    }

    @AfterAll
    static void stopServer() {
        SERVICIO02_MOCK.stop(0);
    }

    @Test
    void calculaTablaYOrdenaResumenDesdeServicio02() throws Exception {
        try (HttpClient client = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(3)).build()) {
            HttpResponse<String> resumen = get(client, "/api/partidos-resumen");
            assertThat(resumen.statusCode()).isEqualTo(200);
            assertThat(resumen.body().indexOf("\"id\":1")).isLessThan(resumen.body().indexOf("\"id\":2"));

            HttpResponse<String> tabla = get(client, "/api/tabla-posiciones");
            assertThat(tabla.statusCode()).isEqualTo(200);
            assertThat(tabla.body()).contains("\"equipo\":\"Universitario\"");
            assertThat(tabla.body()).contains("\"puntos\":3");
            assertThat(tabla.body().indexOf("Universitario"))
                    .isLessThan(tabla.body().indexOf("Alianza Lima"));

            HttpResponse<String> aliasTabla = get(client, "/api/partidos/tabla-posiciones");
            assertThat(aliasTabla.statusCode()).isEqualTo(200);
            assertThat(aliasTabla.body()).isEqualTo(tabla.body());
        }
    }

    @Test
    void devuelve503CuandoServicio02RespondeError() throws Exception {
        MODE.set(500);
        try (HttpClient client = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(3)).build()) {
            HttpResponse<String> tabla = get(client, "/api/tabla-posiciones");
            assertThat(tabla.statusCode()).isEqualTo(503);
            assertThat(tabla.body()).contains("\"status\":503");

            HttpResponse<String> resumen = get(client, "/api/partidos-resumen");
            assertThat(resumen.statusCode()).isEqualTo(503);
        }
    }

    @Test
    void devuelve503DentroDelTimeoutCuandoServicio02NoRespondeATiempo() throws Exception {
        MODE.set(504);
        long startMs = System.currentTimeMillis();
        try (HttpClient client = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(3)).build()) {
            HttpResponse<String> tabla = get(client, "/api/tabla-posiciones");
            long elapsedMs = System.currentTimeMillis() - startMs;
            assertThat(tabla.statusCode()).isEqualTo(503);
            assertThat(elapsedMs).isLessThan(3000L);
        }
    }

    private HttpResponse<String> get(HttpClient client, String path) throws IOException, InterruptedException {
        HttpRequest request = HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + port + path))
                .timeout(Duration.ofSeconds(5))
                .GET()
                .build();
        return client.send(request, HttpResponse.BodyHandlers.ofString());
    }

    private static HttpServer startServer() {
        try {
            HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
            server.setExecutor(Executors.newCachedThreadPool());
            server.createContext("/api/partidos", exchange -> {
                int mode = MODE.get();
                if (mode == 504) {
                    try {
                        Thread.sleep(1500);
                    } catch (InterruptedException ignored) {
                        Thread.currentThread().interrupt();
                    }
                }
                int status = mode == 500 ? 500 : 200;
                byte[] body = (status == 200 ? PARTIDOS_JSON : "{\"error\":\"fail\"}")
                        .getBytes(StandardCharsets.UTF_8);
                exchange.getResponseHeaders().set("Content-Type", "application/json");
                exchange.sendResponseHeaders(status, body.length);
                try (var out = exchange.getResponseBody()) {
                    out.write(body);
                }
                exchange.close();
            });
            server.start();
            return server;
        } catch (IOException ex) {
            throw new IllegalStateException("No se pudo iniciar mock HTTP de Servicio02", ex);
        }
    }
}
