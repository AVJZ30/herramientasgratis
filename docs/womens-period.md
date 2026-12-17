# Women's Period en Herramientas Gratis

Ruta: /herramientas/womens-period/

Se conserva el calendario, diario, bienestar, foro, asistente, ajustes, recordatorios, instalación PWA e iconos del proyecto original. Usa el proyecto Supabase blood y la misma estructura de datos con RLS de propietario. La clave publishable no otorga acceso a historiales privados.

## Configuración de Supabase
- Authentication → Sign In / Providers: habilitar **Allow anonymous sign-ins** si no está habilitado. No desactivar las verificaciones de cuentas previamente registradas.
- Authentication → URL Configuration: autorizar https://herramientasonlinegratis.netlify.app/herramientas/womens-period/ como Redirect URL para el acceso opcional de cuentas anteriores.
- Recomendación: activar protección antispam y revisar límites de sign-in anónimo.
- El asistente de esta integración usa la Edge Function independiente `herramientas-womens-period-assistant`, con sesión JWT y límite de 20 consultas por usuario por hora. No se modifica la función del sitio original.

## Sesión compartida
assets/access.js recuerda el correo normalizado y modo visual. No es autenticación por correo. Las herramientas futuras que necesiten una sesión pueden reutilizar Supabase Auth con la misma instancia/proyecto y comprobar su usuario, nunca buscar datos privados simplemente por correo. La cuenta anónima pertenece a una sesión de navegador. Cerrar sesión o borrar almacenamiento impide recuperar su historial sin una identidad verificada.

Las cuentas anteriores mantienen acceso con su método original. Las plantillas de correo existentes de Supabase se conservan en el proyecto original; no son necesarias para la nueva entrada anónima.
