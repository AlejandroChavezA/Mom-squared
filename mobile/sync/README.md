# Conexión de Expo con la familia

El cliente de Expo guarda los cambios en el dispositivo y los reintenta al recuperar conexión. El proveedor de autenticación y el servicio compartido se conectan cuando esté disponible el [entorno de Sas](https://github.com/AlejandroChavezA/Mom-squared/issues/42). El arranque actual conserva el modo local.

## Integrar la sesión

El punto de entrada entrega a `App` una `familyConnection` sólo después de autenticar a la persona y comprobar a qué familia pertenece. La conexión incluye `familyId`, un adaptador `remote` estable para esa sesión y la acción `signOut`. Al salir pasa `familyConnection={null}` y `onSignIn` para mostrar el acceso sin datos privados. Si se renueva la identidad dentro de la misma familia, `sessionKey` permite desmontar la sesión anterior. Usa un identificador de sesión sin secretos para esa clave. La ausencia de la propiedad conserva el uso sólo en el dispositivo.

El adaptador traduce estas dos operaciones a la API o al SDK que entregue Sas. Los nombres representan operaciones internas del cliente Expo.

| Operación | Resultado esperado |
| --- | --- |
| `read()` | Devuelve `{ revision, records }` para la familia autenticada. Una familia nueva puede devolver `{ revision: null, records: {} }`. Una revisión existente es una cadena opaca. |
| `write({ baseRevision, operationId, records })` | Guarda de forma condicional y devuelve la nueva revisión y los registros aceptados. Para el mismo identificador de operación devuelve el acuse original, incluso después de perder la conexión. Si otra edición ganó, el adaptador devuelve un error con `code: 'CONFLICT'` para consultar los cambios y conciliarlos. |

Cada entrada de `records` corresponde a un hijo identificado por una clave estable. Incluye perfil, etapa, prioridad, trámites, listas y avisos confirmados con su fuente. La selección actual, los permisos del teléfono, los recuerdos personales y los enlaces compartidos permanecen en el dispositivo. La incorporación del perfil local es voluntaria. La sesión conserva el identificador asignado al primer perfil heredado durante los reintentos.

## Verificación

`node --test mobile/sync/*.test.mjs` prueba el recorrido con dos instalaciones independientes, dos menores, una corrección escolar sin red, una respuesta perdida y cambio de familia. El transporte de estas pruebas vive en memoria. La validación con el proveedor real de autenticación, dos cuentas y sus permisos sigue en [el issue de Expo](https://github.com/AlejandroChavezA/Mom-squared/issues/43).
