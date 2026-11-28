package com.example.Servicio03;

/**
 * Excepcion lanzada cuando Servicio02 no esta disponible o devuelve una respuesta invalida.
 */
public class ServicioNoDisponibleException extends RuntimeException {

    public ServicioNoDisponibleException(String message) {
        super(message);
    }

    public ServicioNoDisponibleException(String message, Throwable cause) {
        super(message, cause);
    }
}
