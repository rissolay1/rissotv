# RissoTv

App para TV LG (webOS) que lee cuentas Xtream y listas M3U propias. El contenido para adultos esta bloqueado siempre.

- `app/`: archivos que la TV descarga sola al abrir la app. Para publicar una actualizacion se reemplazan estos archivos y se sube el numero de `app/version.json`.
- `instalador/`: el .ipk para instalar por primera vez con webOS Dev Manager.

Este repositorio no contiene cuentas ni contrasenas: esos datos solo se guardan en la TV.

## Publicar una version nueva
- En `app/version.json`, `version` se queda en **0.9.11** (lo lee el arranque instalado y no debe cambiar, asi no instala solo).
- La version nueva va en `latest` y su descripcion en `notas`. Al abrir la app aparece el aviso "Hay una actualizacion disponible" (Instalar ahora / Mas tarde).
