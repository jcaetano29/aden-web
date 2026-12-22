# Aden: atractivo y preparación comercial

El usuario pide mejorar el atractivo del juego y prepararlo para monetizar. Su prioridad explícita es que vuelva a jugar porque la experiencia lo atrapa. No tiene un enlace de cobro. La implementación continúa sobre Vite, Three.js y Colyseus existentes, sin publicación ni transacciones reales.

## Decisiones de producto

- Presentar la fantasía de aventura con el arte existente y un explorador interactivo de las cinco clases usando los modelos reales. La clase elegida pasa a la creación de personaje.
- Una portada cinematográfica, legible, con oro envejecido (#d9b774), azul noche (#101c29), marfil (#f0e6cf), acero (#8da6b8) y brasa (#c37c50). Cinzel para títulos y EB Garamond para narrativa, system-ui para controles. El paisaje y el personaje son protagonistas; controles secundarios discretos.
- Conservar acceso a personajes existentes, personalización, controles y guía. Navegación por teclado y móvil sin desbordamiento; el juego sigue indicando que requiere computadora.
- Dar jerarquía al combate local: daño recibido distinguible, impactos ajenos al mapa silenciosos, animación compatible con CSS2D, movimiento reducido. Recompensas del servidor en una cola independiente de errores, sin premios ni críticos inventados.
- Apoyo voluntario sin ventajas de juego, objetos, suscripciones ni recompensas prometidas. La acción de pago permanece inhabilitada hasta configurar una URL HTTPS válida. No se afirma que un clic o regreso del proveedor sea una compra.
- Antes de cobrar, impedir que fallos de almacenamiento parezcan cuentas/personajes ausentes. Registro sin sobrescritura, errores propagados y persistencia duradera obligatoria en producción.

## Límites reales

Esta entrega no demuestra retención ni ingresos: requieren jugadores reales. No implementa venta de cosméticos ni un libro de compras. La activación comercial requiere cuenta de cobro del titular, destino verificado y condiciones/contacto reales. Se documentan pendientes sin inventar identidad comercial ni política legal.

## Verificación

Pruebas de selección/clase/login, soporte deshabilitado y enlaces inseguros, foco del diálogo, eventos de combate, orden de recompensas, fallos de persistencia y registro concurrente. Suite completa con conexiones locales permitidas, compilación cliente/servidor y revisión visual de portada, creación y soporte en escritorio/móvil.
