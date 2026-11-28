package com.example.Servicio03;

import java.util.Arrays;
import java.util.List;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

/**
 * Cliente HTTP para obtener los partidos desde Servicio02 resolviendo el servicio mediante Eureka.
 */
@Slf4j
@Component
public class PartidoCliente {

    private final RestClient restClient;
    private final String baseUrl;

    public PartidoCliente(
            @Qualifier("servicio02RestClientBuilder") RestClient.Builder restClientBuilder,
            @Value("${liga1.servicio02.base-url:http://Servicio02}") String baseUrl) {
        this.baseUrl = baseUrl;
        this.restClient = restClientBuilder.baseUrl(baseUrl).build();
    }

    public List<Partido> obtenerPartidos() {
        try {
            Partido[] partidos = restClient.get()
                    .uri("/api/partidos")
                    .accept(MediaType.APPLICATION_JSON)
                    .retrieve()
                    .body(Partido[].class);

            if (partidos == null) {
                throw new ServicioNoDisponibleException("Respuesta vacia desde Servicio02 en /api/partidos");
            }

            log.info("Servicio03 -> Servicio02 GET {}/api/partidos OK ({} partidos)", baseUrl, partidos.length);
            return Arrays.asList(partidos);
        } catch (ServicioNoDisponibleException ex) {
            log.warn("Servicio03 -> Servicio02 GET {}/api/partidos fallo: {}", baseUrl, ex.getMessage());
            throw ex;
        } catch (RestClientException | IllegalStateException ex) {
            log.warn("Servicio03 -> Servicio02 GET {}/api/partidos no disponible: {}", baseUrl, ex.getMessage());
            throw new ServicioNoDisponibleException("No se pudo consultar partidos en Servicio02", ex);
        }
    }
}
