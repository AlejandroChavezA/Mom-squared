# Mom²

Una demo móvil para comparar guarderías de camino al trabajo y preparar el siguiente trámite. En **Familia** puedes convertir un aviso escolar en un pendiente, corregirlo, preparar el relevo y coordinar ayuda. La familia, las sedes, los tiempos de trayecto y los datos de cupo son ejemplos de Chihuahua con fecha de referencia del 28 de noviembre de 2026.

## Abrir la demo

Clona este [repositorio](https://github.com/AlejandroChavezA/Mom-squared) y abre su carpeta. Con Node.js 22 o superior puedes abrir la app sin instalar dependencias de producción.

```sh
npm start
```

Abre **http://127.0.0.1:4173** en ese mismo equipo. La app usa módulos nativos y el perfil se conserva en ese navegador. En **Mi perfil → Restablecer el ejemplo** puedes borrar tus cambios y regresar al punto inicial.

La interpretación puede usar el modelo local de Apple en una Mac compatible con Apple Intelligence y las herramientas de Swift. Cuando el modelo no está disponible, el servidor ofrece reglas para frases sencillas en español. El perfil también permite editar las horas a mano. El cálculo de horarios se verifica en código y mamá confirma cualquier cambio antes de guardarlo.

## Guion de presentación

1. En **Hoy con Leo**, selecciona **Buscar guardería**. Con entrada a las 07:00, Patio del Sol queda fuera porque la llegada estimada es a las 07:17.
2. Vuelve a **Hoy** y escribe *Los martes entro al trabajo a las ocho de la mañana*. Revisa la propuesta y pulsa **Confirmar y comparar**. Patio del Sol aparece entre las compatibles con 43 minutos de margen y el trayecto más corto de los ejemplos.
3. Cambia el selector a miércoles. La entrada sigue siendo a las 07:00. Regresa a martes y guarda Patio del Sol.
4. En **Hoy**, consulta la opción guardada y la ficha oficial del IMSS para el siguiente paso. Al completar el paso, aparece el siguiente. Recarga para comprobar la persistencia.

El motor compara la edad, la posibilidad de dejar al menor antes de empezar a trabajar, los traslados y el horario de apertura y cierre de la sede. La cobertura de la hora de recogida requiere más datos. La app muestra cupo de ejemplo o pendiente de confirmar. Guardar una sede es una decisión del perfil y no constituye una reserva.

## Probar Familia

En **Mi perfil** puedes agregar otro hijo. Cada menor tiene su horario, guardería, trámites y avisos escolares. En **Familia**, pega «Mañana la salida de Leo será por la puerta A». Comprueba la fecha y la frase original antes de guardarlo. Si después llega una corrección para la puerta B, revisa qué pendiente sustituye y prepara un relevo para quien recogerá a Leo. También puedes cargar una captura JPG o PNG o dictar una nota en navegadores compatibles. En Mac, el servidor puede leer la imagen con Vision e interpretar el aviso con Apple Intelligence. En Linux, la lectura de imágenes requiere Tesseract con el idioma español.

**Sus pequeños estrenos** propone un juego por etapa. **¿A qué hora empezamos a salir?** estima por separado la preparación y el trayecto. **Un ratito para mí** recupera actividades según el tiempo disponible. **¿Cómo te echo la mano?** crea un enlace revocable a un solo encargo. Para que otra persona pueda abrirlo, ambos dispositivos necesitan acceso al mismo servidor. En una red de confianza puedes arrancarlo con `HOST=0.0.0.0 npm start` y abrirlo usando la IP de la computadora. El servidor queda en `127.0.0.1` por defecto. El dictado, los avisos del sistema y el modo sin conexión requieren un contexto seguro del navegador, como HTTPS o localhost.

[ENCAJE](./extras/encaje.html) tiene un experimento independiente con tres vacantes ficticias. Al ejecutar la app, se abre desde Familia. Puedes cambiar una condición y comparar cada explicación con el anuncio original. La [guía de validación](./brand/validacion.md) incluye las pantallas del recorrido y un ejemplo ficticio para ensayar una prueba con usuarias.

## Verificación

```sh
npm test
```

Para repetir el recorrido de escritorio y móvil, deja el servidor encendido, instala Google Chrome y ejecuta estos comandos en una segunda terminal.

```sh
npm ci
npm run test:navegador
```

La prueba usa perfiles temporales de navegador. Comprueba el cambio de un día, el aislamiento entre hermanos, la recarga sin red y el reinicio de la demo. `MOM2_QA_URL` permite probar otro servidor.

El alcance completo y los cortes para la entrega de las 19:00 están en [el backlog](./BACKLOG.md).
