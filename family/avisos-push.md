# Avisos con Mom² cerrada

En **Familia → Mis recordatorios**, cada perfil puede activar los avisos de este dispositivo. La pantalla bloqueada muestra «Tienes un pendiente. Abre Familia para revisarlo». Al tocarlo se abre la sección Familia. Mamá puede silenciar a un hijo, posponer un aviso o desactivar el dispositivo. Las fechas de varios pendientes que coincidan se agrupan en una sola notificación.

## Operación

- Ejecuta el servidor con Node.js 22.13 o superior y déjalo activo. En el equipo de desarrollo funciona en localhost. Para un teléfono utiliza HTTPS. En iPhone o iPad, agrega la app a la pantalla de inicio y concede el permiso desde el botón de Familia. [Guía de Web Push de Apple](https://developer.apple.com/documentation/usernotifications/sending-web-push-notifications-in-web-apps-and-browsers)
- El primer acceso a la clave pública genera una identidad VAPID local. La base SQLite privada queda en `~/.mom2/push/device-schedule.sqlite`. Para usar un volumen persistente, configura `MOM2_PUSH_DIR`. Protege el directorio y conserva la base al actualizar el servidor para que las suscripciones sigan funcionando. `MOM2_PUSH_CONTACT` admite una dirección mailto o una URL del proyecto. Por defecto usa el repo de Mom². [Identificación VAPID](https://www.rfc-editor.org/rfc/rfc8292)
- El navegador conserva un secreto aleatorio por dispositivo. El servidor guarda su hash, el endpoint del proveedor y las horas programadas. Las peticiones al servicio push llevan el cuerpo vacío. El texto genérico se genera en el service worker. El titular y el proveedor pueden ver el horario de entrega. [Protocolo HTTP Web Push](https://www.rfc-editor.org/rfc/rfc8030)
- Cada sincronización reemplaza el calendario del dispositivo. Un proceso revisa vencimientos cada 15 segundos, agrupa los vencidos de un dispositivo y reintenta fallas temporales. Admite los próximos 64 horarios distintos de los siguientes dos años. El servidor acepta rutas de suscripción de Google, Mozilla y Apple mediante HTTPS. La entrega caduca tras una hora en el proveedor. Una vez que el proveedor acepta el aviso, controla su entrega. Las correcciones y bajas cancelan los envíos que siguen en el servidor, incluso durante el inicio de la conexión.
- Una baja elimina el calendario y la suscripción del servidor. Si mamá la realiza sin red, el navegador intenta revocar la suscripción y conserva la credencial para volver a solicitar el borrado cuando abra la app con conexión.

## Verificación realizada

Ejecuta `node --test family/push.test.mjs`. La prueba usa una base temporal y un proveedor simulado. Verifica la firma ES256, conservación de clave y calendario al reiniciar, reintento, eliminación de endpoints caducados, corrección en pleno envío, baja y aislamiento entre dispositivos.

Durante el ensayo del hackathon, Chrome cerró la única pestaña de Mom². Con el service worker detenido, se inyectó un mensaje local mediante el protocolo de desarrollo de Chrome. El navegador despertó el worker y se comprobó que registró la notificación genérica. Sigue pendiente confirmarla en la pantalla bloqueada de un teléfono físico a través del servicio real de su navegador.
