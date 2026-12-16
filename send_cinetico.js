const https = require('https');
const fs = require('fs');
const path = require('path');

// Cargar .env sin imprimir ni exponer tokens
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
    } catch {}
  }
  return envData;
}

const localEnv = loadLocalEnv();
const TOKEN = (process.env.TELEGRAM_BOT_TOKEN || localEnv.TELEGRAM_BOT_TOKEN || '').trim();

if (!TOKEN) {
  console.error('Falta TELEGRAM_BOT_TOKEN en .env');
  process.exit(1);
}

const OWNER_CHAT_ID = 995644162;

function sendVideoMultipart(chatId, videoPath, caption = '', replyMarkup = null) {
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
      timeout: 180000
    };

    const req = https.request(options, (res) => {
      let body = '';
      res.setEncoding('utf8');
      res.on('data', (chunk) => { body += chunk; });
      res.on('end', () => {
        try {
          const parsed = JSON.parse(body);
          if (parsed.ok) {
            resolve(parsed.result);
          } else {
            reject(new Error(parsed.description || 'Error enviando video'));
          }
        } catch (e) {
          reject(new Error(`Respuesta inválida: ${body}`));
        }
      });
    });

    req.on('timeout', () => {
      req.destroy();
      reject(new Error('Timeout enviando video'));
    });

    req.on('error', (err) => {
      reject(err);
    });

    req.write(payload);
    req.end();
  });
}

function sendMessage(chatId, text) {
  return new Promise((resolve, reject) => {
    const payload = JSON.stringify({
      chat_id: chatId,
      text: text,
      parse_mode: 'Markdown'
    });
    const options = {
      hostname: 'api.telegram.org',
      port: 443,
      path: `/bot${TOKEN}/sendMessage`,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(payload)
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
          else reject(new Error(parsed.description));
        } catch (e) {
          reject(e);
        }
      });
    });
    req.on('error', reject);
    req.write(payload);
    req.end();
  });
}

async function main() {
  const videos = [
    {
      name: 'video-05-cinetico-final.mp4',
      path: 'C:\\Users\\User\\Documents\\REPOSITORIOSANTIGRAVITY\\hyperframes-prueba\\video-05-cinetico-final.mp4',
      caption: '✨ *Prueba Tipografía Cinética (Versión Completa)*\n🎬 *video-05-cinetico-final.mp4*\n⏱️ 60.16 s — incluye escena final "Comenta AMEN"'
    },
    {
      name: 'video-05-cinetico-sin-comenta-amen-final.mp4',
      path: 'C:\\Users\\User\\Documents\\REPOSITORIOSANTIGRAVITY\\hyperframes-prueba\\video-05-cinetico-sin-comenta-amen-final.mp4',
      caption: '✨ *Prueba Tipografía Cinética (Versión Limpia)*\n🎬 *video-05-cinetico-sin-comenta-amen-final.mp4*\n⏱️ 50.46 s — versión limpia sin escena "Comenta AMEN"'
    }
  ];

  console.log(`Enviando notificación introductoria a chat ${OWNER_CHAT_ID}...`);
  await sendMessage(OWNER_CHAT_ID, `🧪 *Prueba de Tipografía Cinética (Hyperframes)*\n\nA continuación te comparto 2 variantes del *Video 05* para tu revisión y decisión:\n\n1. Versión completa (60.16 s, con llamada a la acción "Comenta AMEN")\n2. Versión limpia (50.46 s, sin la escena final)\n\nPuedes Aprobar o Rechazar cada una usando los botones interactivos abajo.`);

  for (const v of videos) {
    console.log(`Enviando ${v.name}...`);
    const keyboard = {
      inline_keyboard: [
        [
          { text: '✅ Aprobar', callback_data: `aprobar:${v.name}` },
          { text: '❌ Rechazar', callback_data: `rechazar:${v.name}` }
        ]
      ]
    };

    const res = await sendVideoMultipart(OWNER_CHAT_ID, v.path, v.caption, keyboard);
    console.log(`✅ ${v.name} enviado exitosamente. Message ID: ${res.message_id}`);
  }

  console.log('Todos los videos fueron enviados al dueño.');
}

main().catch(err => {
  console.error('Error en el envío:', err.message);
  process.exit(1);
});
