require('dotenv').config();
const { Telegraf, Markup } = require('telegraf');
const express = require('express');
const cors = require('cors');
const http = require('http');

// --- ПРОВЕРКА ОКРУЖЕНИЯ ---
if (!process.env.BOT_TOKEN) {
  console.error('КРИТИЧЕСКАЯ ОШИБКА: BOT_TOKEN не определен!');
  process.exit(1);
}

const BOT_TOKEN = process.env.BOT_TOKEN;
const PORT = process.env.PORT || 3000;
const WEB_APP_URL = process.env.WEB_APP_URL || '';

// Имитация базы данных с защитой от undefined
const db = {
  users: new Map(),
};

const bot = new Telegraf(BOT_TOKEN);
const app = express();

app.use(cors());
app.use(express.json());
app.use(express.static('public'));

// --- ЛОГИКА БОТА ---

bot.start(async (ctx) => {
  try {
    const userId = ctx.from.id;
    if (!db.users.has(userId)) {
      db.users.set(userId, {
        balance: 0,
        energy: 100,
        maxEnergy: 100,
        multiTap: 1,
        oilRigs: 0,
        lastSync: Date.now()
      });
    }

    await ctx.replyWithMarkdown(
      `👋 *Добро пожаловать в CoinFarm, ${ctx.from.first_name}!*\n\nСтань нефтяным магнатом: добывай ресурсы, строй вышки и развивай империю.\n\nНажми кнопку ниже, чтобы войти в игру:`,
      Markup.keyboard([
        [Markup.button.webApp('🚀 Запустить нефтедобычу', WEB_APP_URL)]
      ]).resize()
    );
  } catch (err) {
    console.error('Ошибка в обработчике start:', err);
  }
});

// --- API ЭНДПОИНТЫ ---

// Получение данных игрока
app.get('/api/user/:id', (req, res) => {
  try {
    const id = parseInt(req.params.id);
    const user = db.users.get(id);
    if (!user) return res.status(404).json({ error: 'User not found' });
    res.json(user);
  } catch (err) {
    res.status(500).json({ error: 'Internal Server Error' });
  }
});

// Синхронизация прогресса (в продакшене добавить проверку hash от Telegram)
app.post('/api/sync', (req, res) => {
  try {
    const { userId, balance, energy, multiTap, oilRigs } = req.body;
    if (!userId) return res.status(400).json({ error: 'Missing userId' });

    const existingUser = db.users.get(parseInt(userId)) || {};
    
    // Базовая защита: проверяем, чтобы значения были числами и не отрицательными
    const updatedUser = {
      ...existingUser,
      balance: Math.max(0, balance || 0),
      energy: Math.max(0, energy || 0),
      multiTap: Math.max(1, multiTap || 1),
      oilRigs: Math.max(0, oilRigs || 0),
      lastSync: Date.now()
    };

    db.users.set(parseInt(userId), updatedUser);
    res.json({ success: true, user: updatedUser });
  } catch (err) {
    console.error('Ошибка API sync:', err);
    res.status(500).json({ error: 'Sync failed' });
  }
});

// Health-check для Render/Koyeb
app.get('/health', (req, res) => res.status(200).send('OK'));
app.get('/', (req, res) => res.send('Bot Server is Active'));

// --- ОБРАБОТКА ОШИБОК ---
bot.catch((err, ctx) => {
  console.error(`Ошибка Telegram API (${ctx.updateType}):`, err);
});

process.on('unhandledRejection', (reason, promise) => {
  console.error('Необработанный Promise Rejection:', reason);
});

// --- ЗАПУСК ---
const server = http.createServer(app);

async function bootstrap() {
  try {
    server.listen(PORT, () => {
      console.log(`HTTP сервер запущен на порту ${PORT}`);
    });
    
    await bot.launch();
    console.log('Бот успешно запущен');
  } catch (err) {
    console.error('Ошибка при запуске:', err);
    process.exit(1);
  }
}

bootstrap();

// Graceful shutdown (корректное завершение)
const shutdown = (signal) => {
  console.log(`Получен сигнал ${signal}. Завершение...`);
  bot.stop(signal);
  server.close(() => {
    console.log('HTTP сервер остановлен');
    process.exit(0);
  });
};

process.once('SIGINT', () => shutdown('SIGINT'));
process.once('SIGTERM', () => shutdown('SIGTERM'));