
# Web App Alimentación Bebé V4 - Frontend separado + Backend Apps Script API

Esta versión ya tiene la arquitectura que pediste:

- `index.html`: interfaz móvil.
- `app.js`: JavaScript separado.
- `Code.gs`: backend de Google Apps Script conectado a Google Sheet.
- `README.md`: guía.

---

# 1. Google Sheet

Crea un Google Sheet llamado, por ejemplo:

`Alimentacion Bebe`

Copia el ID desde la URL:

```text
https://docs.google.com/spreadsheets/d/ESTE_ES_EL_ID/edit
```

---

# 2. Backend Apps Script

Ve a:

```text
https://script.google.com
```

Crea un proyecto nuevo.

Pega el contenido de:

```text
Code.gs
```

Busca esta línea:

```javascript
const SPREADSHEET_ID = 'PEGA_AQUI_EL_ID_DE_TU_GOOGLE_SHEET';
```

Reemplázala por tu ID real:

```javascript
const SPREADSHEET_ID = '1ABCDEF1234567890XYZ';
```

Ejecuta:

```javascript
setupBabyApp
```

Acepta permisos.

Luego:

```text
Implementar → Nueva implementación → Aplicación web
```

Configura:

- Ejecutar como: `Tú`
- Quién tiene acceso: `Cualquiera con el enlace`

Copia la URL que termina en:

```text
/exec
```

Ejemplo:

```text
https://script.google.com/macros/s/AKfycbxxxxxxx/exec
```

---

# 3. Frontend

Abre `app.js`.

Busca:

```javascript
const GOOGLE_SCRIPT_URL = 'PEGA_AQUI_LA_URL_DE_TU_IMPLEMENTACION_DE_APPS_SCRIPT';
```

Pega la URL de tu implementación:

```javascript
const GOOGLE_SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbxxxxxxx/exec';
```

Luego puedes abrir `index.html` o subirlo a:

- GitHub Pages
- Netlify
- Vercel
- Firebase Hosting
- Hosting propio

---

# 4. Flujo de conexión

La conexión queda así:

```text
index.html
   ↓ carga
app.js
   ↓ usa GOOGLE_SCRIPT_URL
Apps Script Web App
   ↓ usa SPREADSHEET_ID
Google Sheet
```

---

# 5. Importante

La URL de Apps Script no es una contraseña real. Es un endpoint público si eliges “Cualquiera con el enlace”.

Para una app familiar está bien, pero si quieres mayor seguridad se puede agregar un `APP_TOKEN`.

Ejemplo futuro:

```javascript
const APP_TOKEN = 'clave-secreta-familiar';
```

Y el backend validaría que cada petición lleve ese token.

---

# 6. Prueba rápida

Luego de publicar Apps Script, abre esta URL en el navegador:

```text
TU_URL_DE_APPS_SCRIPT?action=config
```

Si todo está bien verás JSON parecido a:

```json
{
  "ok": true,
  "config": {},
  "baby": {},
  "spreadsheetUrl": "..."
}
```

---

# 7. Nota sobre CORS

Google Apps Script normalmente funciona bien si el frontend está publicado en un hosting web.

Si abres el archivo localmente como `file:///`, algunos navegadores pueden bloquear peticiones.
Recomendado: subir `index.html` y `app.js` a GitHub Pages, Netlify o Vercel.


---

# Corrección V5: Invalid time value

Esta versión corrige el error:

```text
Invalid time value
```

La causa era que algunas fechas podían llegar al frontend como:

- `yyyy-MM-dd`
- ISO completo
- vacío
- formato interpretado por Google Apps Script

Ahora `app.js` usa `parseSafeDate()` para evitar que la app se rompa al pintar calendario, registros o gráficos.


---

# Corrección V6: el registro se guarda pero no se muestra

Esta versión corrige dos problemas comunes:

1. **Google Sheet cambia el formato de fecha/hora**
   - Ahora el backend normaliza la fecha a `yyyy-MM-dd`.
   - También normaliza la hora a `HH:mm`.

2. **Apps Script guarda el dato, pero el navegador no lee la respuesta**
   - `app.js` ahora tiene fallback `no-cors`.
   - Si el registro se guardó pero la respuesta fue bloqueada, la app igual recarga los datos.

## Qué debes reemplazar

Reemplaza estos archivos:

- `Code.gs`
- `app.js`

Luego en Apps Script debes hacer:

1. Guardar.
2. Implementar → Administrar implementaciones.
3. Editar implementación.
4. Nueva versión.
5. Implementar.

Si no haces nueva versión, seguirás usando el código anterior.


---

# Mejora V7: cargando y sincronización visual

Se agregó:

- Barra de sincronización debajo del encabezado.
- Indicador flotante con spinner.
- Mensaje “Guardando registro...” al registrar.
- Botón bloqueado mientras guarda.
- Recarga automática después de guardar, editar o eliminar.
- Actualización de calendario, día seleccionado y gráfico.
- Verificación adicional 1.2 segundos después de guardar para mantener la app en línea.

## Archivos que debes reemplazar

- `index.html`
- `app.js`

Luego publica/sube nuevamente tu frontend.
Si usas Apps Script solo como backend, no es obligatorio cambiar `Code.gs` para esta mejora.


---

# V8 Profesional

Mejoras incluidas:

- Gráfico responsive real: se adapta al ancho y alto del contenedor.
- Redibujo automático del gráfico cuando cambia el tamaño de pantalla.
- Estado de conexión: en línea / sin conexión.
- Botón de sincronización manual.
- Autosincronización cada 60 segundos.
- Actualización de última sincronización.
- Panel de lectura rápida con tendencia.
- Gráfico con área, línea suavizada visual y puntos.
- Mensajes de carga más consistentes.
- Mejor UX para controles y seguimiento.

## Archivos que debes reemplazar

- `index.html`
- `app.js`

Si ya tienes `Code.gs` V6 funcionando, puedes conservarlo.
