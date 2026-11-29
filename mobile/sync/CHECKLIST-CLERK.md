# Clerk y sincronización familiar en Mom²

Revisión de `main` en `d863293`. El código de acceso con Clerk ya está integrado. Al abrir la app, Expo todavía carga los perfiles locales del dispositivo. El objetivo pendiente es que cada familia recupere sus propios datos al iniciar sesión.

## Comprobado

- [x] El proyecto incluye Clerk Expo 4.17.8, su proveedor y la caché de sesión. El código abre el acceso en un modal en web y en el navegador del sistema en iOS y Android. [Entrada de Expo](../index.js) · [Acceso web](../AuthBar.web.jsx) · [Acceso móvil](../AuthBar.native.jsx)
- [x] Pasaron las 102 pruebas automáticas, incluidas las 19 de sincronización con un servicio en memoria. Expo generó los paquetes para web, iOS y Android.
- [x] En Chromium a 390 px, esta copia abrió Inicio y el perfil en modo local, sin errores de página. La clave publicable estaba ausente y la app no presentó el botón de acceso.

## Pendientes

- [ ] **Habilitar Clerk en esta copia.** Usar la clave publicable de desarrollo de la instancia de Mom² en `EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY` dentro de `.env.local` y reiniciar Expo. La CLI tiene sesión iniciada, el repositorio figura sin vincular y Mom² no aparece entre las aplicaciones visibles en esa cuenta. El primer resultado esperado es ver «Iniciar sesión» y abrir el formulario de Mom².
- [ ] **Comprobar el acceso real.** Entrar desde web, iOS y Android con una cuenta de prueba. En los teléfonos, comprobar que el navegador regresa a Mom². Cerrar y reabrir la app, comprobar que reconoce la cuenta y verificar el cierre de sesión.
- [ ] **Sas · Entregar el servicio familiar.** Entregar el entorno de prueba, el esquema versionado y el contrato de lectura y escritura con control de revisiones y reintentos. Verificar los permisos con dos familias ficticias. La integración parcial con Convex se retiró de `main`. [Issue #42](https://github.com/AlejandroChavezA/Mom-squared/issues/42) · [PR #46](https://github.com/AlejandroChavezA/Mom-squared/pull/46)
- [ ] **Gera · Vincular la sesión con la familia.** Resolver la familia de la persona autenticada, pasar `familyConnection` desde el punto de entrada y conectar el cliente al servicio. Ofrecer la incorporación voluntaria de los perfiles locales. Al salir o cambiar de cuenta deben desaparecer los datos privados de la familia anterior. [Issue #43](https://github.com/AlejandroChavezA/Mom-squared/issues/43) · [Contrato del cliente](README.md)
- [ ] **Corregir «Restablecer el ejemplo» antes de activar la nube.** Con dos perfiles ficticios y el servicio de prueba, pulsar el botón en un cliente reemplazó ambos perfiles por el de demostración en el segundo. Añadir una prueba que confirme que el reinicio local conserva los registros compartidos. [Manejo del cambio](linked-family.js)
- [ ] **Validar de extremo a extremo.** En dos instalaciones de la misma familia con dos hijos, crear un aviso, corregirlo sin red y reconectar. Verificar que aparece una sola corrección y que el otro hijo conserva sus datos. En el mismo dispositivo, cambiar a una cuenta de otra familia y comprobar que sólo aparecen los perfiles que le corresponden. [Criterios de aceptación](https://github.com/AlejandroChavezA/Mom-squared/issues/43)
