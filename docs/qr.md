# Generador QR

- URL: `/herramientas/qr/`. QR estáticos locales sin cuenta; PNG, WebP y SVG.
- QR dinámicos: registro e inicio con correo (identificador no verificado) y PIN de 8 dígitos. No se envían correos. Netlify Blobs almacena cuentas separadas en `qr-auth-v1`, PIN con scrypt y salt aleatorio, sesiones opacas con cookie HttpOnly, límite de intentos y registros por ID en `qr-dynamic-v1`. No se consultan perfiles de Women's Period.
- El enlace estable es `/q/<id>`, reescrito por Netlify a la función QR. La respuesta 302 no se almacena en caché, de modo que es posible editar el destino. Una pausa o eliminación hace que las copias dejen de redirigir.
- Mantén el dominio de producción operativo para que los QR impresos sigan funcionando. No imprimas enlaces de deploy previews.
- Las sesiones verificadas de la versión anterior se pueden restaurar desde el mismo navegador y migrar usando Configurar PIN, conservando el ID de propietario. No se vincula una cuenta nueva a un propietario anterior solo por conocer su correo. Si ya no se tiene la sesión anterior, una cuenta nueva no recupera sus QR; los registros originales no se borran. No existe recuperación por correo para las nuevas cuentas.
- Los marcos disponibles son simple, insignia y borde fino. Se conserva el QR cuadrado con su margen de lectura. Verifica cada código con una cámara antes de imprimir.
- Pruebas de la función (almacenamiento y autenticación simulados): `node --test tests/qr.test.mjs`.
