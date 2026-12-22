# Aportes voluntarios a Aden

El panel funciona sin una cuenta de cobro. Si no hay una URL válida, muestra
«Aportes aún no disponibles» y permite volver al juego. Jugar sigue siendo gratis.

No se prometen ventajas, objetos, acceso exclusivo ni ingresos para el proyecto.
Este módulo no crea suscripciones, procesa pagos, registra aportes ni valida
transacciones. Tampoco cambia personajes o progreso.

## Habilitar el enlace

1. Crear y verificar una cuenta propia en el proveedor elegido y preparar su
   página pública de aportes. Revisar allí el importe, la moneda, la frecuencia
   del cobro, las condiciones y las opciones de contacto o devolución.
2. Verificar que el proveedor permita este uso y que la página identifique al
   destinatario correcto. El titular debe decidir los requisitos aplicables
   antes de habilitar cobros.
3. Configurar `VITE_SUPPORT_URL` con la URL pública HTTPS completa en
   `client/.env.local` para desarrollo, o en el entorno de compilación del cliente
   para la publicación. Por ejemplo: `VITE_SUPPORT_URL=https://proveedor.example/tu-pagina`.
   El dominio del ejemplo es ilustrativo; no es una página de cobro operativa.
4. Reconstruir el cliente con `npm run build --workspace @aden/client`.
   Las variables `VITE_` se incluyen en el cliente y son públicas: nunca colocar
   contraseñas, claves de API, tokens de administración ni enlaces privados.
5. Revisar el panel en escritorio y móvil: debe mostrar el dominio correcto y
   abrir el sitio externo en una pestaña nueva. Revisar la página de destino sin
   realizar un pago real como parte de la verificación técnica.

La validación acepta HTTPS y rechaza URLs vacías, esquemas inseguros, credenciales
embebidas y caracteres de control. No verifica la identidad, disponibilidad o
confiabilidad del proveedor. Eso queda a cargo del titular antes de publicar.
La URL configurada se conserva; el juego no añade identificadores de jugador ni
parámetros para simular pagos exitosos. El regreso al juego no confirma un aporte.

Para deshabilitar los aportes, quitar `VITE_SUPPORT_URL` y volver a compilar.
No hace falta configurar correo ni otros datos para mantener el panel deshabilitado.

## Comprobación local

```sh
npm run test --workspace @aden/client -- src/commerce/support.test.ts src/render/SupportPanel.test.ts
```

Las pruebas cubren la ausencia de configuración, las URLs inseguras, la apertura
externa, el aislamiento de atajos del juego, el foco del teclado y el cierre del modal.
No contactan un proveedor ni generan transacciones.
