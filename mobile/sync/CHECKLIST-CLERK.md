# Clerk y sincronización familiar en Mom²

| Trabajo | Responsable | Estado verificado |
| --- | --- | --- |
| [Configurar Clerk en Expo · #49](https://github.com/AlejandroChavezA/Mom-squared/issues/49) | Gera | Clave publicable de desarrollo configurada en el equipo de prueba. El formulario oficial de Mom² abrió en Chromium. La plantilla para otras instalaciones está en [`.env.example`](../../.env.example). |
| [Inicio y cierre de sesión · #50](https://github.com/AlejandroChavezA/Mom-squared/issues/50) | Gera | La prueba de registro web llegó a la verificación humana de Clerk. Queda registrar por plataforma el acceso completo, la persistencia al reabrir y el cierre de sesión. |
| [Base familiar y permisos · #42](https://github.com/AlejandroChavezA/Mom-squared/issues/42) | Sas | El [PR #48](https://github.com/AlejandroChavezA/Mom-squared/pull/48) entregó el esquema y las operaciones de Convex. El cliente usa el [contrato publicado](README.md). |
| [Vincular y sincronizar la familia en Expo · #43](https://github.com/AlejandroChavezA/Mom-squared/issues/43) | Gera | El cliente separa las sesiones y recupera la conexión. Dos navegadores con identidades ficticias y almacenamiento en memoria verificaron la corrección de un aviso sin red, el cambio de familia y la incorporación voluntaria de perfiles. Falta repetir el recorrido con cuentas autenticadas por Clerk. |
| [Proteger la familia al restablecer la demo · #51](https://github.com/AlejandroChavezA/Mom-squared/issues/51) | Gera | En las herramientas vinculadas se desactiva el reinicio. Las pruebas con dos instalaciones conservan los perfiles, el aviso y el pendiente del hermano. El modo local conserva su reinicio y la familia vinculada puede eliminar explícitamente un perfil. |
