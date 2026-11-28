# Mom² · Primer uso y validación

## Recorrido para presentar

Usa la familia ficticia de Leo. Para ver la bienvenida otra vez, abre una ventana privada nueva. La demo conserva los cambios en el navegador desde el que se hicieron.

| Pantalla | Acción de mamá | Qué debería ver |
|---|---|---|
| [Bienvenida](./pantallas/bienvenida.jpg) | Elegir **Explorar el ejemplo** o **Editar mi perfil**. | La primera opción abre el día de Leo. La segunda permite escribir un apodo y una jornada. |
| [Hoy con Leo](./pantallas/hoy.jpg) | Pulsar **Buscar guardería** y revisar qué trámite puede adelantar. | La comparación usa el horario del perfil. El siguiente trámite aparece en Hoy con un enlace del IMSS. |
| [Guarderías](./pantallas/guarderias.jpg) | Comparar el lunes a las 07:00. Volver a Hoy y escribir «El martes entro a las ocho de la mañana». Confirmar el cambio. | Patio del Sol llega tarde el lunes. El martes deja 43 minutos de margen. Al cambiar a miércoles se conserva la entrada a las 07:00. |
| [Cuando ninguna encaja](./pantallas/sin-coincidencias.jpg) | En Mi perfil, cambiar solo el lunes a las 05:00, guardar y volver a Guarderías. | La pantalla dice que ninguna opción tiene llegada a tiempo confirmada. Conserva las fichas para que mamá pueda leer por qué y cambiar el horario si se equivocó. |

## Pruebas técnicas del 28 de noviembre de 2026

- Chrome abrió Hoy, Guarderías, Familia y Mi perfil con anchos de 320, 390 y 1440 píxeles. El contenido siguió dentro del ancho al aumentar el texto al 200 %, incluidos los paneles desplegables abiertos de Familia. Las cuatro capturas del recorrido se tomaron a 390 píxeles.
- El navegador cargó las tres fuentes locales y el símbolo de marca. La navegación móvil ofreció objetivos de al menos 44 × 44 píxeles. El botón de la acción principal alcanzó una relación de contraste de 5.56:1, la navegación activa 7.85:1 y el texto secundario sobre marfil 5.62:1.
- Al interrumpir la petición de interpretación, Hoy mostró cómo corregir el horario en Mi perfil. Tras guardar el lunes a las 05:00, el árbol de accesibilidad expuso el aviso de cero coincidencias y la etiqueta «No encaja».
- Queda por observar una sesión con VoiceOver o TalkBack, el uso con una sola mano en un teléfono físico y el recorrido de una mamá. El árbol de accesibilidad comprobado en Chrome cubre los textos y estados que el navegador entrega al lector.

## Sesión con una mamá

Pide permiso para tomar notas y usa únicamente la familia ficticia. Lee esta consigna sin señalar botones: «Vuelves al trabajo. Entras a las siete, excepto los martes que entras a las ocho. Encuentra una guardería que te sirva el martes y averigua qué harías después de elegirla». Espera a que decida que terminó o pida ayuda. Si le das una pista, registra en qué paso la necesitó. Al final, pregunta qué tendría que hacer para confirmar una plaza y cómo cambiaría el horario de un solo día.

**SIMULACIÓN · EJEMPLO FICTICIO**. Esta fila ilustra cómo anotar una sesión. Aún no se realizó una prueba con una mamá.

| Escenario | Meta | Duda | Resultado sin ayuda | Resultado tras una pista | Cambio sugerido |
|---|---|---|---|---|---|
| Una mamá ficticia retoma el turno de las 08:00 el martes. | Guardar una opción viable y saber si tiene plaza. | «Ya guardé Patio del Sol, ¿también quedó inscrito Leo?» | Encuentra y guarda la sede. Interpreta «1 lugar publicado» como una plaza apartada. | Al releer la fecha del dato de cupo y la indicación de confirmarlo, distingue la selección personal de la inscripción. | Probar «Guardada en tu lista. Confirma el cupo con la sede» junto a la opción elegida. |

**Registro para una sesión real**

| Fecha y dispositivo | Acción completada sin ayuda | Primera duda y minuto | Pista ofrecida | Resultado tras la pista | Cambio a evaluar |
|---|---|---|---|---|---|
| Pendiente | — | — | — | — | — |
