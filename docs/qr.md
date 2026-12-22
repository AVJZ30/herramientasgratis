# Generador QR

- URL: `/herramientas/qr/`. QR estáticos locales sin cuenta; PNG, WebP y SVG.
- QR dinámicos: el navegador inicia sesión por enlace de correo con Supabase Auth (sesión propia de QR Studio); Netlify Functions verifica el usuario en cada operación. Netlify Blobs guarda los registros por ID de propietario. No se consultan tablas ni perfiles de Women's Period.
- El enlace estable es `/q/<id>`, reescrito por Netlify a la función QR. La respuesta 302 no se almacena en caché, de modo que es posible editar el destino. Una pausa o eliminación hace que las copias dejen de redirigir.
- Mantén el dominio de producción operativo para que los QR impresos sigan funcionando. No imprimas enlaces de deploy previews.
- Autenticación: en Supabase Auth verifica que el proveedor de correo esté habilitado, el envío de enlaces mágicos funcione y `https://herramientasonlinegratis.netlify.app/herramientas/qr/**` esté permitido en Redirect URLs (o permite la URL exacta con query `?mode=dynamic`). Revisa el SMTP y los límites de Auth antes de publicar a gran escala. No hace falta crear tablas para los QR.
- Los marcos disponibles son simple, insignia y borde fino. Las siluetas artísticas de círculo, corazón, hamburguesa o una imagen personalizada se componen de módulos decorativos externos y preservan el QR cuadrado real con un margen de cuatro módulos. El contorno personalizado se guarda como máscara de 48×48 (sin la imagen original), y se rechazan siluetas demasiado delgadas. Verifica cada código con una cámara antes de imprimir.
- Pruebas de la función (almacenamiento y autenticación simulados): `node --test tests/qr.test.mjs`.
