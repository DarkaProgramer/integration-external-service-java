# Seguridad: validación de referencias, tarjetas y exploits comunes

Objetivo: que cualquier dato inválido o malicioso termine en un **error claro** y **nunca** en una referencia
validada, una tarjeta guardada o un pago aprobado. Se valida en 3 lugares:

1. **Mientras se escribe** (web y app): no se pueden teclear letras en un teléfono, ni pasar del largo máximo.
2. **Antes de enviar** (web y app): mensajes claros con las mismas reglas del backend.
3. **En el backend** (lo más importante): aunque alguien se salte la web y mande la petición con Postman o curl,
   el servidor rechaza todo lo inválido.

---

## 1. Reglas de la referencia por tipo de servicio

Las reglas viven en un solo lugar del backend (`ReglasReferencia.java`). El catálogo (`GET /api/catalogo/productos`)
se las manda a la web y a la app en `referencia` (`tipo`, `etiqueta`, `ejemplo`, `longitudMinima`, `longitudMaxima`,
`soloDigitos`, `longitudesPermitidas`), así las tres partes usan exactamente las mismas.

| Servicio | Qué se escribe | Regla |
|---|---|---|
| Recargas Telcel, AT&T, Movistar, Bait, Unefon, Virgin | Número celular | Solo números, exactamente 10, no empieza con 0 ni 1 |
| Netflix, Spotify, Xbox (tarjetas de regalo) | Celular al que se envía el código | Igual que un celular |
| Telmex | Teléfono con lada | Solo números, exactamente 10, no empieza con 0 ni 1 |
| CFE | Número de servicio o referencia del recibo | Solo números, **12 o 30** dígitos |
| Sky | Número de cuenta | Solo números, exactamente 12 |
| Izzi, Totalplay, Megacable, Dish | Número de cuenta | Solo números, de 8 a 12 |
| Agua, Naturgy (gas) | Número de contrato | Solo números, de 6 a 15 |
| Cualquier otro | Referencia | Letras y números, de 4 a 40 |

Además, en todos los numéricos se rechaza el mismo dígito repetido (`5555555555`), y nunca se aceptan espacios,
guiones, símbolos, emojis ni dígitos de otros alfabetos (`٥٥١٢...`, `５５１２...`). Una referencia de más de 40
caracteres se rechaza antes de procesarla.

> Con `GESTOPAGO_MODO=real`: las recargas siempre son celular a 10 dígitos. Para los demás servicios, si el
> catálogo de Gestopago informa la longitud se usa la suya; si no la informa, se usa la de la tabla.

## 2. Reglas de la tarjeta

| Campo | Mientras se escribe | En el backend |
|---|---|---|
| Número | Solo dígitos, se agrupa de 4 en 4, máximo 16 | 13 a 19 dígitos, dígito verificador (Luhn) correcto. Luego el procesador exige Visa/Mastercard de débito |
| Titular | Solo letras, espacio, punto, apóstrofo y guion; sin espacios dobles; mayúsculas; máximo 60 | 5 a 60 caracteres, empieza y termina con letra |
| Vencimiento | Solo dígitos, formato MM/AA | Mes 1 a 12, no vencida, no más de 10 años en el futuro |
| CVV | Solo dígitos, máximo 3 | 3 o 4 dígitos (Visa/Mastercard: 3) |
| Monto (recibos) | Solo dígitos y un punto, máximo 2 decimales | Mayor a 0, máximo 2 decimales, dentro del rango; si hay adeudo, el total exacto |

## 3. Exploits revisados

| Ataque | Qué pasa ahora | Respuesta |
|---|---|---|
| Cambiar el monto (pagar $1 una recarga de $100) | El precio sale del catálogo, no de lo que manda el cliente | 422 "Monto no permitido" |
| Monto negativo o con 3 decimales | Se rechaza en el formato | 400 |
| Mandar campos que asigna el servidor (`estatus`, `precio`, `clienteId`) | Campos desconocidos prohibidos | 400 "Campo no permitido" |
| Inyección SQL (`' OR '1'='1`) o `<script>` en referencia, titular o IDs | No pasan el formato. Además, todas las consultas a la base son parametrizadas y React escapa el texto | 400 / 422 |
| JSON gigante (ataque de memoria) | **Nuevo:** límite de 16 KB por petición y de 16 KB en encabezados | 413 |
| JSON roto o con tipos incorrectos | Mensaje genérico, sin trazas internas | 400 |
| Pagar sin token, con token falso, firmado con otro secreto o sin firma (`alg: none`) | Se verifica la firma, el emisor y la expiración | 401 |
| Pagar sin validar la referencia, o con la validación de otra referencia | El pago exige el `validacionId` vigente de esa misma referencia | 422 |
| **Consultar, modificar o dar de baja clientes sin iniciar sesión** (`/api/clientes`, `/personas`) | **Nuevo:** ahora exigen token con permiso de administrador `clientes:administrar` | 401 sin token, 403 con token de usuario normal |

Importante: **nunca dejes `SPRING_PROFILES_ACTIVE=dev` en Render**. Con ese perfil existe `/api/dev/token`, que
le da un token a cualquiera.

---

## 4. Subir los cambios (PowerShell)

Los archivos ya están copiados en tu carpeta `prueba`. Abre PowerShell y ejecuta:

```powershell
cd "C:\Users\huerd\OneDrive\Desktop\Proyecto-Hassani\prueba"
git status
```

Debes ver modificados archivos en `src/`, `frontend-web/src/`, `app_movil/` y `docs/`. Luego:

```powershell
.\gradlew.bat test
```

Debe terminar en `BUILD SUCCESSFUL` (426 pruebas). Después:

```powershell
git add src frontend-web/src app_movil/lib app_movil/test docs
git commit -m "feat(seguridad): validación por tipo de servicio, tarjetas y límites contra exploits"
git push origin main
```

Render despliega solo el API y la web en unos minutos. Para la app: `cd app_movil` y `flutter test`, luego genera
el APK como siempre (`flutter build apk`).

## 5. Probar /api/clientes con Postman (token de administrador)

Solo en tu computadora, con el perfil `dev`:

```powershell
.\gradlew.bat bootRun --args="--spring.profiles.active=dev"
```

En Postman: `POST http://localhost:8081/api/dev/token` con el cuerpo `{"clienteId": 1, "admin": true}`.
Copia el `accessToken` y en las peticiones a `/api/clientes` agrega el encabezado
`Authorization: Bearer <token>`. Sin ese encabezado verás 401, y con un token de usuario normal, 403.

---

## 6. Casos de prueba manuales para mostrar al profesor

Inicia sesión en la web (https://hasani-web.onrender.com) o en la app. "Bloquea" significa que no se puede escribir;
"Error" significa que aparece el mensaje y no deja continuar.

### Referencias

| # | Servicio | Escribe | Resultado esperado |
|---|---|---|---|
| R1 | Telcel $100 | `55ABC12345` | Bloquea las letras: solo quedan los números |
| R2 | Telcel $100 | `5512345678901` | Bloquea a partir del dígito 11 |
| R3 | Telcel $100 | `551234` | Error: "debe tener exactamente 10 dígitos" |
| R4 | Telcel $100 | `0512345678` | Error: "no empiezan con 0 ni con 1" |
| R5 | Telcel $100 | `5555555555` | Error: "no puede ser el mismo dígito repetido" |
| R6 | Telcel $100 | `5512345678` | Referencia válida, se habilita el pago |
| R7 | CFE | `1234567890123` (13) | Error: "debe tener 12 o 30 dígitos" |
| R8 | CFE | `123456789012` (12) | Referencia válida, muestra el adeudo |
| R9 | Sky | `50123456789` (11) | Error: "exactamente 12 dígitos" |
| R10 | Izzi | `1234567` (7) | Error: "entre 8 y 12 dígitos" |
| R11 | Agua | `00001234` | El proveedor (simulado) no la reconoce: no se puede pagar |
| R12 | Spotify $115 | `usuario@correo.com` | Bloquea letras y símbolos; pide un celular a 10 dígitos |

### Tarjeta

| # | Campo | Escribe | Resultado esperado |
|---|---|---|---|
| T1 | Número | `4000abcd...` | Bloquea las letras |
| T2 | Número | `4000 1234 5675 9011` | Error: "El número de tarjeta no es válido" (Luhn) |
| T3 | Número | `4111 1111 1111 1111` | Rechazada: es de crédito, solo se acepta débito |
| T4 | Titular | `JUAN P3REZ <b>` | Bloquea números y símbolos: queda `JUAN PREZ B` |
| T5 | Titular | `AB` | Error: "Escribe el nombre como aparece en la tarjeta" |
| T6 | Vencimiento | un mes pasado, p. ej. `01/24` | Error: "La tarjeta está vencida" |
| T7 | Vencimiento | `12/45` | Error: "La fecha de vencimiento no es válida" |
| T8 | CVV | `12a` | Bloquea la letra; con 2 dígitos marca error |
| T9 | Todo correcto | `4000 1234 5675 9010`, `JUAN PEREZ`, fecha futura, `123` | Pago aprobado con comprobante |

### Exploits (con Postman, contra http://localhost:8081 o Render)

Primero inicia sesión con `POST /api/auth/login` y copia el `accessToken`.

| # | Petición | Resultado esperado |
|---|---|---|
| E1 | `POST /api/pagos/referencias/validar` sin `Authorization` | 401 |
| E2 | Igual, con `Authorization: Bearer abc.def.ghi` | 401 |
| E3 | Con token y referencia `' OR '1'='1` para `idServicio` 101, `idProducto` 100 | 422 con mensaje claro |
| E4 | Con token y `"idServicio": "101 OR 1=1"` | 400, `detalles.idServicio` |
| E5 | Con token y un campo extra `"precio": 1` | 400 "Campo no permitido" |
| E6 | Con token y una referencia de 20,000 caracteres | 413 "Petición demasiado grande" |
| E7 | Valida `5512345678` (Telcel $100) y paga con `"monto": 1.00` | 422 "Monto no permitido" |
| E8 | `POST /api/clientes/buscar` con `{}` y sin token | 401 |
| E9 | Igual, con tu token de usuario normal | 403 |

## 7. Pruebas automáticas

* Backend: `SeguridadEntradasIntegrationTest` (71 casos: referencias por servicio, tarjetas, monto manipulado,
  tokens falsos, campos extra, cuerpo gigante, JSON roto y administración de clientes), más `ReglaReferenciaTest`
  y `ClienteControllerTest` (401/403). Corre todo con `.\gradlew.bat test`.
* App: `app_movil/test/seguridad_entradas_test.dart` (`flutter test`).

## Archivos que cambiaron

* Backend: `service/pagos/ReglaReferencia.java`, `service/pagos/ReglasReferencia.java` (nuevo),
  `model/pagos/TarjetaDto.java`, `model/pagos/TarjetaValida.java` (nuevo),
  `seguridad/LimiteTamanoPeticionFilter.java` (nuevo), `seguridad/ClienteAutenticado.java`,
  `controller/ClienteController.java`, `controller/PersonaController.java`, `controller/CatalogoController.java`,
  `controller/TokenDesarrolloController.java`, `model/catalogo/ProductoCatalogoDto.java`,
  `client/simulado/CatalogoSimulado.java`, `client/gestopago/GestoPagoCatalogoProductosService.java`,
  `application.properties`.
* También se restauró `client/gestopago/GestoPagoPagosGateway.java`: en el último commit se subió una versión
  vieja y las pruebas no compilaban. Ahora vuelve a leer `GESTOPAGO_CAMPO_AUTORIZACION`.
* Web: `utils/validacion.js`, `utils/tarjeta.js`, `pages/PayPage.jsx`, `components/FormularioTarjeta.jsx`.
* App: `core/utils/validators.dart`, `core/utils/tarjeta.dart`, `data/models/producto.dart`,
  `ui/screens/referencia_screen.dart`, `ui/widgets/formulario_tarjeta.dart`.
