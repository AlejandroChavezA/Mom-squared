# Mom²

Mom² ayuda a una mamá a decidir qué atender hoy según la etapa de cada hija o hijo. **alfre.si** es la SI de Mom². Interpreta cambios de horario y avisos escolares, y le pide a la mamá que confirme los cambios antes de guardarlos. Es una app de Expo para iOS, Android y web, en español de México. El perfil inicial de Leo y las tres guarderías son ejemplos ficticios de Chihuahua.

| Hoy a los seis meses | Hoy a los ocho años |
| --- | --- |
| <img src="brand/pantallas/expo-primer-anio.jpg" alt="Mom² propone comparar guarderías durante el primer año de Leo" width="245"> | <img src="brand/pantallas/expo-primaria.jpg" alt="En primaria, Mom² prioriza revisar un aviso escolar para Leo" width="245"> |

## Landing en Vercel

Para publicarla, importa este repositorio en Vercel y conserva la raíz del proyecto como **Root Directory**. La configuración de `vercel.json` construye la landing con Node y publica `dist-landing/`. Para revisarla en tu equipo desde la raíz del repositorio, ejecuta lo siguiente y abre [la portada local](http://127.0.0.1:4174/).

```sh
node scripts/build-landing.mjs
python3 -m http.server 4174 --bind 127.0.0.1 --directory dist-landing
```

## Ejecutar la app

El proyecto se probó con Node.js 22.14. También admite las ramas de Node compatibles con Expo SDK 58 que indica `package.json`. Desde la raíz del repositorio ejecuta:

```sh
npm ci
npm start
```

Abre el proyecto con Expo Go para SDK 58 en la misma red, o pulsa **i** para el simulador de iOS, **a** para Android y **w** para web. También puedes entrar directamente con `npm run ios`, `npm run android` o `npm run web`. El arranque levanta Metro en el puerto 8081 y el servidor de herramientas en el 4173.

### Probar con una cuenta de Mom²

1. En la raíz, copia `.env.example` a `.env.local` si todavía no existe. Si ya existe, agrega sólo las variables que falten.
2. Asigna a `EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY` la clave **publicable de desarrollo** de Mom². Git ignora `.env.local`. Con la clave vacía, Expo conserva el modo local.
3. Para probar los perfiles de la cuenta, asigna a `EXPO_PUBLIC_CONVEX_URL` la URL del despliegue de Convex preparado para esa instancia de Clerk. El teléfono necesita poder alcanzar esa URL.
4. Reinicia Metro después de cambiar las variables. Abre «Iniciar sesión», entra con una cuenta de prueba y comprueba que la app reconoce la sesión al reabrirla. En iOS y Android usa una compilación de desarrollo de Mom² para comprobar el regreso al identificador de la app desde el navegador.

El contrato de lectura y escritura y la configuración de la plantilla JWT están en la [guía de sincronización de Expo](./mobile/sync/README.md). La verificación de acceso por plataforma se sigue en el [issue #50](https://github.com/AlejandroChavezA/Mom-squared/issues/50).

## Probar cómo cambia Hoy

1. Abre el perfil de Leo, de seis meses en el ejemplo de noviembre de 2026. En **Comparar guarderías**, cambia únicamente el martes de las 07:00 a las 08:00. Patio del Sol pasa a ser compatible con 43 minutos de margen. Guarda la sede y abre **Editar respuesta** para anotar si Leo está en lista de espera o tiene una plaza confirmada. La fecha del registro familiar aparece junto al estado. El cupo publicado de ejemplo sigue visible.
2. En **Mi perfil → Agregar otro hijo o hija**, crea un perfil con fecha de nacimiento del 15 de junio de 2018. En 2026 aparecerá **Primaria**. Revisa un aviso de la escuela, prepara materiales o acuerda un proyecto. Vuelve a Leo desde el selector de Hoy para recuperar su plan.
3. En el perfil cambia **Mi prioridad** a **Acompañar su aprendizaje**. La primera sugerencia se ajusta dentro de las actividades de esa etapa. Puedes regresar a las sugerencias por etapa cuando cambie la rutina familiar.
4. Si la etapa escolar real difiere de la sugerida, elígela en el perfil y guarda. El modo automático vuelve a calcular la etapa al cumplir años, al regresar a la app y mientras permanece abierta. La vista de etapas permite mirar qué viene después.

El recorrido cubre primer año, primera infancia, transición al kínder, preescolar, primaria, secundaria y adolescencia. Los rangos orientan las sugerencias. Las convocatorias oficiales determinan los requisitos y fechas de inscripción. Cada perfil conserva sus pendientes, recuerdos, avisos y guardería guardada.

## Herramientas familiares

La barra inferior de Expo permite cambiar entre **Hoy**, **Guarderías**, **Familia** y **Mi perfil**. Desde **Familia** puedes elegir a un hijo, consultar sus avisos o abrir su agenda semanal. En **Mis recuerdos** puedes buscar y editar tanto las notas nuevas como las que guardaste al hacer un juego.

Desde **Mi perfil → Horarios, zonas y servicio médico** se pueden editar la jornada de cada día, las zonas de casa y trabajo y el uso del IMSS aun sin conexión. Al agregar otro hijo, se propone la rutina familiar y se puede ajustar para ese perfil. Si falla el almacenamiento de Expo, la app permite reintentar la lectura de la familia o el guardado de las ediciones pendientes.

La interfaz nativa incluye preparación de salidas, juegos, listas escolares, avisos con confirmación y relevo. Para los recordatorios del teléfono, la mamá concede permiso desde el perfil. El dispositivo programa los avisos con fecha futura. Al corregir o silenciar uno, se actualiza la programación.

Desde **Hoy → Buscar empleo** o desde **Hablar con alfre.si**, ENCAJE permite buscar y evaluar vacantes dentro de Mom² para iOS, Android y web. En los teléfonos consulta directamente por HTTPS las bolsas de H&M Group, Bosch y Accor en México. Puedes filtrar por puesto, ciudad, modalidad y jornada. Los enlaces externos abren el anuncio original, el mapa o el programa de regreso laboral de Luzz.

En **Evaluar guardería y sueldo** puedes elegir una de las guarderías IMSS de la localidad, con las del mismo código postal primero cuando la empresa publica ese dato. También puedes escribir otra dirección. El cálculo compara el turno con la apertura, el cierre y el traslado que indiques. Del sueldo neto mensual descuenta cuidado y transporte y compara el resultado con la cantidad que necesitas conservar. Al volver a la lista, cada tarjeta conserva su evaluación durante la visita. Las apps móviles incluyen las direcciones y los horarios del [directorio 2026 del IMSS](https://www.imss.gob.mx/servicios/guarderias).

Las pantallas de herramientas se abren dentro de la app y comparten el perfil activo. Allí se puede dictar, leer una captura escolar y compartir un encargo revocable. En Mac compatible, el servidor puede usar el modelo de lenguaje local de Apple, Vision y el modelo de voz en español instalado. Cuando no está disponible el modelo de interpretación, la entrada escrita y las reglas locales permiten continuar. Las fotos y el audio solo se procesan cuando la mamá usa esas funciones.

Para ejecutar el servidor por separado usa `npm run server`. El modo individual escucha en `127.0.0.1:4173`. El arranque de desarrollo con Expo también permite entrar por la red local. En una compilación distribuida, configura `EXPO_PUBLIC_API_URL` con la dirección HTTPS del servidor antes de compilar. Para incrustar las herramientas desde Expo Web en otro dominio, el servidor requiere `MOM2_WEB_ORIGIN` con el origen exacto de esa web. En móvil, las actividades por etapa funcionan también sin ese servidor. Un encargo compartido necesita que quien lo recibe tenga acceso a la misma dirección.

Para probar cómo responde alfre.si cuando el modelo está desconectado, arranca el servidor con `MOM2_SI_MODE=rules npm run server`.

## Verificar un cambio

| Comando | Qué comprueba |
| --- | --- |
| `npm test` | Datos y reglas de perfiles, agenda, avisos, vacantes, guarderías, horarios y cálculo de ingreso. |
| `npm run test:expo` | Perfiles y recuperación sin red, herramientas, navegación, agenda, recuerdos y evaluación de vacantes en Expo Web. Requiere Chrome, Metro en el puerto 8081 y el servidor en el 4173. |
| `npm run test:navegador` | Herramientas web, cambios de un solo día, recuperación sin red y reinicio. Requiere Chrome y servidor en el puerto 4173. |
| `node qa/etapas.mjs` | Cambio de etapa durante un cumpleaños, corrección familiar e historial de cuidado en las herramientas web. |
| `npm run export` | Paquetes de producción para iOS, Android y web en la carpeta local `dist/`. |

El [logo de la app](./brand-mark.svg) es una m minúscula bajo un techo coral, con un ² a la derecha. Los [criterios de las tareas](./BACKLOG.md) y la [guía de prueba con familias](./brand/validacion.md) están en el repositorio. La guía identifica el ensayo ficticio y conserva un registro para la futura sesión con una mamá.
