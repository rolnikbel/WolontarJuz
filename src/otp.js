const crypto = require('crypto');

const OTP_TTL_MS = 1000 * 60 * 10; // 10 minut ważności kodu

function generateOtpCode() {
  return String(crypto.randomInt(100000, 1000000));
}

async function sendOtp(email, code) {
  // Prawdziwy e-mail przez Resend API (darmowy limit np. 3000 maili/mies., jeśli ustawiono RESEND_API_KEY)
  if (process.env.RESEND_API_KEY) {
    try {
      const from = process.env.RESEND_FROM || 'WolontarJuż <onboarding@resend.dev>';
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from,
          to: [email],
          subject: `Twój kod weryfikacyjny WolontarJuż: ${code}`,
          html: `<div style="font-family:sans-serif;padding:20px;">
            <h2>Kod potwierdzający WolontarJuż</h2>
            <p>Wpisz poniższy 6-cyfrowy kod, aby potwierdzić swoje konto:</p>
            <div style="font-size:32px;font-weight:700;letter-spacing:6px;margin:16px 0;">${code}</div>
            <p style="color:#666;">Kod jest ważny przez 10 minut.</p>
          </div>`,
        }),
      });
      if (res.ok) {
        return { delivered: 'email', demoCode: null };
      }
    } catch (err) {
      console.error('Błąd wysyłki e-maila OTP:', err.message);
    }
  }

  // Tryb lokalny / demonstracyjny bez klucza RESEND_API_KEY (kod zwracany do podglądu testowego)
  console.log(`[OTP DEMO] E-mail: ${email} | Kod: ${code}`);
  return { delivered: 'demo', demoCode: code };
}

module.exports = {
  OTP_TTL_MS,
  generateOtpCode,
  sendOtp,
};
