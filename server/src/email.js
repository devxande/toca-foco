// Transactional email helper for password reset codes (Resend REST API or Cloudflare Email Service)

export async function sendPasswordResetEmail(env, { to, nickname = '', code, locale = 'pt-BR' }) {
  const isEn = String(locale || 'pt-BR').toLowerCase().startsWith('en');
  const safeNick = String(nickname || (isEn ? 'student' : 'estudante')).replace(/[<>&"]/g, '');
  const safeCode = String(code || '').trim();
  const subject = isEn
    ? 'Toca Foco — Password reset code'
    : 'Toca Foco — Código de recuperação de senha';
  const html = isEn
    ? `
    <div style="font-family:system-ui,-apple-system,sans-serif;max-width:480px;margin:0 auto;padding:24px;background:#1a1526;color:#f6efe9;border-radius:12px;">
      <h2 style="margin:0 0 12px;color:#ffb85c;">Toca Foco</h2>
      <p style="margin:0 0 12px;line-height:1.5;">Hi, <strong>${safeNick}</strong>! We received a request to reset your password.</p>
      <div style="margin:18px 0;padding:14px 18px;border-radius:10px;background:#2a223b;text-align:center;font-size:28px;font-weight:700;letter-spacing:6px;color:#ffe29e;">${safeCode}</div>
      <p style="margin:0 0 10px;font-size:13px;color:#d6c8bc;">This code expires in <strong>15 minutes</strong>.</p>
      <p style="margin:0;font-size:12px;color:#a89b91;">If you did not request this change, you can safely ignore this email.</p>
    </div>
  `.trim()
    : `
    <div style="font-family:system-ui,-apple-system,sans-serif;max-width:480px;margin:0 auto;padding:24px;background:#1a1526;color:#f6efe9;border-radius:12px;">
      <h2 style="margin:0 0 12px;color:#ffb85c;">Toca Foco</h2>
      <p style="margin:0 0 12px;line-height:1.5;">Olá, <strong>${safeNick}</strong>! Recebemos um pedido para redefinir sua senha.</p>
      <div style="margin:18px 0;padding:14px 18px;border-radius:10px;background:#2a223b;text-align:center;font-size:28px;font-weight:700;letter-spacing:6px;color:#ffe29e;">${safeCode}</div>
      <p style="margin:0 0 10px;font-size:13px;color:#d6c8bc;">Esse código expira em <strong>15 minutos</strong>.</p>
      <p style="margin:0;font-size:12px;color:#a89b91;">Se você não pediu essa alteração, ignore este e-mail com segurança.</p>
    </div>
  `.trim();
  const text = isEn
    ? `Hi, ${nickname || 'student'}!\n\nYour Toca Foco password reset code is: ${safeCode}\nThis code expires in 15 minutes.\n\nIf you did not request this change, you can safely ignore this email.`
    : `Olá, ${nickname || 'estudante'}!\n\nSeu código de recuperação do Toca Foco é: ${safeCode}\nEsse código expira em 15 minutos.\n\nSe você não pediu essa alteração, ignore este e-mail.`;

  if (env && env.RESEND_API_KEY) {
    try {
      const resp = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${env.RESEND_API_KEY}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: env.EMAIL_FROM || 'Toca Foco <onboarding@resend.dev>',
          to: [to],
          subject,
          html,
          text,
        }),
      });
      return { sent: resp.ok, provider: 'resend', status: resp.status };
    } catch {
      return { sent: false, provider: 'resend', status: 0 };
    }
  }

  if (env && env.EMAIL && typeof env.EMAIL.send === 'function') {
    try {
      await env.EMAIL.send({
        from: env.EMAIL_FROM || 'noreply@tocafoco.com',
        to,
        subject,
        html,
        text,
      });
      return { sent: true, provider: 'cloudflare' };
    } catch {
      return { sent: false, provider: 'cloudflare' };
    }
  }

  return { sent: false, provider: 'none' };
}
