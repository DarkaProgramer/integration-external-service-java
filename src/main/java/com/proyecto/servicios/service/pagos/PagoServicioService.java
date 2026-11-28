package com.proyecto.servicios.service.pagos;

import com.proyecto.servicios.model.comun.PaginaDto;
import com.proyecto.servicios.model.pagos.HistorialPagosRequestDto;
import com.proyecto.servicios.model.pagos.PagoServicioRequestDto;
import com.proyecto.servicios.model.pagos.PagoServicioResponseDto;
import com.proyecto.servicios.model.pagos.ResolucionManualRequestDto;
import com.proyecto.servicios.seguridad.ClienteAutenticado;
import com.proyecto.servicios.service.notificaciones.DatosComprobante;

public interface PagoServicioService {

    /**
     * Ejecuta un pago de servicio de forma idempotente: la misma llave con los mismos datos devuelve el
     * resultado original sin volver a cobrar ni a enviar la operación al proveedor.
     */
    default ResultadoPagoServicio pagar(ClienteAutenticado cliente, String idempotencyKey, PagoServicioRequestDto solicitud) {
        return pagar(cliente, idempotencyKey, solicitud, DatosComprobante.NINGUNO);
    }

    /**
     * @param datos UPC y hora local que mandó la app; solo se usan en el comprobante por correo (no se guardan)
     */
    ResultadoPagoServicio pagar(ClienteAutenticado cliente, String idempotencyKey, PagoServicioRequestDto solicitud,
                                DatosComprobante datos);

    PagoServicioResponseDto consultar(ClienteAutenticado cliente, String folio);

    /** Pagos del cliente autenticado, del más reciente al más antiguo. */
    PaginaDto<PagoServicioResponseDto> historial(ClienteAutenticado cliente, HistorialPagosRequestDto filtros);

    /** Resolución de un pago dudoso por un operador con permiso de conciliación. */
    PagoServicioResponseDto resolverManualmente(ClienteAutenticado operador, ResolucionManualRequestDto resolucion);

    /**
     * @param repetida true si la respuesta corresponde a una solicitud ya procesada con la misma llave
     */
    record ResultadoPagoServicio(PagoServicioResponseDto pago, boolean repetida) {
    }
}
