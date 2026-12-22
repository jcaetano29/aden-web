# Aden: entrega del 17 de octubre de 2026

## Implementado

- Portada con dirección visual coherente, jerarquía clara y explorador de las cinco clases mediante los modelos 3D reales. La selección pasa a la creación. Se reutiliza un solo visor y se pausa fuera de pantalla.
- Vista móvil sin desbordamiento horizontal, navegación por teclado y corrección del foco inicial que podía interrumpir la exploración.
- Marcador dorado del mismo objetivo que usa el minimapa. Se actualiza al viajar, se oculta sin objetivo o al morir y no intercepta clics.
- Daño recibido coral, daño causado dorado, impactos secundarios discretos. Los combates invisibles de otros mapas no producen sonidos ni sacudidas locales. Movimiento reducido y límite de indicadores que conserva los golpes importantes.
- Recompensas confirmadas por el servidor con cola propia, incluyendo nivel, habilidades, diaria y logros. El premio de bienvenida espera al prólogo y al primer fotograma del mundo.
- Aportes voluntarios accesibles desde la portada y desde la crónica (T). Deshabilitados sin enlace real; al habilitarlos muestran el dominio y abren el sitio externo. No conceden objetos ni ventajas.
- Registro sin sobrescritura y errores de lectura de cuenta/personaje que rechazan el ingreso antes de crear o guardar valores por defecto. Producción rechaza la persistencia temporal y los accesos sin modo explícito.
- Separación visual de los avisos de zona y Castillo del Caos.

## Comprobado

Suite completa con acceso a sockets locales: shared 291, servidor 434, cliente 431. Después de la última regresión de foco, suite completa del cliente: 432. Total actual: **1157 pruebas**. Los últimos ajustes de avisos/recompensas y limpieza de mocks pasaron además sus pruebas específicas (22 cliente + 8 persistencia). TypeScript del cliente y servidor, compilaciones de ambos y revisión independiente del diff sin hallazgos importantes nuevos.

Prueba manual en el navegador a 1280×720 y 390×844: portada, selección de clase, creación, prólogo, recompensa diaria, marcador de Rowan, diálogo y aceptación de misión, viaje al bosque, combate con habilidad, primera baja y logro Primera Sangre, crónica y apertura/cierre del apoyo con restauración de foco. La consola no registró errores en la sesión revisada. Capturas locales en `artifacts/launch/`.

El build conserva una advertencia por el tamaño del chunk compartido de CharacterFactory (aprox. 862 kB sin comprimir). No se midió rendimiento en equipos de gama baja ni retención de jugadores reales. Las pruebas locales usan almacenamiento temporal; no validan la configuración o disponibilidad de Supabase en producción.

## Pendiente para recibir dinero

El usuario todavía no tiene una cuenta/enlace de cobro. No hubo publicación ni transacciones reales. Para activar aportes hay que crear y verificar el medio de cobro, definir su contacto y condiciones reales, configurar `VITE_SUPPORT_URL`, reconstruir y revisar el destino. Procedimiento en [supporter-launch.md](supporter-launch.md).

Esto prepara **aportes voluntarios**, no venta de cosméticos. Una tienda de productos requeriría pedidos, confirmación de pagos del servidor, derechos persistentes y recuperación/reembolsos. No se simulan estas funciones.

Antes de un lanzamiento público amplio también quedan controles operativos de cuentas: recuperación, limitación de intentos, revisión del hash síncrono y configuración real de persistencia. Detalle en [launch-security.md](launch-security.md). No se garantiza rentabilidad; para evaluarla hacen falta sesiones reales, retorno de jugadores y aportes efectivamente recibidos.
