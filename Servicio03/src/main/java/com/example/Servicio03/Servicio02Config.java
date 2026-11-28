package com.example.Servicio03;

import java.time.Duration;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.cloud.client.loadbalancer.LoadBalanced;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Primary;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.web.client.RestClient;

/**
 * Configura un RestClient.Builder primario sin balanceo (usado por Eureka) y otro
 * balanceado por Eureka para consultar a Servicio02 con timeouts acotados.
 */
@Configuration
public class Servicio02Config {

    @Bean
    @Primary
    public RestClient.Builder defaultRestClientBuilder() {
        return RestClient.builder();
    }

    @Bean("servicio02RestClientBuilder")
    @LoadBalanced
    public RestClient.Builder servicio02RestClientBuilder(
            @Value("${liga1.servicio02.connect-timeout-ms:2000}") long connectTimeoutMs,
            @Value("${liga1.servicio02.read-timeout-ms:3000}") long readTimeoutMs) {
        SimpleClientHttpRequestFactory requestFactory = new SimpleClientHttpRequestFactory();
        requestFactory.setConnectTimeout(Duration.ofMillis(connectTimeoutMs));
        requestFactory.setReadTimeout(Duration.ofMillis(readTimeoutMs));
        return RestClient.builder().requestFactory(requestFactory);
    }
}
