# Bot de Telegram - Fábrica de Videos Virales

Bot de Telegram desarrollado en Node.js usando **exclusivamente módulos nativos** (sin dependencias externas ni `npm install`), diseñado para la supervisión, revisión y aprobación humana de los videos generados por la fábrica de videos virales.

---

## 🚀 Funcionalidades

1. **Revisión de Estado (`/estado`)**:
   - Lee el estado actual del lote desde `LOTE-02/RESUMEN-LOTE.md` (o la ruta configurada).
   - Informa si aún no hay resumen generado o detalla los videos listos.
2. **Entrega de Lote y Aprobación (`/lote`)**:
   - Lista los videos disponibles para revisión.
   - Envía los archivos MP4 directamente a través de Telegram (`sendVideo` usando `multipart/form-data` nativo).
   - Adjunta botones interactivos en línea (**Aprobar** / **Rechazar**) para cada video.
3. **Registro de Decisiones**:
   - Al pulsar un botón, la decisión (Aprobado / Rechazado), la fecha/hora y el usuario se registran de forma persistente en [APROBACIONES.md](file:///c:/Users/User/Documents/REPOSITORIOSANTIGRAVITY/fabrica-telegram-bot/APROBACIONES.md).
   - Responde inmediatamente al usuario confirmando el registro.
4. **Seguridad y Aislamiento**:
   - No publica en redes sociales ni sube contenido a servicios externos.
   - Solo lectura sobre el directorio de la fábrica (`fabricavideosviralesia`), sin modificar sus archivos.

---

## 🛠️ Requisitos

- Node.js (v18 o superior recomendado, compatible con cualquier versión moderna).
- Sin dependencias de terceros (`package.json` no requiere `npm install`).

---

## ⚙️ Configuración y Arranque

1. **Configurar el Token de Telegram**:
   Copia el archivo de plantilla `.env.example` a `.env`:
   ```bash
   cp .env.example .env
   ```
   Edita `.env` y agrega tu token obtenido de [@BotFather](https://t.me/BotFather):
   ```env
   TELEGRAM_BOT_TOKEN=1234567890:ABCdefGhIJKlmNoPQRsTUVwxyZ
   ```

2. **Iniciar el Bot**:
   Ejecuta directamente con Node:
   ```bash
   node bot.js
   ```
   O usando el script de npm:
   ```bash
   npm start
   ```

3. **Comportamiento sin Token**:
   Si el token no está configurado en `.env` ni en la variable de entorno `TELEGRAM_BOT_TOKEN`, el bot imprimirá:
   ```text
   Falta TELEGRAM_BOT_TOKEN en .env
   ```
   y terminará la ejecución de forma limpia e inmediata.

---

## 🤖 Comandos Disponibles en Telegram

- `/start` - Presentación del bot y resumen de comandos.
- `/estado` - Consulta el resumen actual del lote en producción.
- `/lote` - Envía los videos generados para su revisión con botones de aprobación.
