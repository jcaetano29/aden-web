# Protección de cuentas y progreso antes del lanzamiento

## Cambios implementados

- `SupabasePersistence.load` y `loadAccount` distinguen una fila ausente de una consulta fallida. Solo una consulta exitosa sin fila devuelve `null`. Un error rechaza el acceso con un mensaje de reintento sin exponer detalles internos de Supabase.
- Si falla la carga de un personaje, `GameRoom.onJoin` libera la reserva de la cuenta antes de rechazar. No crea un jugador con valores iniciales ni incluye ese personaje en los guardados. Se puede reintentar.
- `saveAccount` registra mediante `INSERT`, sin actualizar filas existentes. La restricción única de `accounts.name` decide qué registro concurrente gana; el segundo recibe un error. `InMemoryPersistence` conserva el mismo contrato. El nombre del método se conserva por compatibilidad, pero no sirve para cambiar contraseñas.
- Los errores de creación de cuenta se propagan a la autenticación. El servidor no admite al jugador cuando la base de datos no confirma el registro.
- Con `NODE_ENV=production`, crear la persistencia exige `SUPABASE_URL` y `SUPABASE_SERVICE_KEY` no vacíos. Una configuración incompleta o con valores de espacios rechaza la creación de la sala; no activa almacenamiento temporal.
- Con `NODE_ENV=production`, la autenticación exige `mode: 'login'` o `mode: 'create'`. El acceso sin modo usado por fixtures y pruebas locales continúa disponible fuera de producción.

No se cambió el esquema ni se migraron cuentas. Los datos existentes, la verificación de contraseñas con scrypt y la cola de guardados conservan su formato.

## Verificación

Las pruebas de `createPersistence`, `PersistenceService`, `SupabasePersistence` y `LaunchAuth` cubren configuración incompleta, rechazo de modos públicos inválidos, registro/login válidos, compatibilidad local, errores de lectura/escritura y registros concurrentes. Las pruebas de Supabase usan el cliente real y respuestas HTTP simuladas; no acceden a producción. El caso de error de personaje atraviesa `GameRoom.onJoin` y el guardado de sala, comprueba que no sale ninguna escritura y que se puede volver a intentar.

Ejecutar desde la raíz:

```powershell
npm run test --workspace @aden/server -- src/persistence src/auth src/rooms/LaunchAuth.test.ts src/rooms/GameRoom.test.ts src/rooms/CharacterAppearance.test.ts src/rooms/Trade.test.ts
```

Resultado local del 17 de octubre de 2026: **162 pruebas aprobadas en 10 archivos**. Las pruebas con conexiones locales requirieron ejecutarse fuera del sandbox, que inicialmente devolvía `connect EACCES` a localhost. Registro de esa ejecución: `artifacts/launch-security-tests.log` (artefacto local ignorado por Git).

## Condiciones de despliegue

- Configurar explícitamente `NODE_ENV=production` en el host del servidor. El Dockerfile ya lo declara; verificarlo también si se usa Railpack u otro comando de inicio.
- Mantener la clave de servicio de Supabase exclusivamente en el servidor. Este cambio no añade claves al cliente ni a los documentos.
- Verificar en la base de datos la restricción única de `accounts.name`, ya requerida por el `upsert` anterior. Las pruebas simulan esa restricción; no verifican el esquema remoto.
- El control de configuración ocurre al crear una sala. Un proceso que escucha HTTP no demuestra por sí solo que la persistencia esté configurada ni accesible; la comprobación operativa debe incluir crear una cuenta de prueba y recuperar su progreso tras reconectar.

## Limitaciones pendientes antes de cobrar

- No hay checkout, webhooks de pago verificados, registro de órdenes, derechos de cosméticos ni gestión de reembolsos. Estas protecciones no habilitan compras reales.
- Los nombres siguen siendo identificadores de cuenta y personaje. No hay correo verificado, recuperación/cambio de contraseña ni migración de personajes antiguos sin cuenta. No se deben asignar compras a personajes heredados sin resolver su titularidad.
- Se mantiene la longitud mínima histórica de cuatro caracteres. Falta endurecer la política de contraseñas y agregar límites de intentos por cuenta/origen. La derivación con `scryptSync` ocupa el hilo del servidor durante cada comprobación.
- La exclusión de sesiones simultáneas usa memoria del proceso. No protege varios servidores escribiendo el mismo personaje; no escalar a múltiples procesos hasta agregar coordinación durable.
- La cola de reintento y los cambios de los últimos 15 segundos viven en memoria. Una caída abrupta puede perder avances aún no confirmados. Las compras futuras deben usar un registro transaccional independiente de esos snapshots.
- Los errores de persistencia de guilds mantienen su tratamiento previo y no forman parte de esta corrección. Respaldos, restauración, alertas, reglas de acceso de la base y schema remoto requieren verificación operativa.
- Faltan los datos y políticas comerciales definitivos (responsable, soporte, privacidad y condiciones de compra/reembolso). El documento describe el estado técnico, no acredita cumplimiento legal ni habilitación comercial.
