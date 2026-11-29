# Conexión de Expo con la familia

El cliente de Expo guarda los cambios en el dispositivo y los reintenta al recuperar conexión. La cuenta se abre con Clerk y la familia se guarda en Convex ([#42](https://github.com/AlejandroChavezA/Mom-squared/issues/42)). Sin clave de Clerk, Expo conserva el uso local. Con Clerk configurado, primero comprueba la sesión. Si falta la URL de Convex, muestra el estado de la cuenta y permite cerrar sesión.

## Integrar la sesión

Cada sesión de Clerk abre su propio cliente de Convex. Expo recuerda el `familyId` confirmado por `families:connect` para esa cuenta, de modo que puede abrir sus perfiles guardados cuando pierde la red. Al cambiar de cuenta o salir, desmonta la vista y el cliente anterior. Si Convex rechaza la sesión, Expo muestra el acceso a la cuenta y deja de usar esa asociación local.

La conexión que recibe `App` incluye `familyId`, el adaptador `remote`, `sessionKey` y la acción `signOut`. `sessionKey` es el identificador de la sesión de Clerk. En iOS y Android, Clerk usa su caché de recursos con SecureStore para recuperar una sesión conocida al volver a abrir la app sin red.

El adaptador de Expo traduce estas operaciones al contrato de Convex.

| Operación | Resultado esperado |
| --- | --- |
| `read()` | Devuelve `{ revision, records }` para la familia autenticada. Una familia nueva puede devolver `{ revision: null, records: {} }`. Una revisión existente es una cadena opaca. |
| `write({ baseRevision, operationId, records })` | Guarda de forma condicional y devuelve la nueva revisión y los registros aceptados. Para el mismo identificador de operación devuelve el acuse original, incluso después de perder la conexión. Si otra edición ganó, el adaptador devuelve un error con `code: 'CONFLICT'` para consultar los cambios y conciliarlos. |

Cada entrada de `records` corresponde a un hijo identificado por una clave estable. Incluye perfil, etapa, prioridad, trámites, listas y avisos confirmados con su fuente. La selección actual, los permisos del teléfono, los recuerdos personales y los enlaces compartidos permanecen en el dispositivo. La incorporación del perfil local es voluntaria. La sesión conserva el identificador asignado al primer perfil heredado durante los reintentos.

## Verificación

`node --test mobile/sync/*.test.mjs` prueba el recorrido con dos instalaciones independientes, dos menores, una corrección escolar sin red, una respuesta perdida y cambio de familia. El transporte de estas pruebas vive en memoria. La validación con el proveedor real de autenticación, dos cuentas y sus permisos sigue en [el issue de Expo](https://github.com/AlejandroChavezA/Mom-squared/issues/43).

## Entorno de Convex (#42)

`mobile/index.js` arma la `familyConnection` cuando Clerk tiene sesión y `EXPO_PUBLIC_CONVEX_URL` está definida. La selección de la sesión y la caché por cuenta están en `mobile/sync/ClerkFamilyGate.jsx`, el adaptador en `mobile/sync/convex-remote.js` y las funciones en `convex/families.js`.

**Autenticación.** El cliente pide a Clerk un token con la plantilla JWT `convex` (`aud: convex`). Convex lo valida con `CLERK_JWT_ISSUER_DOMAIN`, que se define en el entorno de Convex y no en el repositorio. Cada función toma la cuenta de `ctx.auth`, nunca de los argumentos.

| Función | Argumentos | Respuesta |
| --- | --- | --- |
| `families:connect` (mutation) | `{}` | `familyId` de la cuenta. La primera vez crea la familia y la membresía. |
| `families:read` (query) | `{ familyId }` | `{ revision, records }`. Una familia nueva devuelve `{ revision: null, records: {} }`. |
| `families:write` (mutation) | `{ familyId, baseRevision, operationId, records }` | `{ revision, records }` si se guardó, o `{ conflict: true }` si otra edición ganó. |

**Reintento o edición nueva.** Si llega un `operationId` que ya se guardó con la misma `baseRevision` y los mismos `records`, `write` devuelve el acuse original aunque la familia haya avanzado. Si coincide el `operationId` pero cambian los datos, se rechaza. Un `operationId` nuevo sobre una revisión vieja devuelve `{ conflict: true }`, y el adaptador lo convierte en un error con `code: 'CONFLICT'`.

**Aislamiento.** `read` y `write` exigen una membresía de la cuenta en esa familia. Conocer el `familyId` de otra familia no basta. Las tablas `children`, `notices` y `pendings` se consultan siempre por `familyId`, así que dos familias pueden usar la misma clave de hijo sin cruzarse.

**Esquema v1** (`convex/schema.js`): `families` (revisión y versión de esquema), `memberships`, `children` (perfil, etapa, prioridad familiar, trámites, planes y listas), `notices` (avisos escolares con su fuente), `pendings` (pendientes de cada aviso) y `operations` (acuses para reintentos). `write` valida los registros con `validateFamilyRecords` antes de guardarlos.

**Pruebas.** `node --test mobile/sync/convex-store.test.mjs` corre la lógica de `convex/familyStore.js` sobre una base en memoria: dos dispositivos con una corrección sin red y un acuse perdido, dos familias que intentan leerse y modificarse, y la diferencia entre reintento, conflicto y datos inválidos. Contra un despliegue real se puede probar una identidad con `npx convex run families:connect '{}' --identity '{"tokenIdentifier":"qa|ana"}'`.

**Entorno de desarrollo.** `npx convex dev` levanta un backend local en `http://127.0.0.1:3210` y escribe `EXPO_PUBLIC_CONVEX_URL` en `.env.local`. Para probar desde un teléfono hace falta un despliegue en la nube de Convex o una URL alcanzable desde la red, porque `127.0.0.1` es la propia computadora.
