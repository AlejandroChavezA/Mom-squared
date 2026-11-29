# Mom² · Backlog de desarrollo

Mom² ayuda a una mamá a saber qué sigue para su hijo. Su SI se llama **alfre.si**. La primera versión debe ahorrarle una decisión concreta el primer día, aun si ninguna escuela o guardería usa la app.

**Primer corte.** App Expo para iOS, Android y web, en español de México y con ejemplos de Chihuahua. Hoy cambia con cada perfil, desde el primer año hasta la adolescencia. La mamá puede ajustar la etapa y priorizar tiempos, apoyo o aprendizaje. El perfil, las guarderías, los horarios y los trayectos de la demo son ficticios. La columna «Depende de» permite repartir el trabajo por frente.

**Identidad visual.** La guía de Sas es la referencia para T01, T07, T10 y T37. Define lavanda profundo `#514477` para marca y navegación, salmón cálido `#E99A89` para acciones, marfil `#F8F4EF` como fondo y carbón `#34343B` para texto. El [logo de la app](./brand-mark.svg) muestra la m² bajo un techo coral. La demo usa Plus Jakarta Sans para títulos e Inter para texto y datos. El equipo documentó el primer uso, la comparación y el caso sin coincidencias en [las pantallas verificadas](./brand/validacion.md). [Guía visual completa · GitHub #40](https://github.com/AlejandroChavezA/Mom-squared/issues/40)

### Entrega de hoy · sábado 28 de noviembre, 19:00 de Chihuahua

| Hora local | Objetivo | Prueba para pasar al siguiente bloque |
|---|---|---|
| 16:15–17:00 | Construir en paralelo la interfaz, las tres sedes y la interpretación de horarios. | Se abre «Hoy» y el motor distingue la sede que abre tarde de la que permite llegar al trabajo. |
| 17:00–17:45 | Conectar perfil, solicitud en español, siguiente trámite y opciones guardadas. | Mamá confirma un cambio exclusivo del martes y el miércoles conserva su horario. |
| 17:45–18:20 | Probar la aplicación completa en móvil y escritorio. | Otra persona puede usarla, recargar y volver a sus datos. Un cupo desconocido sigue marcado por confirmar. |
| 18:20–18:40 | Corregir fallas que impidan presentar y ensayar el recorrido. | El equipo puede repetirlo desde el estado inicial y explicar de dónde sale la recomendación. |
| 18:40–19:00 | Reservar margen para preparar la entrega y abrir la copia que se va a presentar. | La demo funciona desde el equipo de presentación y tiene arranque local de respaldo. |

Los horarios son topes para tomar decisiones. Si el recorrido queda verificado antes, el tiempo restante queda disponible para ensayar. La cartilla se mantiene en la segunda entrega. La pestaña Familia permite probar los avisos escolares y el relevo.

## 1. Hackathon · Un recorrido que funciona de principio a fin

**Historia de aceptación.** «Regreso al trabajo a las siete. ¿Qué guardería me sirve y qué puedo adelantar hoy?». Mamá indica la edad de Leo, sus zonas de casa y trabajo y su horario. alfre.si explica qué opción le permite llegar, qué sabe del cupo y qué trámite puede preparar. Si el martes entra más tarde, cambian las opciones del martes. Al volver a abrir la app, el resto de la semana y los pendientes resueltos siguen correctos.

| Tarea | Frente | Depende de | Lista cuando… |
|---|---|---|---|
| ☑ T01 · Cerrar el guion y dibujar tres pantallas | Producto y diseño | — | Hay bocetos de bienvenida, **Hoy con Leo** y comparación de guarderías. Incluyen el primer uso y el caso donde ninguna opción alcanza. |
| ☑ T02 · Levantar la aplicación móvil web | Ingeniería | — | Se elige el stack, se separan claves del código y un comando documentado arranca la app desde un checkout limpio. Se puede navegar desde un teléfono o una ventana móvil. |
| ☑ T03 · Definir datos y preparar ejemplos | Datos | T01 | Hay un perfil ficticio, tres guarderías, horarios por día, trayectos de ejemplo y una ficha oficial de requisitos. Cada dato conserva procedencia, fecha y estado de confirmación. Los ejemplos incluyen apertura tardía y cupo desconocido. |
| ☑ T04 · Crear y editar el perfil | App | T02, T03 | Mamá guarda apodo, fecha de nacimiento, zonas aproximadas y jornada por día. Puede corregir el martes, recargar y conservar el cambio. Puede empezar sin subir documentos. |
| ☑ T05 · Interpretar una petición en español | SI | T02, T03 | De «entro a las siete, excepto los martes que entro a las ocho» obtiene dos horarios que mamá puede revisar. Si «a las siete» es ambiguo, pregunta. La entrada manual permite continuar si falla el modelo. |
| ☑ T06 · Calcular qué guarderías encajan | Datos y lógica | T03 | Comprueba edad, hora de apertura, tiempo para dejar al niño y traslado al trabajo por día. Explica el margen en minutos. Un trayecto desconocido queda pendiente. Tiene pruebas para una sede cercana que abre tarde, un cambio solo el martes y cero coincidencias. |
| ☑ T07 · Mostrar las opciones y permitir guardar una | App | T04, T06 | Cada tarjeta explica por qué encaja o por qué queda fuera. Distingue horario compatible, cupo publicado con fecha, cupo por confirmar y plaza confirmada para el menor. Guardar una opción conserva la selección al recargar. |
| ☑ T08 · Ordenar los trámites que sí aplican | Producto y datos | T03 | Una ficha de ejemplo del IMSS relaciona el alta como beneficiario con la solicitud de guardería. Si mamá ya completó el alta, cambia el siguiente paso. Puede ver el requisito original y su fuente. |
| ☑ T09 · Integrar la pantalla «Hoy» | App y SI | T04, T05, T07, T08 | Una petición lleva a una opción explicada y una acción que mamá puede hacer hoy. Puede marcarla, posponerla o corregir un dato. Repetir la petición no duplica el pendiente. |
| ☐ T10 · Probar y preparar la demo | Todo el equipo | T09 | Otra persona completa el recorrido desde cero en móvil. Se prueba una frase nueva con el modelo real, caída del modelo, recarga, borrado de los datos de demo y cambio de un solo día. Hay enlace de prueba o ejecución local y una forma de reiniciar el ejemplo. |

**Estado comprobado en esta Mac.** La demo se abre y el recorrido ya pasó una prueba de navegador en escritorio y móvil. La consulta en español tiene modelo local y respaldo por reglas. T01 incluye bienvenida, las pantallas del recorrido y el caso sin coincidencias. En T07 se prueban el cupo ficticio de la sede, la espera y la plaza que registra la familia para cada menor. T10 tiene verificación automática, queda el ensayo del equipo de presentación.

**Orden de arranque.** Producto dibuja T01 mientras ingeniería inicia T02. En cuanto esté T03, se pueden repartir perfil e interfaz, interpretación de lenguaje y motor de compatibilidad. La primera integración empieza cuando T05 puede interpretar una frase y T06 puede responder con una razón verificable.

**Si se acaba el tiempo:** presentar T01–T10 con entrada escrita, tres ubicaciones y trayectos precargados. Si el modelo real falla en la presentación, el modo manual permite recorrer el producto. Identificar en la demo qué parte está simulada.

## 2. Segundo corte · Hacer algo una sola vez y que alfre.si recuerde el cambio

La cartilla amplía el recorrido de guardería. Avisos, relevo y cuento forman otro recorrido independiente para una familia que **ya** tiene guardería o escuela. Se puede construir cualquiera de los dos sin esperar al otro.

| Tarea | Frente | Depende de | Lista cuando… |
|---|---|---|---|
| ☐ T11 · Fotografiar o capturar la cartilla | App | T02, T04 | La mamá carga una cartilla ficticia, puede recortar o repetir la foto y tiene alternativa de captura manual. Se ve a qué menor pertenece. |
| ☐ T12 · Extraer anotaciones y pedir confirmación | SI y datos | T11 | Cada vacuna y fecha propuesta apunta al renglón de origen. Mamá puede corregir y guardar. Un sello borroso queda «por verificar» y sustituir la misma foto no crea otra dosis. |
| ☐ T13 · Crear un recordatorio desde la cartilla | App | T09, T12 | Una fecha que mamá confirma crea un único aviso interno. Corregir la fecha actualiza ese aviso. Los campos ilegibles aparecen como preguntas para la siguiente visita. |
| ☑ T14 · Convertir un aviso escolar en una acción | SI | T03, T04 | Al pegar texto o subir una captura, identifica menor, instrucción, fecha y frase de origen. Distingue una pregunta de un anuncio. Si entran versiones incompatibles sin resolución, pide aclaración. |
| ☑ T15 · Aplicar correcciones sin duplicar pendientes | Ingeniería | T09, T14 | Si la escuela cambia la salida de la puerta A a la B, se actualiza la acción existente. El aviso original sigue consultable. Un mensaje reenviado o una referencia ambigua a otro hijo no modifica el plan por error. |
| ☑ T16 · Generar «Relevo en 30 segundos» | App y SI | T15 | Mamá dice quién recoge al niño y recibe un borrador con la puerta vigente y los encargos pertinentes. Puede editar, copiar o compartir desde su teléfono. El destinatario puede leerlo sin cuenta ni acceso al expediente. |
| ☑ T17 · Generar «Cuéntaselo conmigo» | SI y contenido | T14 | alfre.si convierte hechos confirmados en un cuento breve en palabras familiares. Si la abuela recogerá al niño por primera vez, cuenta ese cambio sin inventar quién más irá o a qué hora volverá mamá. |
| ☑ T18 · Aceptar notas de voz con una mano | App y SI | T05 | Grabar, cancelar, revisar transcripción y corregir funcionan en móvil. Si no hay permiso de micrófono, se puede escribir. Una nota puede alimentar el perfil o, cuando esté listo T14, un aviso escolar. |

## 3. Primera beta · Del recién nacido al preescolar

Construir primero los módulos que las entrevistas con mamás sitúen entre sus pendientes más frecuentes. Las tareas de la sección 5 definen qué hace falta para abrir un piloto con información real.

| Tarea | Depende de | Lista cuando… |
|---|---|---|
| ☐ T19 · Registro Civil, acta, CURP y alta médica | T08 | Para el municipio e institución elegidos hay requisitos vigentes, orden, documentos, enlace oficial y forma de retomar. Un comprobante o la confirmación de mamá permite marcar un paso como terminado. |
| ☐ T20 · Incorporar catálogo local de guarderías | T07 | Las fichas registran sede, edades, horario, fuente, fecha de consulta y cómo confirmar cupo. Una fuente sin disponibilidad vigente muestra «por confirmar». Un resultado en lista de espera se distingue de una plaza asignada. |
| ☐ T21 · Buscar cerca de casa, empleo o trayecto | T20 | Compara la jornada completa usando tiempos de ruta, identifica si son estimaciones y funciona con zonas aproximadas. Si el servicio de mapas falla, conserva el directorio y la opción de ingresar tiempos manualmente. |
| ☐ T22 · Escuelas y entrada a preescolar o kínder | T04, T08 | Usa fecha de nacimiento, localidad, ciclo y convocatoria oficial. Muestra escuelas cercanas, grado aplicable y fecha de preinscripción. Si aún no hay convocatoria publicada, permite guardar el interés. |
| ☐ T23 · Vacunas por edad y seguimiento | T12, T13, T35 | Contrasta registros confirmados con el esquema oficial aplicable y versionado. Se distinguen dosis registradas, próximas según esquema y anotaciones por aclarar. Los casos de prueba y textos pasan revisión clínica antes del uso con familias. |
| ☑ T24 · «Sus pequeños estrenos» y actividades | T04 | Cada etapa ofrece una ilustración, algo que mamá podría observar y un juego sencillo con fuente y rango orientativo. Ella puede guardar un recuerdo o cambiar de actividad. No se califica el desarrollo del niño. |
| ☐ T25 · Guías de sueño y cuidado de la piel | T35 | La familia encuentra información revisada por etapa, criterios sobre productos y cuándo consultar. Cada ficha muestra fuente y última revisión. |
| ☐ T26 · Primeros auxilios de acceso inmediato | T35 | Desde el inicio abre guías pediátricas validadas y, en México, la opción de llamar al 911. La ruta y el contenido esencial funcionan aunque alfre.si esté fuera de servicio. La mamá inicia la llamada. |
| ☐ T27 · Varios hijos y permisos de avisos | T09, T15 | Cada documento, recordatorio y borrador pertenece al perfil correcto. Se puede elegir niño, silenciar o posponer avisos y activar notificaciones del teléfono de forma voluntaria. Cambiar una fecha cancela el aviso anterior. |
| ☑ T28 · Conversar con alfre.si y retomar un asunto | T09, T14, T19, T20 | «¿Y si mejor busco cerca de casa?» retoma la búsqueda del menor actual. Al responder «¿por qué?» muestra qué dato familiar y qué fuente usó. Mamá ve, edita o elimina lo que alfre.si recuerda. Una pregunta sin fuente suficiente queda abierta y una urgencia dirige al acceso de ayuda. |

## 4. Extensiones propuestas para validar con mamás

Estas funciones surgieron en la conversación. Su inclusión en una versión posterior depende de qué carga les quiten en la práctica.

| Tarea | Depende de | Lista cuando… |
|---|---|---|
| ☐ T29 · Una comida para todos | T04, T35 | Con lo que hay en casa, tiempo y alimentos que la familia ya usa, propone una preparación familiar acorde con guías por etapa y respeta las restricciones que mamá confirma. |
| ☑ T30 · ¿A qué hora empezamos a salir? | T04, T09 | Separa preparación y trayecto usando salidas que mamá elija guardar. Puede corregir el margen y comparar la estimación con la llegada real. |
| ☑ T31 · ¿Cómo te echo la mano? | T09, T36 | Mamá comparte un enlace privado a tareas concretas. Dos personas no pueden tomar la misma tarea a la vez. Ella puede revocar el enlace y el destinatario solo ve lo necesario. |
| ☑ T32 · Un ratito para mí | T04 | Mamá guarda algo suyo y puede retomarlo con el tiempo que tiene. «Tengo quince minutos» recupera dónde se quedó sin agregarle tareas vencidas. |

## 5. Uso con familias reales · Calidad, privacidad y operación

| Tarea | Depende de | Lista cuando… |
|---|---|---|
| ☐ T33 · Validar la experiencia con mamás | T01 | Probar el lenguaje y los bocetos desde el inicio. Con T10 listo, observar un recorrido sin ayuda y registrar en qué punto dudan, qué acción logran completar y cuánto les cuesta corregir a alfre.si. |
| ☑ T34 · Ampliar el modelo de datos y las evaluaciones de alfre.si | T03, T10 | Se distinguen menor, documento, observación, fuente, confirmación y pendiente. Hay pruebas con frases nuevas, audios ruidosos, fechas relativas, reintentos, avisos contradictorios y dos hijos con el mismo apellido. |
| ☐ T35 · Crear el proceso editorial y de revisión clínica | T03 | Cada guía tiene responsable, jurisdicción, fuente, versión, fecha de revisión y mecanismo para retirar contenido desactualizado. Una persona calificada revisa salud infantil y emergencias antes de liberar esos módulos. |
| ☐ T36 · Proteger los datos familiares | T02, T03 | Definir qué se procesa en el dispositivo y qué sale a un proveedor, con qué autorización y por cuánto tiempo. Verificar control de acceso entre familias, almacenamiento protegido, exportación y borrado, incluidos archivos y avisos. Excluir cartillas, identificadores y transcripciones de los registros técnicos. |
| ☐ T37 · Comprobar accesibilidad y recuperación | T09 | Probar lector de pantalla, tamaño de texto, contraste, controles con una mano, red intermitente y reintentos que no dupliquen datos. Captura manual disponible cuando falla una extracción. |
| ☐ T38 · Preparar operación y medir utilidad | T10, T33, T36 | Separar demo y piloto. Documentar instalación, despliegue, reversión, actualización de fuentes y canal de soporte. Comprobar latencia y costo por petición antes de ampliar acceso. Medir si mamá resolvió el pendiente y cuántas correcciones necesitó, sin registrar el contenido familiar. |
| ☐ T39 · Autorizar el piloto por módulo | T34, T36, T37, T38 | Verificar con dos cuentas el aislamiento, borrado y revisión antes de compartir. Revisar los datos locales de cada módulo publicado y repetir sus pruebas de aceptación. Los módulos de salud requieren además T35 y su propia revisión funcional. |

## Fuentes iniciales para las fichas de Chihuahua y México

- Registro y documentación del nacimiento. [Registro Civil de Chihuahua](https://tramites.chihuahua.gob.mx/tramite.aspx?dependencia=Secretar%C3%ADa+General+de+Gobierno&identificador=641&tramite=Nacimiento)
- Requisitos de alta para la solicitud y disponibilidad según edad. [Sistema de inscripción a guarderías del IMSS](https://www.imss.gob.mx/servicios/guarderias/inscripcion-guarderias) · [Trámite de guardería](https://www.imss.gob.mx/tramites/imss01006)
- Esquema y formato de referencia para el expediente infantil. [Cartillas Nacionales de Salud](https://www.gob.mx/salud/documentos/cartillas-nacionales-de-salud-2026)
- Localización de escuelas y convocatorias por ciclo. [Sistema de Información Educativa de Chihuahua](https://sie2.chihuahua.gob.mx/publico/)
- Actividades por etapa y ruta de ayuda nacional. [Crianza y desarrollo de UNICEF](https://www.unicef.org/parenting/es/desarrollo-infantil/consejos-crianza) · [Servicio de emergencias 911](https://www.gob.mx/911/articulos/servicio-de-atencion-de-llamadas-de-emergencias-9-1-1?idiom=es)
