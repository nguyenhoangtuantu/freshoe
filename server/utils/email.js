// server/utils/email.js
// Gui email thuc te qua Gmail SMTP bang Nodemailer
const nodemailer = require('nodemailer');

let transporter = null;

function getTransporter() {
  if (transporter) return transporter;

  const host = process.env.SMTP_HOST || 'smtp.gmail.com';
  const port = parseInt(process.env.SMTP_PORT || '465', 10);
  const user = (process.env.SMTP_USER || '').replace(/["']/g, '').trim();
  const pass = (process.env.SMTP_PASS || '').replace(/["'\s]/g, '').trim();

  if (!user || !pass) {
    return null;
  }

  transporter = nodemailer.createTransport({
    host,
    port,
    secure: port === 465, // true voi port 465, false voi port 587
    auth: { user, pass },
  });

  return transporter;
}

/**
 * Gui ma OTP xac thuc qua email
 */
async function sendOtpEmail(toEmail, otp, purpose = 'registration') {
  const mailer = getTransporter();
  const brandName = process.env.BRAND_NAME || 'Freshoe Store';
  const senderName = process.env.SMTP_FROM_NAME || brandName;
  const senderEmail = (process.env.SMTP_USER || 'no-reply@freshoe.com').replace(/["']/g, '').trim();

  const isReset = purpose === 'reset_password';
  const subject = isReset
    ? `[${brandName}] Mã xác nhận đặt lại mật khẩu: ${otp}`
    : `[${brandName}] Mã xác nhận tài khoản của bạn: ${otp}`;
  const badgeText = isReset ? 'Đặt lại mật khẩu' : 'Xác minh bảo mật';
  const introText = isReset
    ? `Bạn vừa yêu cầu đặt lại mật khẩu cho tài khoản liên kết với email <strong>${toEmail}</strong> tại <strong>${brandName}</strong>.`
    : `Bạn vừa yêu cầu liên kết và kích hoạt tài khoản chính thức cho email <strong>${toEmail}</strong> tại <strong>${brandName}</strong>.`;

  const html = `
    <!DOCTYPE html>
    <html lang="vi">
    <head>
      <meta charset="utf-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <title>${subject}</title>
      <style>
        body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f7f7f8; margin: 0; padding: 24px; color: #212121; }
        .card { max-width: 500px; margin: 0 auto; background: #ffffff; border-radius: 16px; overflow: hidden; box-shadow: 0 4px 20px rgba(0,0,0,0.06); }
        .header { background: #18181b; padding: 32px 24px; text-align: center; }
        .header h1 { margin: 0; color: #ffffff; font-size: 24px; letter-spacing: 2px; text-transform: uppercase; }
        .body { padding: 32px 24px; }
        .text { font-size: 15px; line-height: 1.6; color: #4b5563; margin-bottom: 24px; }
        .otp-container { text-align: center; margin: 28px 0; }
        .otp-box { display: inline-block; font-size: 34px; font-weight: 700; letter-spacing: 8px; color: #18181b; background: #f3f4f6; border: 2px dashed #d1d5db; padding: 14px 28px; border-radius: 12px; font-family: monospace; }
        .badge { display: inline-block; background: #e0f2fe; color: #0369a1; padding: 4px 10px; border-radius: 999px; font-size: 12px; font-weight: 600; margin-bottom: 12px; }
        .warning { font-size: 13px; color: #dc2626; background: #fef2f2; border-left: 4px solid #ef4444; padding: 12px; border-radius: 6px; margin-top: 24px; }
        .footer { border-top: 1px solid #f3f4f6; padding: 20px 24px; text-align: center; font-size: 12px; color: #9ca3af; }
      </style>
    </head>
    <body>
      <div class="card">
        <div class="header">
          <h1>${brandName}</h1>
        </div>
        <div class="body">
          <div style="text-align: center;">
            <span class="badge">${badgeText}</span>
          </div>
          <p class="text">
            Xin chào,<br>
            ${introText}
          </p>
          <div class="otp-container">
            <div class="otp-box">${otp}</div>
            <p style="font-size: 13px; color: #6b7280; margin-top: 10px;">Mã có hiệu lực trong vòng <strong>10 phút</strong></p>
          </div>
          <div class="warning">
            ⚠️ <strong>Lưu ý bảo mật:</strong> Tuyệt đối không cung cấp mã OTP này cho bất kỳ ai. Nhân viên cửa hàng không bao giờ yêu cầu bạn cung cấp mã xác nhận.
          </div>
        </div>
        <div class="footer">
          Đây là email tự động từ hệ thống ${brandName}. Vui lòng không trả lời thư này.<br>
          © ${new Date().getFullYear()} ${brandName}. All rights reserved.
        </div>
      </div>
    </body>
    </html>
  `;

  if (!mailer) {
    console.log(`[EMAIL DEV FALLBACK] Chua cau hinh SMTP_USER/SMTP_PASS trong .env -> khong gui mail that.`);
    console.log(`[EMAIL OTP] Gui ma ${otp} den ${toEmail}`);
    return { sent: false, reason: 'NO_SMTP_CONFIG' };
  }

  try {
    const info = await mailer.sendMail({
      from: `"${senderName}" <${senderEmail}>`,
      to: toEmail,
      subject,
      html,
    });
    console.log(`[EMAIL SENT] Da gui OTP ${otp} den ${toEmail} qua Gmail SMTP (Message ID: ${info.messageId})`);
    return { sent: true, messageId: info.messageId };
  } catch (error) {
    console.error(`[EMAIL ERROR] Gui mail that bai den ${toEmail}:`, error.message);
    return { sent: false, error: error.message };
  }
}

/**
 * Gui Magic Link tra cuu don hang qua email
 */
async function sendMagicLinkEmail(toEmail, magicLink) {
  const mailer = getTransporter();
  const brandName = process.env.BRAND_NAME || 'Freshoe Store';
  const senderName = process.env.SMTP_FROM_NAME || brandName;
  const senderEmail = (process.env.SMTP_USER || 'no-reply@freshoe.com').replace(/["']/g, '').trim();

  const subject = `[${brandName}] Liên kết xem tất cả đơn hàng của bạn`;

  const html = `
    <!DOCTYPE html>
    <html lang="vi">
    <head>
      <meta charset="utf-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <title>${subject}</title>
      <style>
        body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f7f7f8; margin: 0; padding: 24px; color: #212121; }
        .card { max-width: 500px; margin: 0 auto; background: #ffffff; border-radius: 16px; overflow: hidden; box-shadow: 0 4px 20px rgba(0,0,0,0.06); }
        .header { background: #18181b; padding: 32px 24px; text-align: center; }
        .header h1 { margin: 0; color: #ffffff; font-size: 24px; letter-spacing: 2px; text-transform: uppercase; }
        .body { padding: 32px 24px; }
        .text { font-size: 15px; line-height: 1.6; color: #4b5563; margin-bottom: 24px; }
        .btn-container { text-align: center; margin: 32px 0; }
        .btn { display: inline-block; background: #18181b; color: #ffffff !important; text-decoration: none; font-size: 15px; font-weight: 600; padding: 14px 32px; border-radius: 999px; letter-spacing: 0.5px; }
        .badge { display: inline-block; background: #ecfdf5; color: #047857; padding: 4px 10px; border-radius: 999px; font-size: 12px; font-weight: 600; margin-bottom: 12px; }
        .link-alt { word-break: break-all; font-size: 12px; color: #6b7280; background: #f3f4f6; padding: 10px; border-radius: 8px; margin-top: 16px; }
        .warning { font-size: 13px; color: #dc2626; background: #fef2f2; border-left: 4px solid #ef4444; padding: 12px; border-radius: 6px; margin-top: 24px; }
        .footer { border-top: 1px solid #f3f4f6; padding: 20px 24px; text-align: center; font-size: 12px; color: #9ca3af; }
      </style>
    </head>
    <body>
      <div class="card">
        <div class="header">
          <h1>${brandName}</h1>
        </div>
        <div class="body">
          <div style="text-align: center;">
            <span class="badge">Tra cứu đơn hàng</span>
          </div>
          <p class="text">
            Xin chào,<br>
            Chúng tôi nhận được yêu cầu xem tất cả đơn hàng đã đặt tại <strong>${brandName}</strong> cho email <strong>${toEmail}</strong>.
          </p>
          <div class="btn-container">
            <a href="${magicLink}" class="btn" target="_blank">Xem tất cả đơn hàng của bạn</a>
          </div>
          <p style="font-size: 13px; color: #6b7280; text-align: center; margin: 0;">
            Liên kết bảo mật này có hiệu lực trong vòng <strong>15 phút</strong>.
          </p>
          <div class="link-alt">
            Nếu nút bấm trên không hoạt động, bạn có thể sao chép liên kết này vào trình duyệt:<br>
            <a href="${magicLink}" style="color: #4b5563;">${magicLink}</a>
          </div>
          <div class="warning">
            ⚠️ <strong>Lưu ý:</strong> Nếu bạn không yêu cầu tra cứu đơn hàng, bạn có thể yên tâm bỏ qua email này.
          </div>
        </div>
        <div class="footer">
          Đây là email tự động từ hệ thống ${brandName}. Vui lòng không trả lời thư này.<br>
          © ${new Date().getFullYear()} ${brandName}. All rights reserved.
        </div>
      </div>
    </body>
    </html>
  `;

  if (!mailer) {
    console.log(`[EMAIL DEV FALLBACK] Chua cau hinh SMTP -> In magic link ra console:`);
    console.log(`[MAGIC LINK] ${magicLink} (Gui den ${toEmail})`);
    return { sent: false, reason: 'NO_SMTP_CONFIG' };
  }

  try {
    const info = await mailer.sendMail({
      from: `"${senderName}" <${senderEmail}>`,
      to: toEmail,
      subject,
      html,
    });
    console.log(`[MAGIC LINK SENT] Da gui link den ${toEmail} (Message ID: ${info.messageId})`);
    return { sent: true, messageId: info.messageId };
  } catch (error) {
    console.error(`[MAGIC LINK ERROR] Gui mail that bai den ${toEmail}:`, error.message);
    return { sent: false, error: error.message };
  }
}

module.exports = {
  sendOtpEmail,
  sendMagicLinkEmail,
  getTransporter,
};
