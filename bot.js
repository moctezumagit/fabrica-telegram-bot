/**
 * Bot de Telegram - Fábrica de Videos Virales
 * Implementación con módulos nativos de Node.js (https, http, fs, path, url).
 * Sin dependencias externas ni npm install.
 */

const https = require('https');
const fs = require('fs');
const path = require('path');

// 1. Carga de variables de entorno desde .env local o process.env
function loadLocalEnv() {
  const envPath = path.resolve(__dirname, '.env');
  const envData = {};
  if (fs.existsSync(envPath)) {
    try {
      const content = fs.readFileSync(envPath, 'utf8');
      const lines = content.split(/\r?\n/);
      for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line || line.startsWith('#')) continue;
        const eqIdx = line.indexOf('=');
        if (eqIdx !== -1) {
          const key = line.slice(0, eqIdx).trim();
          let val = line.slice(eqIdx + 1).trim();
          if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
            val = val.slice(1, -1);
          }
          envData[key] = val;
        }
      }
    } catch {
      // Si ocurre un error leyendo .env se ignora y se recurre a process.env
    }
  }
  return envData;
}

const localEnv = loadLocalEnv();
const TOKEN = (process.env.TELEGRAM_BOT_TOKEN || localEnv.TELEGRAM_BOT_TOKEN || '').trim();

// Si no hay token, imprimir exactamente el mensaje requerido y salir limpiamente
if (!TOKEN) {
  console.log('Falta TELEGRAM_BOT_TOKEN en .env');
  process.exit(0);
}

// Rutas de trabajo
const RESUMEN_PATH = process.env.RESUMEN_LOTE_PATH || path.resolve(__dirname, '..', 'fabricavideosviralesia', 'LOTE-04', 'RESUMEN-LOTE.md');
const APROBACIONES_PATH = path.resolve(__dirname, 'APROBACIONES.md');

// 2. Cliente HTTPS nativo para la API de Telegram
function telegramRequest(method, payload = null) {
  return new Promise((resolve, reject) => {
    let settled = false;
    const safeResolve = (val) => {
      if (!settled) {
        settled = true;
        resolve(val);
      }
    };
    const safeReject = (err) => {
      if (!settled) {
        settled = true;
        reject(err);
      }
    };

    const data = payload ? JSON.stringify(payload) : null;
    const options = {
      hostname: 'api.telegram.org',
      port: 443,
      path: `/bot${TOKEN}/${method}`,
      method: payload ? 'POST' : 'GET',
      headers: {
        ...(payload ? {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(data)
        } : {})
      },
      timeout: 60000
    };

    const req = https.request(options, (res) => {
      let body = '';
      res.setEncoding('utf8');
      res.on('data', (chunk) => { body += chunk; });
      res.on('error', (err) => {
        safeReject(err);
      });
      res.on('end', () => {
        try {
          const parsed = JSON.parse(body);
          if (parsed.ok) {
            safeResolve(parsed.result);
          } else {
            safeReject(new Error(parsed.description || 'Error de Telegram API'));
          }
        } catch (e) {
          safeReject(new Error(`Respuesta inválida: ${body}`));
        }
      });
    });

    req.on('timeout', () => {
      req.destroy();
      safeReject(new Error('Timeout de red en Telegram request'));
    });

    req.on('error', (err) => {
      safeReject(err);
    });

    if (data) {
      req.write(data);
    }
    req.end();
  });
}

// 3. Envío de video con multipart/form-data nativo
function sendVideoMultipart(chatId, videoPath, caption = '', replyMarkup = null) {
  return new Promise((resolve, reject) => {
    let settled = false;
    const safeResolve = (val) => {
      if (!settled) {
        settled = true;
        resolve(val);
      }
    };
    const safeReject = (err) => {
      if (!settled) {
        settled = true;
        reject(err);
      }
    };

    if (!fs.existsSync(videoPath)) {
      return safeReject(new Error(`Archivo no encontrado: ${videoPath}`));
    }

    const boundary = '----WebKitFormBoundary' + Date.now().toString(16) + Math.random().toString(36).substring(2);
    const crlf = '\r\n';

    const fields = {
      chat_id: chatId,
      caption: caption,
      supports_streaming: 'true'
    };
    if (replyMarkup) {
      fields.reply_markup = JSON.stringify(replyMarkup);
    }

    const fieldBuffers = [];
    for (const [key, val] of Object.entries(fields)) {
      if (val === undefined || val === null) continue;
      fieldBuffers.push(Buffer.from(
        `--${boundary}${crlf}` +
        `Content-Disposition: form-data; name="${key}"${crlf}${crlf}` +
        `${val}${crlf}`
      ));
    }

    const filename = path.basename(videoPath);
    const fileHeader = Buffer.from(
      `--${boundary}${crlf}` +
      `Content-Disposition: form-data; name="video"; filename="${filename}"${crlf}` +
      `Content-Type: video/mp4${crlf}${crlf}`
    );
    const fileTail = Buffer.from(crlf + `--${boundary}--${crlf}`);

    const fileBuffer = fs.readFileSync(videoPath);
    const payload = Buffer.concat([...fieldBuffers, fileHeader, fileBuffer, fileTail]);

    const options = {
      hostname: 'api.telegram.org',
      port: 443,
      path: `/bot${TOKEN}/sendVideo`,
      method: 'POST',
      headers: {
        'Content-Type': `multipart/form-data; boundary=${boundary}`,
        'Content-Length': payload.length
      },
      timeout: 120000
    };

    const req = https.request(options, (res) => {
      let body = '';
      res.setEncoding('utf8');
      res.on('data', (chunk) => { body += chunk; });
      res.on('error', (err) => {
        safeReject(err);
      });
      res.on('end', () => {
        try {
          const parsed = JSON.parse(body);
          if (parsed.ok) {
            safeResolve(parsed.result);
          } else {
            safeReject(new Error(parsed.description || 'Error enviando video'));
          }
        } catch (e) {
          safeReject(new Error(`Respuesta inválida: ${body}`));
        }
      });
    });

    req.on('timeout', () => {
      req.destroy();
      safeReject(new Error('Timeout enviando video'));
    });

    req.on('error', (err) => {
      safeReject(err);
    });

    req.write(payload);
    req.end();
  });
}

// 4. Parseo de RESUMEN-LOTE.md
function parseResumenLote(customPath = null) {
  const targetPath = customPath || RESUMEN_PATH;
  if (!fs.existsSync(targetPath)) {
    return { exists: false, videos: [], rawText: '' };
  }

  const content = fs.readFileSync(targetPath, 'utf8');
  const baseDir = path.dirname(targetPath);
  const videos = [];

  // Buscar menciones de archivos .mp4 en tablas, listas o texto
  const lines = content.split(/\r?\n/);
  const mp4Regex = /([a-zA-Z0-9_\-/\\]+\.mp4)/gi;

  const foundFiles = new Set();
  for (const line of lines) {
    let match;
    while ((match = mp4Regex.exec(line)) !== null) {
      const relPath = match[1];
      if (!foundFiles.has(relPath)) {
        foundFiles.add(relPath);
        const resolvedPath = path.isAbsolute(relPath) ? relPath : path.resolve(baseDir, relPath);
        const baseName = path.basename(relPath);
        videos.push({
          id: baseName.replace(/\.mp4$/i, ''),
          name: baseName,
          path: resolvedPath,
          exists: fs.existsSync(resolvedPath)
        });
      }
    }
  }

  // Si no se encontraron menciones explícitas de archivos mp4 en el markdown, revisar si existen mp4 en la carpeta del lote o en videos/
  if (videos.length === 0 && fs.existsSync(baseDir)) {
    try {
      const candidates = [baseDir, path.join(baseDir, 'videos')];
      for (const cDir of candidates) {
        if (!fs.existsSync(cDir)) continue;
        const dirFiles = fs.readdirSync(cDir);
        for (const f of dirFiles) {
          if (f.toLowerCase().endsWith('.mp4') && !f.includes('-comprimido')) {
            const resolvedPath = path.resolve(cDir, f);
            videos.push({
              id: f.replace(/\.mp4$/i, ''),
              name: f,
              path: resolvedPath,
              exists: true
            });
          }
        }
        if (videos.length > 0) break;
      }
    } catch {
      // Fallback silencioso
    }
  }

  return {
    exists: true,
    videos,
    rawText: content
  };
}

// 5. Registro de decisiones en APROBACIONES.md
function registrarDecision(videoName, decision, user, chatId) {
  const now = new Date();
  const fechaHora = now.toISOString().replace('T', ' ').substring(0, 19);
  const safeUser = user ? `@${user}` : 'Desconocido';
  const fila = `| ${fechaHora} | ${videoName} | ${decision} | ${safeUser} | ${chatId} |\n`;

  try {
    if (!fs.existsSync(APROBACIONES_PATH)) {
      const header = `# Registro de Aprobaciones - Fábrica de Videos Virales\n\n| Fecha y Hora | Video / Archivo | Decisión | Usuario | Chat ID |\n|---|---|---|---|---|\n`;
      fs.writeFileSync(APROBACIONES_PATH, header, 'utf8');
    }
    fs.appendFileSync(APROBACIONES_PATH, fila, 'utf8');
    return true;
  } catch (err) {
    console.error('Error registrando decisión en APROBACIONES.md:', err.message);
    return false;
  }
}

// 6. Manejo de Comandos
async function handleCommand(chatId, text, user) {
  const cmd = text.trim().split(/\s+/)[0].toLowerCase();

  if (cmd === '/start') {
    const welcome =
      `🤖 *Bot de la Fábrica de Videos Virales*\n\n` +
      `Bienvenido al sistema de revisión y control de producción.\n\n` +
      `📋 *Comandos:*\n` +
      `• /estado - Muestra el estado del lote y qué videos están listos para revisión.\n` +
      `• /lote - Envía los 5 videos de la Tanda 4 (Lote 04) con botones para Aprobar o Rechazar.\n` +
      `• /lote3 - Envía los 5 videos de la Tanda 3 (Lote 03) con botones para Aprobar o Rechazar.\n` +
      `• /cinetico - Envía los 2 videos de prueba de tipografía cinética con botones Aprobar/Rechazar.\n` +
      `• /tracker - Abre el tracker de la meta de videos de la fábrica (alias: /progreso).`;
    await telegramRequest('sendMessage', {
      chat_id: chatId,
      text: welcome,
      parse_mode: 'Markdown'
    });
    return;
  }

  if (cmd === '/estado') {
    const resumen = parseResumenLote();
    if (!resumen.exists) {
      await telegramRequest('sendMessage', {
        chat_id: chatId,
        text: 'ℹ️ Todavía no hay resumen disponible para este lote (el archivo `LOTE-04/RESUMEN-LOTE.md` aún no existe).',
        parse_mode: 'Markdown'
      });
      return;
    }

    let msg = `📊 *Estado del Lote 04*\n\n`;
    if (resumen.videos.length > 0) {
      msg += `*Videos listos para revisión (${resumen.videos.length}):*\n`;
      resumen.videos.forEach((v, idx) => {
        const estadoArchivo = v.exists ? '✅ Archivo disponible' : '⚠️ Archivo no encontrado en disco';
        msg += `${idx + 1}. *${v.name}* - ${estadoArchivo}\n`;
      });
      msg += `\nUsa /lote para recibirlos y evaluarlos interactiva mente.`;
    } else {
      msg += `Se encontró el archivo de resumen pero no lista archivos de video MP4 todavía.\n\n`;
      const snippet = resumen.rawText.substring(0, 400);
      msg += `_Extracto del resumen:_\n${snippet}...`;
    }

    await telegramRequest('sendMessage', {
      chat_id: chatId,
      text: msg,
      parse_mode: 'Markdown'
    });
    return;
  }

  if (cmd === '/lote' || cmd === '/lote4') {
    const resumen = parseResumenLote();
    if (!resumen.exists) {
      await telegramRequest('sendMessage', {
        chat_id: chatId,
        text: 'ℹ️ Todavía no hay resumen del lote ni videos listos para revisión.',
        parse_mode: 'Markdown'
      });
      return;
    }

    if (resumen.videos.length === 0) {
      await telegramRequest('sendMessage', {
        chat_id: chatId,
        text: 'ℹ️ No se detectaron videos listos para revisión en el resumen actual.',
        parse_mode: 'Markdown'
      });
      return;
    }

    await telegramRequest('sendMessage', {
      chat_id: chatId,
      text: `📦 *Enviando ${resumen.videos.length} video(s) de la Tanda 4 (Lote 04) para revisión...*`,
      parse_mode: 'Markdown'
    });

    for (const v of resumen.videos) {
      const keyboard = {
        inline_keyboard: [
          [
            { text: '✅ Aprobar', callback_data: `aprobar:${v.name}` },
            { text: '❌ Rechazar', callback_data: `rechazar:${v.name}` }
          ]
        ]
      };

      if (v.exists) {
        try {
          await sendVideoMultipart(chatId, v.path, `🎬 Video: *${v.name}*`, keyboard);
        } catch (err) {
          // Si falla el envío de video multipart, notificar al usuario
          await telegramRequest('sendMessage', {
            chat_id: chatId,
            text: `🎬 Video: *${v.name}*\n⚠️ Error enviando archivo: ${err.message}`,
            reply_markup: keyboard,
            parse_mode: 'Markdown'
          });
        }
      } else {
        await telegramRequest('sendMessage', {
          chat_id: chatId,
          text: `🎬 Video: *${v.name}*\n⚠️ Archivo no encontrado en: \`${v.path}\``,
          reply_markup: keyboard,
          parse_mode: 'Markdown'
        });
      }
    }
    return;
  }

  if (cmd === '/lote3') {
    const resumenLote3 = path.resolve(__dirname, '..', 'fabricavideosviralesia', 'LOTE-03', 'RESUMEN-LOTE.md');
    const resumen = parseResumenLote(resumenLote3);
    if (!resumen.exists) {
      await telegramRequest('sendMessage', {
        chat_id: chatId,
        text: 'ℹ️ Todavía no hay resumen del Lote 03 ni videos listos para revisión.',
        parse_mode: 'Markdown'
      });
      return;
    }

    if (resumen.videos.length === 0) {
      await telegramRequest('sendMessage', {
        chat_id: chatId,
        text: 'ℹ️ No se detectaron videos listos para revisión en el resumen del Lote 03.',
        parse_mode: 'Markdown'
      });
      return;
    }

    await telegramRequest('sendMessage', {
      chat_id: chatId,
      text: `📦 *Enviando ${resumen.videos.length} video(s) de la Tanda 3 (Lote 03) para revisión...*`,
      parse_mode: 'Markdown'
    });

    for (const v of resumen.videos) {
      let sendPath = v.path;
      const compressedCandidate = v.path.replace(/\.mp4$/i, '-comprimido.mp4');
      if (fs.existsSync(compressedCandidate)) {
        sendPath = compressedCandidate;
      }

      const keyboard = {
        inline_keyboard: [
          [
            { text: '✅ Aprobar', callback_data: `aprobar:${v.name}` },
            { text: '❌ Rechazar', callback_data: `rechazar:${v.name}` }
          ]
        ]
      };

      if (fs.existsSync(sendPath)) {
        try {
          await sendVideoMultipart(chatId, sendPath, `🎬 Video: *${v.name}*`, keyboard);
        } catch (err) {
          await telegramRequest('sendMessage', {
            chat_id: chatId,
            text: `🎬 Video: *${v.name}*\n⚠️ Error enviando archivo: ${err.message}`,
            reply_markup: keyboard,
            parse_mode: 'Markdown'
          });
        }
      } else {
        await telegramRequest('sendMessage', {
          chat_id: chatId,
          text: `🎬 Video: *${v.name}*\n⚠️ Archivo no encontrado en: \`${v.path}\``,
          reply_markup: keyboard,
          parse_mode: 'Markdown'
        });
      }
    }
    return;
  }

  if (cmd === '/cinetico' || cmd === '/cineticos') {
    const kineticVideos = [
      {
        name: 'video-05-cinetico-final.mp4',
        path: 'C:\\Users\\User\\Documents\\REPOSITORIOSANTIGRAVITY\\hyperframes-prueba\\video-05-cinetico-final.mp4',
        desc: '60.16 s — con escena "Comenta AMEN"'
      },
      {
        name: 'video-05-cinetico-sin-comenta-amen-final.mp4',
        path: 'C:\\Users\\User\\Documents\\REPOSITORIOSANTIGRAVITY\\hyperframes-prueba\\video-05-cinetico-sin-comenta-amen-final.mp4',
        desc: '50.46 s — versión limpia'
      }
    ];

    await telegramRequest('sendMessage', {
      chat_id: chatId,
      text: `🎬 *Enviando los 2 videos de la prueba de tipografía cinética para revisión...*`,
      parse_mode: 'Markdown'
    });

    for (const v of kineticVideos) {
      const keyboard = {
        inline_keyboard: [
          [
            { text: '✅ Aprobar', callback_data: `aprobar:${v.name}` },
            { text: '❌ Rechazar', callback_data: `rechazar:${v.name}` }
          ]
        ]
      };

      if (fs.existsSync(v.path)) {
        try {
          await sendVideoMultipart(chatId, v.path, `✨ *Tipografía Cinética*\n🎬 *${v.name}*\n⏱️ ${v.desc}`, keyboard);
        } catch (err) {
          await telegramRequest('sendMessage', {
            chat_id: chatId,
            text: `🎬 Video: *${v.name}*\n⚠️ Error enviando archivo: ${err.message}`,
            reply_markup: keyboard,
            parse_mode: 'Markdown'
          });
        }
      } else {
        await telegramRequest('sendMessage', {
          chat_id: chatId,
          text: `🎬 Video: *${v.name}*\n⚠️ Archivo no encontrado en: \`${v.path}\``,
          reply_markup: keyboard,
          parse_mode: 'Markdown'
        });
      }
    }
    return;
  }

  if (cmd === '/tracker' || cmd === '/progreso') {
    const trackerUrl = 'https://muse.ai/s/tracker-ypp-fabrica-de-videos-virales-xuz6xlxkxa3xdxzv4/m5lO3dCjxo2M-DVPQmKJHeAYRToyz02abeZ5ma7EFP8';
    const msg =
      `🎯 *Tracker de Metas - Fábrica de Videos Virales*\n\n` +
      `Accede al panel de seguimiento del avance del lote y monetización:\n` +
      `${trackerUrl}`;
    await telegramRequest('sendMessage', {
      chat_id: chatId,
      text: msg,
      parse_mode: 'Markdown',
      reply_markup: {
        inline_keyboard: [
          [
            { text: '📊 Abrir Tracker', url: trackerUrl }
          ]
        ]
      }
    });
    return;
  }
}

// 7. Manejo de Callback Queries (Botones Aprobar / Rechazar)
async function handleCallbackQuery(cbQuery) {
  const data = cbQuery.data || '';
  const chatId = cbQuery.message ? cbQuery.message.chat.id : null;
  const username = (cbQuery.from && (cbQuery.from.username || cbQuery.from.first_name)) || 'Usuario';

  let accion = '';
  let videoName = '';

  if (data.startsWith('aprobar:')) {
    accion = 'APROBADO';
    videoName = data.slice('aprobar:'.length);
  } else if (data.startsWith('rechazar:')) {
    accion = 'RECHAZADO';
    videoName = data.slice('rechazar:'.length);
  }

  if (accion) {
    registrarDecision(videoName, accion, username, chatId);

    // Responder al callback query para cerrar el spinner en Telegram
    try {
      await telegramRequest('answerCallbackQuery', {
        callback_query_id: cbQuery.id,
        text: `Registrado: ${videoName} -> ${accion}`
      });
    } catch {
      // Ignorar si expira
    }

    // Notificar en el chat la confirmación
    if (chatId) {
      const icono = accion === 'APROBADO' ? '✅' : '❌';
      const nowStr = new Date().toISOString().replace('T', ' ').substring(0, 19);
      await telegramRequest('sendMessage', {
        chat_id: chatId,
        text: `${icono} *Decisión Registrada*\n\n• *Video:* ${videoName}\n• *Decisión:* ${accion}\n• *Usuario:* @${username}\n• *Fecha:* ${nowStr}`,
        parse_mode: 'Markdown'
      });
    }
  }
}

// 8. Long Polling
let offset = 0;
let running = true;

async function startPolling() {
  console.log('🤖 Bot de la Fábrica de Videos Virales iniciado correctamente.');
  console.log('📡 Escuchando actualizaciones mediante long polling...');

  while (running) {
    try {
      const updates = await telegramRequest('getUpdates', {
        offset: offset,
        timeout: 25
      });

      if (Array.isArray(updates)) {
        for (const update of updates) {
          offset = update.update_id + 1;

          if (update.message && update.message.text) {
            const chatId = update.message.chat.id;
            const text = update.message.text;
            const user = update.message.from ? (update.message.from.username || update.message.from.first_name) : '';
            await handleCommand(chatId, text, user);
          } else if (update.callback_query) {
            await handleCallbackQuery(update.callback_query);
          }
        }
      }
    } catch (err) {
      console.error('⚠️ Error en ciclo de polling:', err.message);
      const isConflict = err.message && err.message.includes('Conflict');
      const waitMs = isConflict ? 15000 : 3000;
      if (isConflict) {
        console.warn('⚠️ Se detectó otra instancia ejecutando getUpdates. Esperando 15s antes de reintentar...');
      }
      // Esperar antes de reintentar ante fallos de conexión
      if (running) {
        await new Promise((res) => setTimeout(res, waitMs));
      }
    }
  }
}

// Prevención de caídas por errores no controlados o desconexiones de red
process.on('uncaughtException', (err) => {
  console.error('⚠️ Excepción no capturada:', err.message);
});

process.on('unhandledRejection', (reason) => {
  console.error('⚠️ Promesa no manejada:', reason && reason.message ? reason.message : reason);
});

// Cierre ordenado
process.on('SIGINT', () => {
  running = false;
  console.log('\nDeteniendo el bot...');
  process.exit(0);
});

process.on('SIGTERM', () => {
  running = false;
  console.log('\nDeteniendo el bot...');
  process.exit(0);
});

// Heartbeat para mantener activo el bucle de eventos ante desconexiones de red
setInterval(() => {}, 60000);

async function runBot() {
  while (running) {
    try {
      await startPolling();
    } catch (err) {
      console.error('⚠️ Error crítico en startPolling, reiniciando en 5s:', err.message);
      await new Promise((res) => setTimeout(res, 5000));
    }
  }
}

runBot();
