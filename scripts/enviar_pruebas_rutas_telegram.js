const https = require('https');
const fs = require('fs');
const path = require('path');

// 1. Cargar TOKEN desde .env (nunca se imprime en consola ni logs)
function loadToken() {
  const possiblePaths = [
    path.resolve(__dirname, '..', '.env'),
    path.resolve(__dirname, '.env'),
    path.resolve(process.cwd(), '.env')
  ];

  for (const envPath of possiblePaths) {
    if (fs.existsSync(envPath)) {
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
          if (key === 'TELEGRAM_BOT_TOKEN' && val) return val;
        }
      }
    }
  }
  return process.env.TELEGRAM_BOT_TOKEN || '';
}

const TOKEN = loadToken();
if (!TOKEN) {
  console.error('ERROR: No se encontró TELEGRAM_BOT_TOKEN en .env');
  process.exit(1);
}

const CHAT_ID = 995644162;

function telegramRequest(method, payload) {
  return new Promise((resolve, reject) => {
    const data = JSON.stringify(payload);
    const options = {
      hostname: 'api.telegram.org',
      port: 443,
      path: `/bot${TOKEN}/${method}`,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(data)
      },
      timeout: 60000
    };
    const req = https.request(options, (res) => {
      let body = '';
      res.setEncoding('utf8');
      res.on('data', (chunk) => { body += chunk; });
      res.on('end', () => {
        try {
          const parsed = JSON.parse(body);
          if (parsed.ok) resolve(parsed.result);
          else reject(new Error(parsed.description || 'Error Telegram API'));
        } catch (e) {
          reject(e);
        }
      });
    });
    req.on('timeout', () => { req.destroy(); reject(new Error('Timeout de red')); });
    req.on('error', reject);
    req.write(data);
    req.end();
  });
}

function sendVideoMultipart(chatId, videoPath, caption, replyMarkup) {
  return new Promise((resolve, reject) => {
    if (!fs.existsSync(videoPath)) {
      return reject(new Error(`Archivo no encontrado: ${videoPath}`));
    }

    const boundary = '----WebKitFormBoundary' + Date.now().toString(16) + Math.random().toString(36).substring(2);
    const crlf = '\r\n';

    const fields = {
      chat_id: chatId,
      caption: caption,
      supports_streaming: 'true',
      parse_mode: 'Markdown'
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
      timeout: 300000 // 5 minutos de timeout
    };

    const req = https.request(options, (res) => {
      let body = '';
      res.setEncoding('utf8');
      res.on('data', (chunk) => { body += chunk; });
      res.on('end', () => {
        try {
          const parsed = JSON.parse(body);
          if (parsed.ok) resolve(parsed.result);
          else reject(new Error(parsed.description || 'Error enviando video'));
        } catch (e) {
          reject(new Error(`Respuesta inválida: ${body}`));
        }
      });
    });

    req.on('timeout', () => { req.destroy(); reject(new Error('Timeout de subida de video')); });
    req.on('error', reject);
    req.write(payload);
    req.end();
  });
}

async function main() {
  console.log('=== ENVIANDO PRUEBAS DE RUTAS POR TELEGRAM ===');
  console.log(`Destinatario Chat ID: ${CHAT_ID}`);

  // Limpiar mensajes anteriores si hubo intento parcial (61 a 65)
  const prevIds = [61, 62, 63, 64, 65];
  for (const mid of prevIds) {
    try {
      await telegramRequest('deleteMessage', { chat_id: CHAT_ID, message_id: mid });
      console.log(`Mensaje previo ${mid} eliminado para mantener orden estricto.`);
    } catch {
      // Si ya no existe o falló, continuar
    }
  }

  // 1. Mensaje de Introducción
  const introText = 'Pruebas de rutas listas para revisión: OpenMontage, CineCode, creativearchitect, Vibes y Flow';

  console.log('Enviando mensaje de introducción...');
  const introRes = await telegramRequest('sendMessage', {
    chat_id: CHAT_ID,
    text: `🎬 *${introText}*`,
    parse_mode: 'Markdown'
  });
  console.log(`Mensaje de introducción enviado. Message ID: ${introRes.message_id}`);

  // 2. Lista de videos en orden exacto
  const videos = [
    {
      id: 'OpenMontage',
      filename: 'video-openmontage.mp4',
      path: 'C:\\Users\\User\\Downloads\\pruebas-rutas\\video-openmontage.mp4',
      caption: '🎬 *Ruta 1: OpenMontage*\nArchivo: `video-openmontage.mp4`\n⏱️ 57.84 s · 7.02 MB\n🛣️ Open-source agentic pipeline + Piper TTS (es-MX neural)\n\n👇 Usa los botones para Aprobar o Rechazar:'
    },
    {
      id: 'CineCode',
      filename: 'video-cinecode.mp4',
      path: 'C:\\Users\\User\\Downloads\\pruebas-rutas\\video-cinecode.mp4',
      caption: '🎬 *Ruta 2: CineCode*\nArchivo: `video-cinecode.mp4`\n⏱️ 60.17 s · 3.44 MB\n🛣️ CineCode tipografía con voz clonada de Nestor (VoiceStudio)\n\n👇 Usa los botones para Aprobar o Rechazar:'
    },
    {
      id: 'creativearchitect',
      filename: 'video-creativearchitect.mp4',
      path: 'C:\\Users\\User\\Downloads\\pruebas-rutas\\video-creativearchitect.mp4',
      caption: '🎬 *Ruta 3: creativearchitect*\nArchivo: `video-creativearchitect.mp4`\n⏱️ 58.50 s · 17.96 MB\n🛣️ Composición visual dinámica con voz clonada de Nestor\n\n👇 Usa los botones para Aprobar o Rechazar:'
    },
    {
      id: 'Vibes',
      filename: 'video-vibes.mp4',
      path: 'C:\\Users\\User\\Downloads\\pruebas-rutas\\video-vibes.mp4',
      caption: '🎬 *Ruta 4: Vibes*\nArchivo: `video-vibes.mp4`\n⏱️ 58.50 s · 20.78 MB\n🛣️ Atmósfera y estilo visual Vibes sincronizado\n\n👇 Usa los botones para Aprobar o Rechazar:'
    },
    {
      id: 'Flow',
      filename: 'video-05-flow-short.mp4',
      path: 'C:\\Users\\User\\Documents\\REPOSITORIOSANTIGRAVITY\\pruebas-rutas\\flow\\video-05-flow-short.mp4',
      caption: '🎬 *Ruta 5: Flow (Short)*\nArchivo: `video-05-flow-short.mp4`\n⏱️ 60.16 s · 30.48 MB (1080×1920 @ 30 fps)\n🛣️ Short de Flow oficial descargado de muse.ai\n\n👇 Usa los botones para Aprobar o Rechazar:'
    }
  ];

  const sentMessages = [
    {
      step: 'Intro',
      name: 'Introducción',
      messageId: introRes.message_id,
      text: introText
    }
  ];

  for (const v of videos) {
    console.log(`\nEnviando ${v.id} (${v.filename})...`);
    const keyboard = {
      inline_keyboard: [
        [
          { text: '✅ Aprobar', callback_data: `aprobar:${v.filename}` },
          { text: '❌ Rechazar', callback_data: `rechazar:${v.filename}` }
        ]
      ]
    };

    try {
      const res = await sendVideoMultipart(CHAT_ID, v.path, v.caption, keyboard);
      console.log(`✅ ${v.id} enviado exitosamente. Message ID: ${res.message_id}`);
      sentMessages.push({
        step: v.id,
        filename: v.filename,
        messageId: res.message_id,
        status: 'ENVIADO_OK'
      });
    } catch (err) {
      console.error(`❌ Error enviando ${v.id}: ${err.message}`);
      sentMessages.push({
        step: v.id,
        filename: v.filename,
        error: err.message,
        status: 'ERROR'
      });
    }
  }

  console.log('\n=== REPORTE FINAL DE MENSAJES ENVIADOS ===');
  console.log(JSON.stringify(sentMessages, null, 2));
}

main().catch((err) => {
  console.error('Fatal error:', err.message);
  process.exit(1);
});
