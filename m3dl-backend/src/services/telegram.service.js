const axios = require('axios');

const TELEGRAM_BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN;
const TELEGRAM_OWNER_CHAT_ID = process.env.TELEGRAM_OWNER_CHAT_ID;

const sendPaymentApprovalRequest = async (paymentRequest, user, packageInfo) => {
  if (!TELEGRAM_BOT_TOKEN || !TELEGRAM_OWNER_CHAT_ID) {
    console.log('Telegram integration not configured. Skipping notification.');
    return false;
  }

  const text = `
🔔 *New Payment Request*
━━━━━━━━━━━━━━━━━━
👤 *User:* ${user?.name || ''}
📧 *Email:* ${user?.email || ''}
📦 *Plan:* ${packageInfo?.name || ''}
💵 *Amount:* ${paymentRequest?.amount || 0} EGP
💳 *Method:* ${paymentRequest?.method || ''}
🤖 *AI Confidence:* ${paymentRequest?.confidence || ''}
🔗 *Screenshot:* [View Image](${paymentRequest?.screenshot || ''})
🆔 *Request ID:* ${paymentRequest?.id || ''}
━━━━━━━━━━━━━━━━━━
Please approve or reject this payment.
`;

  const replyMarkup = {
    inline_keyboard: [
      [
        { text: '✅ APPROVE', callback_data: `APPROVE_${paymentRequest?.id}` },
        { text: '❌ REJECT', callback_data: `REJECT_${paymentRequest?.id}` }
      ]
    ]
  };

  try {
    await axios.post(
      `https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/sendMessage`,
      {
        chat_id: TELEGRAM_OWNER_CHAT_ID,
        text,
        parse_mode: 'Markdown',
        reply_markup: replyMarkup
      }
    );

    return true;
  } catch (error) {
    console.error('Failed to send Telegram notification:', error.message);
    return false;
  }
};

const answerCallbackQuery = async (callbackQueryId, text) => {
  if (!TELEGRAM_BOT_TOKEN) return;
  try {
    await axios.post(
      `https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/answerCallbackQuery`,
      { callback_query_id: callbackQueryId, text }
    );
  } catch (error) {
    console.error('Failed to answer Telegram callback query:', error.message);
  }
};

const editMessageText = async (chatId, messageId, newText) => {
  if (!TELEGRAM_BOT_TOKEN) return;
  try {
    await axios.post(
      `https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/editMessageText`,
      {
        chat_id: chatId,
        message_id: messageId,
        text: newText,
        parse_mode: 'Markdown'
      }
    );
  } catch (error) {
    console.error('Failed to edit Telegram message:', error.message);
  }
};

module.exports = {
  sendPaymentApprovalRequest,
  answerCallbackQuery,
  editMessageText
};