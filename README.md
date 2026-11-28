# Mom²

Una demo móvil para comparar guarderías de camino al trabajo y preparar el siguiente trámite. La familia, las sedes, los tiempos de trayecto y los datos de cupo son ejemplos de Chihuahua con fecha de referencia del 28 de noviembre de 2026.

## Abrir la demo

Con Node.js 22 o superior, desde la carpeta del proyecto:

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

## Verificación

```sh
npm test
```

El alcance completo y los cortes para la entrega de las 19:00 están en [el backlog](./BACKLOG.md).
