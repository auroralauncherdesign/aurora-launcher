# Aurora Launcher

Panel personalizable para el teléfono: reloj, agenda con temporizador, dock de
apps editable, cajón de aplicaciones estilo Niagara y reproductor con esfera
animada. Funciona como PWA (se instala como ícono en la pantalla de inicio).

## Estructura del proyecto

```
aurora-launcher/
├── index.html            ← la app (estructura)
├── style.css              ← todos los estilos
├── script.js               ← toda la lógica
├── manifest.json          ← metadata de la PWA (nombre, íconos, colores)
├── service-worker.js      ← cache offline + instalabilidad real
└── icons/
    ├── icon-192.png
    ├── icon-512.png
    ├── icon-maskable-192.png
    ├── icon-maskable-512.png
    └── apple-touch-icon.png
```

Todos los archivos van **sueltos en la misma carpeta**, tal cual están acá.
No hace falta tocar nada de las rutas si respetás esta estructura.

## Publicarlo en GitHub Pages (para tener una URL real)

Esto es lo que la convierte de "un archivo en mi celular" a "una app con
dirección propia en internet" — necesario para que el service worker funcione
de verdad y para más adelante poder cargarla dentro de una app nativa.

1. **Crear el repositorio**
   - Entrá a [github.com](https://github.com) → botón verde **New**.
   - Nombre: `aurora-launcher` (o el que quieras).
   - Dejalo **Public** (Pages gratis solo funciona en repos públicos, salvo
     que tengas plan pago).
   - No marques "Add a README" si vas a subir estos archivos con uno incluido.

2. **Subir los archivos**
   - Opción fácil (sin instalar nada): en la página del repo vacío, click en
     **"uploading an existing file"**, arrastrá los 5 archivos + la carpeta
     `icons/` completa, y confirmá el commit.
   - Opción con Git (si lo tenés instalado):
     ```bash
     git init
     git add .
     git commit -m "Aurora Launcher"
     git branch -M main
     git remote add origin https://github.com/TU-USUARIO/aurora-launcher.git
     git push -u origin main
     ```

3. **Activar GitHub Pages**
   - En el repo: **Settings → Pages** (menú de la izquierda).
   - En "Build and deployment" → Source: **Deploy from a branch**.
   - Branch: **main**, carpeta **/ (root)** → **Save**.
   - Esperá 1-2 minutos. GitHub te va a mostrar la URL arriba, algo como:
     `https://tu-usuario.github.io/aurora-launcher/`

4. **Instalarla desde esa URL**
   - Abrí esa URL en el navegador del celular (Chrome en Android, Safari en
     iPhone).
   - Menú del navegador → **"Agregar a pantalla de inicio"** / **"Instalar
     app"**.
   - Ahora sí: ícono propio, abre a pantalla completa, funciona sin internet
     gracias al service worker.

## Qué significa "funcionar al 100% como app"

Con los pasos de arriba tenés una **PWA real**: ícono, pantalla completa,
caché offline. Es distinto de reemplazar el launcher del sistema operativo,
que ninguna tecnología web puede hacer — ese permiso solo lo puede pedir una
app nativa instalada. Si más adelante querés ese salto, el camino es envolver
esta misma carpeta dentro de una app Android (Kotlin + WebView) que declare
`category.HOME` en su manifiesto — ahí sí Android la ofrece como opción de
pantalla de inicio. Es otro proyecto (Android Studio), pero reutilizaría este
código casi entero adentro de esa WebView.

## Personalización

Todo se edita desde la propia app: mantené presionado el fondo de cualquier
pantalla para abrir **Personalizar** (fondo, color de acento, tipografía,
estilo y posición del reloj, apps ancladas, estilo del reproductor). Los
cambios viven en memoria durante la sesión — al recargar la página vuelven a
los valores por defecto.
