# Dashboard Mercado Público

Dashboard para monitorear licitaciones de Mercado Público con alertas automáticas por palabras clave.

## Configuración

### 1. Variables de entorno

Copia `.env.example` a `.env` y completa los valores:

```bash
cp .env.example .env
```

| Variable | Descripción | Requerido |
|----------|-------------|-----------|
| `MERCADO_PUBLICO_TICKET` | Ticket/API key de Mercado Público | ✅ |
| `KEYWORDS` | Palabras clave separadas por coma | ✅ |
| `TELEGRAM_BOT_TOKEN` | Token del bot de Telegram | Opcional |
| `TELEGRAM_CHAT_ID` | ID del chat de Telegram | Opcional |
| `EMAIL_USER` | Email remitente (Gmail) | Opcional |
| `EMAIL_PASS` | App password de Gmail | Opcional |
| `EMAIL_TO` | Email destinatario | Opcional |

### 2. Instalación local

```bash
npm install
npm start
```

Abre http://localhost:3000

### 3. Deploy en Render

1. Sube el repo a GitHub
2. Conecta Render a tu repo
3. Render detectará `render.yaml` automáticamente
4. Configura las variables de entorno en el dashboard de Render

### 4. Configurar Telegram

1. Crea un bot con @BotFather en Telegram
2. Obtén el token
3. Envía un mensaje a tu bot
4. Obtén tu chat_id con: https://api.telegram.org/bot<TOKEN>/getUpdates

### 5. Configurar Email (Gmail)

1. Activa verificación en 2 pasos en tu cuenta Google
2. Genera un "App Password" en https://myaccount.google.com/apppasswords
3. Usa ese password en EMAIL_PASS

## Funcionalidades

- ✅ Dashboard web con lista de licitaciones
- ✅ Filtro por palabras clave
- ✅ Notificaciones automáticas a Telegram
- ✅ Notificaciones automáticas por email
- ✅ Revisión automática cada 15 minutos
- ✅ API REST para gestión de keywords
- ✅ Deploy en Render con un click
