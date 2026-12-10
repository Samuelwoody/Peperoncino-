# Auditoría funcional de Peperoncino Pasta Lab

10 de diciembre de 2026 · Revisión de la versión original 3.0, commit `d6857f4ca7`.

## Resultado

El CRM puede aprovecharse para la gestión de Mirko. Las operaciones básicas de productos, clientes, recetas, ingredientes, ofertas, notas y precios funcionaron en una base local. La versión original abre el panel de gestión desde la portada y carece de un control de identidad en el servidor. Hay que separar el acceso privado antes de dirigir allí tráfico de Instagram.

## Comprobaciones

Se compiló la aplicación con las versiones del archivo de bloqueo. Se aplicaron sus dos migraciones y sus datos de ejemplo a una base D1 de Miniflare. Se hicieron 52 peticiones al Worker, con 46 respuestas HTTP 200 y seis errores provocados por las condiciones descritas más abajo. Las pruebas de interacción utilizaron Chromium. Las respuestas de los proveedores de IA se simularon de forma local. No se consultaron clientes reales.

| Función de la versión original | Evidencia y resultado |
| --- | --- |
| Panel, navegación y datos | Los dos bloques JavaScript compilaron. Chromium abrió el CRM con 8 productos, guardó un noveno, abrió la receta con sus ingredientes y cambió a la galería. |
| CRM | Se verificó la lectura de 11 módulos y el alta de productos, recetas, clientes, productos de inventario, pedidos, ofertas, notas y estudios de precios. Un pedido con `client_id` y una línea quedó asociado al cliente con su importe. |
| Chat y acciones | Con un proveedor simulado, Sora Lella devolvió texto, guardó una nota de prueba y conservó la conversación. La falta de credenciales devuelve un error visible en el navegador; el intento queda registrado en el historial. |
| Voz interna | Con proveedor simulado, el Worker transcribió la entrada, procesó el texto y entregó audio MPEG de respuesta. El botón de escucha obtuvo audio con un texto normal. La versión original graba y responde por turnos. |
| Visión, material y galería | Las imágenes se preparan en el formato visual del proveedor. El menú HTML y la imagen de prueba quedaron en la galería con proveedor simulado. La generación real de imágenes necesita sustituir DALL·E 3, retirado de la API por OpenAI. [Ficha oficial](https://developers.openai.com/api/docs/models/dall-e-3) |
| Datos de demostración | La semilla carga 3 clientes, 8 productos, 12 ingredientes y una receta. Sus precios, direcciones y productos deben validarse con Mirko antes de presentarlos como oferta del negocio. |

## Incidencias para corregir

| Prioridad | Incidencia en la versión examinada | Corrección y prueba de aceptación |
| --- | --- | --- |
| Alta | El código sirve el panel, el historial y los métodos del CRM sin comprobar la identidad de Mirko. El chat del gestor dispone de contexto interno y escribe en el CRM. | Autorizar en el servidor cada ruta privada. Usar un asistente público separado con datos comerciales aprobados. Comprobar que una sesión visitante solo pueda presentar sus propias solicitudes. |
| Alta | «Nuevo pedido» solicita el nombre del cliente y el servidor espera su identificador. El pedido que se introdujo desde ese contrato perdió el vínculo. Una línea inválida dejó grabada la cabecera pese al error HTTP 500. Los contadores del cliente seguían a cero después de un pedido válido. | Seleccionar un cliente válido, registrar cabecera y líneas en una misma transacción y actualizar o derivar el total y los contadores. Comprobar que un fallo no deja ventas parciales y el historial refleja un único pedido. |
| Alta | Si se borra una conversación que tiene material en la galería, el CRM borra sus mensajes y después falla al eliminar la conversación por la referencia de la galería. | Conservar el material desvinculándolo, o aplicar la política acordada, y realizar toda la operación en una transacción. |
| Alta | Se detectaron consultas con elementos interpolados y contenidos de CRM, modelo y HTML generado que se incorporan directamente al DOM del gestor. | Parametrizar los filtros, restringir las columnas actualizables, escapar el texto y aislar las vistas previas. Evaluación de código sin pruebas de intrusión. |
| Media | Los archivos PDF, DOC y DOCX se tratan como cadenas de bytes, sin extraer el documento. El CSV de prueba convierte «Ñoquis» en «Ã‘oquis». | Decodificar texto como UTF-8 y usar extracción compatible para PDF/Word; informar de los formatos realmente disponibles. |
| Media | DALL·E 3 está retirado. El panel también anuncia capacidades en el endpoint de salud aunque falten las claves. | Adaptar la generación al modelo y formato de salida vigentes y verificar una imagen real. Distinguir las funciones configuradas de las que respondieron en una prueba reciente. |
| Media | Sin clave, chat devuelve 500, voz y escucha devuelven 400. La escucha de cuatro caracteres también devuelve 500. Los formularios privados cierran el diálogo aun cuando el servidor rechaza la operación. | Conservar el trabajo del usuario, identificar fallos recuperables y dar confirmación de éxito solo después de comprobar la respuesta. |
| Comercial | La base original carecía de web para visitantes, agenda pública de reservas, entrada mayorista, control del consentimiento y seguimiento de contactos procedentes de Instagram. | Mostrar información facilitada por Mirko y distinguir entre recepción de una solicitud y confirmación de reserva o pedido. |

## Límites

Las pruebas con respuestas simuladas comprueban las rutas, los formatos y los efectos sobre la base. No acreditan la disponibilidad comercial, calidad del audio, tiempos de respuesta, facturación o permisos de las cuentas de los proveedores. La auditoría de la base original no acredita el estado de un despliegue posterior.

## Versión preparada para Montcastell-AI

La web de visitantes vive en `/peperoncino` dentro del sitio de Montcastell. Su API usa únicamente información pública editada por Mirko y guarda solicitudes con referencia, procedencia, permiso comercial y próximo paso. Las solicitudes de reserva o de suministro quedan pendientes hasta que Mirko confirme capacidad y condiciones. El formulario puede utilizarse aunque el micrófono o el proveedor de IA fallen.

La bandeja y el CRM requieren la identidad autenticada de Mirko en el nuevo alojamiento. La web y el asistente de visitantes carecen de métodos para leer el CRM. En el alojamiento publicado se configuró el correo identificado en la correspondencia directa de Mirko y dos notificaciones de documentos compartidos. El correo autorizado se guarda como secreto de servidor. La nueva base nace sin clientes de ejemplo. Una eventual importación de la base anterior requiere una exportación autorizada y conciliación con el titular.

Se corrigieron el vínculo del cliente y la atomicidad de pedidos, la lectura de totales, el borrado de conversaciones con material asociado, el filtro de la galería y la lectura de texto UTF-8. Las vistas de HTML generado se ejecutan en marcos aislados. El gestor admite imágenes, TXT y CSV; para Word y PDF solicita texto o una captura. La integración de imagen usa GPT Image con salida WebP.

### Verificación del lanzamiento en Montcastell

Se comprobó la portada publicada, la tarjeta del catálogo y el enlace del pie. Una consulta mayorista obtuvo respuesta real de Sora Lella en el dominio público. La API admitió la negociación de una sesión WebRTC. Desde la red de pruebas no se logró abrir su canal de audio. Como alternativa para estas redes, el sitio admite grabaciones con respuesta hablada por HTTPS. Se probó con una pregunta de voz de tres segundos sobre una mesa para dos: el sistema la transcribió, preguntó por la fecha y la hora y devolvió 4,63 segundos de audio MP3.

En producción, un envío sintético obtuvo HTTP 201 y su reintento HTTP 200 con la misma referencia; se comprobó su fila en D1 sin consentimiento promocional. El registro «Verificación técnica de Montcastell» queda identificado en la bandeja para que Mirko pueda revisarlo o eliminarlo. La API privada rechazó una petición anónima. La entrada a /mirko inicia la identificación. Solo Mirko puede completar la comprobación desde su propia cuenta.

En el entorno local pasaron veinte grupos de verificación con las cuatro migraciones: catorce de funcionamiento web y CRM y seis de acuses de correo y borrado. Se cubrieron el aislamiento de identidad, consentimiento, solicitudes por tipo, reintentos, actualización del seguimiento y persistencia. El recorrido completo desde Instagram se probó en Chromium entre 320 y 1280 píxeles de ancho.

La bandeja asigna el primer paso y la fecha de revisión, guarda notas, permite confirmar o cerrar y prepara correos individuales. El acuse automático utiliza un remitente verificado de Peperoncino y requiere configurar RECEIPT_API_KEY, RECEIPT_FROM y RECEIPT_REPLY_TO en el servicio de Mirko. Un fallo de correo conserva la solicitud. Los reintentos de envío se limitan a las primeras 23 horas y usan una clave de idempotencia. Una aceptación por el proveedor no acredita entrega en la bandeja del destinatario. No hay un envío de campañas activado.

Los scripts reproducibles de regresión y acuses están en [tests/aceptacion](../tests/aceptacion).
