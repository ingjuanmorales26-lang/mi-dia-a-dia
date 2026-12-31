# Mi día a día — instalación

## 1. Base de datos (Supabase, gratis)
1. Crea una cuenta en supabase.com y un proyecto nuevo.
2. Ve a **SQL Editor**, pega todo el contenido de `schema.sql` y ejecútalo.
3. Ve a **Authentication → Providers → Email** y desactiva **Allow new users to sign up**. Así nadie más puede registrarse.
4. Ve a **Authentication → Users → Add user** y crea tu usuario (correo y contraseña).

## 2. Conectar la app
1. Ve a **Project Settings → API**.
2. Copia **Project URL** y **anon public key** dentro de `config.js`.

## 3. Publicar (sin GitHub)
1. Entra a app.netlify.com/drop.
2. Arrastra la carpeta completa (index.html, app.js, config.js).
3. Netlify te da una URL pública. Entra con el correo y contraseña del paso 1.

Para cambios: edita los archivos aquí, y yo te los vuelvo a enviar. Vuelve a arrastrar la carpeta a Netlify Drop.

## Notas
- La clave "anon" es pública por diseño. La seguridad la dan las políticas RLS de `schema.sql`, que impiden ver datos de otros usuarios.
- Los documentos se guardan en un bucket privado. Solo tú puedes abrirlos, con un enlace temporal de 5 minutos.
- El plan gratuito de Supabase pausa el proyecto tras días sin actividad. Se reactiva desde el panel.
- Valores por defecto: rendimiento 31 km/galón y galón a 15.000 COP. Cámbialos en el formulario de Indrive.
- La app arranca vacía. No se cargó ningún dato de tu PDF.
